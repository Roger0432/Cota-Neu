import { resorts } from './catalog.js'
import { SourceCache } from './snapshots.js'
import { getTrailMap } from './trail-maps.js'
import { fetchFgcReports, fetchWeather, fetchWebcams } from './sources.js'
import { fetchLleida, fetchReport } from './scraper.js'
import { currentReport } from './reports.js'

const minute = 60_000
const weather = new SourceCache('open-meteo', 50 * minute, fetchWeather, (previous, incoming) => ({ ...previous, ...incoming }))
const webcams = new SourceCache('fgc-webcams', 12 * 60 * minute, fetchWebcams)
const fgc = new SourceCache('fgc-reports', 25 * minute, fetchFgcReports)
const stations = resorts.map(resort => ({
  resort,
  lleida: ['baqueira-beret', 'port-del-comte'].includes(resort.slug)
    ? new SourceCache('lleida-' + resort.slug, 25 * minute, () => fetchLleida(resort.slug)) : null,
  report: new SourceCache(resort.slug, 25 * minute, () => fetchReport(resort)),
}))

async function stationReport({ resort, report, lleida }: typeof stations[number]) {
  const primary = (await report.get())?.data
  if (currentReport(primary, Date.now())) return primary
  const backup = resort.fgcId ? (await fgc.get())?.data[resort.slug] : (await lleida?.get())?.data
  return currentReport(backup, Date.now()) ? backup : primary ?? backup
}

export async function listResorts(slug?: string) {
  const selected = stations.filter(item => !slug || item.resort.slug === slug)
  const [weatherSnapshot, webcamSnapshot, reports] = await Promise.all([
    weather.get(),
    webcams.get(),
    Promise.all(selected.map(stationReport)),
  ])
  const now = Date.now()
  return selected.map(({ resort: { fgcId, ...resort } }, index) => {
    const forecast = weatherSnapshot?.data[resort.slug] ?? null
    const latest = reports[index]
    const current = currentReport(latest, now)
    return {
      ...resort,
      trailMapFormat: getTrailMap(resort.slug)?.extension ?? null,
      weather: forecast,
      weatherStale: forecast !== null && now - Date.parse(forecast.asOf) > 2 * 60 * minute,
      report: current,
      oldReportDate: !current && latest ? latest.asOf : null,
      webcams: webcamSnapshot?.data[resort.slug] ?? [],
    }
  })
}
