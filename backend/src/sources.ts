import { resorts } from './catalog.js'

export interface WeatherDay {
  date: string
  minTemperature: number | null
  maxTemperature: number | null
  wind: number | null
  snowfall: number | null
  code: number | null
}

export interface Weather {
  asOf: string
  elevation: number | null
  temperature: number | null
  wind: number | null
  code: number | null
  days: WeatherDay[]
}

export interface SkiReport {
  asOf: string
  status: 'open' | 'partial' | 'closed' | null
  snowMin: number | null
  snowMax: number | null
  quality: string | null
  trailsOpen: number | null
  trailsTotal: number | null
  skiableKmOpen: number | null
  skiableKmTotal: number | null
  liftsOpen: number | null
  liftsTotal: number | null
  trailPercent: number | null
  liftPercent: number | null
}

export interface Webcam {
  name: string
  url: string
  previewUrl: string | null
}

type Row = Record<string, unknown>
export type ByResort<T> = Record<string, T>

function object(value: unknown): Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Row : {}
}

function embedded(value: unknown): Row {
  if (typeof value !== 'string') return object(value)
  try {
    return object(JSON.parse(value))
  } catch {
    return {}
  }
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function embeddedRows(value: unknown): Row[] | null {
  if (value == null) return null
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(parsed) ? parsed.map(object) : null
  } catch {
    return null
  }
}

function openCount(rows: Row[] | null): number | null {
  return rows && rows.every(row => typeof row.is_open === 'boolean')
    ? rows.filter(row => row.is_open).length
    : null
}

function skiableKm(rows: Row[] | null, onlyOpen: boolean): number | null {
  if (!rows || (onlyOpen && openCount(rows) === null)) return null
  const selected = onlyOpen ? rows.filter(row => row.is_open) : rows
  const lengths = selected.map(row => number(row.skiable_length, 0))
  return lengths.some(length => length === null)
    ? null
    : lengths.reduce<number>((sum, length) => sum + (length ?? 0), 0) / 1000
}

function number(value: unknown, min = -Infinity, max = Infinity): number | null {
  const result = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(result) && result >= min && result <= max ? result : null
}

function label(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

async function getJson(url: string | URL): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`)
  return response.json()
}

export async function fetchWeather(): Promise<ByResort<Weather>> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: resorts.map(({ latitude }) => latitude).join(','),
    longitude: resorts.map(({ longitude }) => longitude).join(','),
    current: 'temperature_2m,wind_speed_10m,weather_code',
    daily: 'temperature_2m_min,temperature_2m_max,wind_speed_10m_max,snowfall_sum,weather_code',
    forecast_days: '5',
    timezone: 'Europe/Madrid',
    timeformat: 'unixtime',
  }).toString()
  const results = array(await getJson(url))
  if (results.length !== resorts.length) throw new Error('Unexpected Open-Meteo location count')

  const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' })
  const forecasts: ByResort<Weather> = {}
  for (const [index, resort] of resorts.entries()) {
    const row = object(results[index])
    const current = object(row.current)
    const daily = object(row.daily)
    const timestamp = number(current.time, 1, 8.64e12)
    if (timestamp === null) continue
    const days = array(daily.time).flatMap((value, dayIndex) => {
      const time = number(value, 1, 8.64e12)
      if (time === null) return []
      return [{
        date: dateFormat.format(time * 1000),
        minTemperature: number(array(daily.temperature_2m_min)[dayIndex]),
        maxTemperature: number(array(daily.temperature_2m_max)[dayIndex]),
        wind: number(array(daily.wind_speed_10m_max)[dayIndex], 0),
        snowfall: number(array(daily.snowfall_sum)[dayIndex], 0),
        code: number(array(daily.weather_code)[dayIndex], 0),
      }]
    })
    if (!days.length) continue
    forecasts[resort.slug] = {
      asOf: new Date(timestamp * 1000).toISOString(),
      elevation: number(row.elevation),
      temperature: number(current.temperature_2m),
      wind: number(current.wind_speed_10m, 0),
      code: number(current.weather_code, 0),
      days,
    }
  }
  if (!Object.keys(forecasts).length) throw new Error('Empty Open-Meteo forecast')
  return forecasts
}

async function fgcRows(dataset: string): Promise<Row[]> {
  const url = `https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets/${dataset}/records?limit=100`
  const result = object(await getJson(url))
  if (!Array.isArray(result.results)) throw new Error(`Unexpected FGC response for ${dataset}`)
  return result.results.map(object)
}

export async function fetchReports(): Promise<ByResort<SkiReport | null>> {
  const [detail, reports] = await Promise.all([
    fgcRows('estat-obertura-equipaments-turistics-dev'),
    fgcRows('estat-d-obertura-de-les-explotacions'),
  ])
  const output: ByResort<SkiReport | null> = {}
  for (const { fgcId, slug } of resorts) {
    if (!fgcId) continue
    output[slug] = null
    const part = detail.find(row => number(embedded(row.bunit).id) === fgcId)
    const summary = reports.find(row => number(row.bunit_id) === fgcId)
    if (!part || !summary || embedded(part.season).value !== 'winter') continue

    const detailTime = Date.parse(label(part.last_update) ?? '')
    const summaryTime = Date.parse(label(summary.last_update) ?? '')
    // Both endpoints must describe the same report. Tolerate the known
    // timezone discrepancy but use the older timestamp for freshness.
    if (!Number.isFinite(detailTime) || !Number.isFinite(summaryTime) || Math.abs(detailTime - summaryTime) > 2 * 3600_000) continue
    const time = Math.min(detailTime, summaryTime)
    if (time > Date.now() + 10 * 60_000) continue

    const trailPercent = number(summary.skislopes_open_percentage, 0, 100)
    const open = embedded(summary.open_status).value ?? embedded(part.open_status).value
    let status: SkiReport['status'] = null
    if (open === 'closed') status = 'closed'
    if (trailPercent !== null && trailPercent > 0 && open !== 'closed') {
      status = trailPercent === 100 ? 'open' : 'partial'
    }
    const snowMin = number(summary.snow_min_snow, 0)
    const snowMax = number(summary.snow_max_snow, 0)
    const slopes = embeddedRows(part.skislopes)
    const lifts = embeddedRows(part.skilifts)
    output[slug] = {
      asOf: new Date(time).toISOString(),
      status,
      snowMin: snowMin !== null && snowMax !== null && snowMin > snowMax ? null : snowMin,
      snowMax: snowMin !== null && snowMax !== null && snowMin > snowMax ? null : snowMax,
      quality: label(summary.snow_quality_literals_ca),
      trailsOpen: openCount(slopes),
      trailsTotal: slopes?.length ?? null,
      skiableKmOpen: skiableKm(slopes, true),
      skiableKmTotal: skiableKm(slopes, false),
      liftsOpen: openCount(lifts),
      liftsTotal: lifts?.length ?? null,
      trailPercent,
      liftPercent: number(summary.skilifts_open_percentage, 0, 100),
    }
  }
  return output
}

export async function fetchWebcams(): Promise<ByResort<Webcam[]>> {
  const rows = await fgcRows('webcams-actives-tim')
  const output: ByResort<Webcam[]> = {}
  for (const resort of resorts) {
    if (!resort.fgcId) continue
    output[resort.slug] = rows.flatMap(row => {
      const name = label(row.nom_servei)
      const url = label(row.url)
      if (number(row.business_unit) !== resort.fgcId || number(row.is_active) !== 1 || !name || !url) return []
      try {
        if (new URL(url).protocol !== 'https:') return []
        const previewUrl = label(object(row.imatge_2).url)
        return [{ name, url, previewUrl: previewUrl?.startsWith('https://') ? previewUrl : null }]
      } catch {
        return []
      }
    })
  }
  return output
}
