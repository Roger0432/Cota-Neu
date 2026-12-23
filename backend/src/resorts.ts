import { resortCameras } from './cameras.js'
import { fetchCircuits, fetchEuropeanReport, preferDayReport } from './europe.js'
import { resorts } from './catalog.js'
import { SourceCache } from './snapshots.js'
import { getTrailMap, mapSectors } from './trail-maps.js'
import { fetchFgcReports, fetchWeather, fetchWebcams } from './sources.js'
import { fetchLleida, fetchReport } from './scraper.js'
import { currentReport } from './reports.js'

const minute = 60_000
export const zones = [...new Set(resorts.map(r => r.zone))]
const weather = new Map(zones.map(zone => {
  const group = resorts.filter(r => r.zone === zone)
  return [zone, new SourceCache('open-meteo-' + zone, 50 * minute, () => fetchWeather(group),
    (previous, incoming) => ({ ...previous, ...incoming }))]
}))
const webcams = new SourceCache('fgc-webcams', 12 * 60 * minute, fetchWebcams)
const fgc = new SourceCache('fgc-reports', 25 * minute, fetchFgcReports)
const stations = resorts.map(resort => ({
  resort,
  circuits: resort.slug === 'abodi' ? new SourceCache('abodi-routes', 1440 * minute, () => fetchCircuits(resort.website)) : null,
  lleida: ['baqueira-beret', 'port-del-comte'].includes(resort.slug)
    ? new SourceCache('lleida-' + resort.slug, 25 * minute, () => fetchLleida(resort.slug)) : null,
  report: new SourceCache(resort.slug, 25 * minute, () => resort.zone === 'catalunya' ? fetchReport(resort) : fetchEuropeanReport(resort)),
}))

async function stationReport({ resort, report, lleida }: typeof stations[number]) {
  const primary = (await report.get())?.data
  if (currentReport(primary, Date.now())) return primary
  const backup = resort.fgcId ? (await fgc.get())?.data[resort.slug] : (await lleida?.get())?.data
  if (resort.zone === 'catalunya' && resort.snowId && !currentReport(backup, Date.now())) {
    return await fetchEuropeanReport(resort).catch(() => primary ?? backup)
  }
  return currentReport(backup, Date.now()) ? backup : primary ?? backup
}

export async function listResorts(slug?: string, zone = 'catalunya') {
  const selected = stations.filter(item => slug ? item.resort.slug === slug : item.resort.zone === zone)
  if (!selected.length) return []
  const [weatherSnapshot, webcamSnapshot, reports, circuits] = await Promise.all([
    weather.get(selected[0].resort.zone)?.get(),
    selected.some(s => s.resort.fgcId) ? webcams.get() : undefined,
    Promise.all(selected.map(stationReport)),
    Promise.all(selected.map(s => s.circuits?.get())),
  ])
  const now = Date.now()
  return selected.map(({ resort: { fgcId, swissId, snowId, bulletin, ...resort } }, index) => {
    const forecast = weatherSnapshot?.data[resort.slug] ?? null
    const latest = reports[index]
    const current = currentReport(latest, now)
    return {
      ...resort,
      liveCounter: !!(preferDayReport(resort, now) && current && ['Lumiplan', 'Suïssa Turisme', 'Part oficial'].includes(current.sourceName)),
      circuits: circuits[index]?.data,
      trailMapProvider: getTrailMap(resort.slug)?.provider,
      mapSectors: mapSectors(resort.slug),
      trailMapFormat: getTrailMap(resort.slug)?.extension ?? null,
      weather: forecast,
      weatherStale: forecast !== null && now - Date.parse(forecast.asOf) > 2 * 60 * minute,
      report: current,
      oldReportDate: !current && latest ? latest.asOf : null,
      webcams: webcamSnapshot?.data[resort.slug] ?? resortCameras(resort.slug, resort.name),
    }
  })
}
