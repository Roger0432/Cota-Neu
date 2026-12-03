import { resorts } from './catalog.js'
import { SourceCache } from './snapshots.js'
import { getTrailMap } from './trail-maps.js'
import { fetchReports, fetchWeather, fetchWebcams } from './sources.js'

const minute = 60_000
const weather = new SourceCache('open-meteo', 50 * minute, fetchWeather, (previous, incoming) => ({ ...previous, ...incoming }))
const reports = new SourceCache('fgc-reports', 25 * minute, fetchReports)
const webcams = new SourceCache('fgc-webcams', 12 * 60 * minute, fetchWebcams)

export async function listResorts() {
  const [weatherSnapshot, reportSnapshot, webcamSnapshot] = await Promise.all([
    weather.get(),
    reports.get(),
    webcams.get(),
  ])
  const now = Date.now()
  return resorts.map(({ fgcId, ...resort }) => {
    const forecast = weatherSnapshot?.data[resort.slug] ?? null
    const officialReport = reportSnapshot?.data[resort.slug] ?? null
    const staleReport = officialReport !== null && now - Date.parse(officialReport.asOf) > 36 * 60 * minute
    return {
      ...resort,
      trailMapFormat: getTrailMap(resort.slug)?.extension ?? null,
      weather: forecast,
      weatherStale: forecast !== null && now - Date.parse(forecast.asOf) > 2 * 60 * minute,
      report: staleReport ? null : officialReport,
      oldReportDate: staleReport ? officialReport.asOf : null,
      webcams: webcamSnapshot?.data[resort.slug] ?? [],
    }
  })
}
