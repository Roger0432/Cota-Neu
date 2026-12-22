import { summary, type SkiReport } from './reports.js'
import { resorts, type Resort } from './catalog.js'

export interface WeatherDay {
  date: string
  minTemperature: number | null
  maxTemperature: number | null
  wind: number | null
  snowfall: number | null
  code: number | null
}

export interface Weather {
  snowDepthCm: number | null
  asOf: string
  elevation: number | null
  temperature: number | null
  wind: number | null
  code: number | null
  days: WeatherDay[]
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

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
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

export async function fetchWeather(group: Resort[]): Promise<ByResort<Weather>> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: group.map(({ latitude }) => latitude).join(','),
    longitude: group.map(({ longitude }) => longitude).join(','),
    current: 'temperature_2m,wind_speed_10m,weather_code,snow_depth',
    daily: 'temperature_2m_min,temperature_2m_max,wind_speed_10m_max,snowfall_sum,weather_code',
    forecast_days: '5',
    timezone: 'Europe/Madrid',
    timeformat: 'unixtime',
  }).toString()
  const payload = await getJson(url)
  const results = Array.isArray(payload) ? payload : [payload]
  if (results.length !== group.length) throw new Error('Unexpected Open-Meteo location count')

  const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' })
  const forecasts: ByResort<Weather> = {}
  for (const [index, resort] of group.entries()) {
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
    const depth = object(row.current_units).snow_depth === 'm' ? number(current.snow_depth, 0) : null
    forecasts[resort.slug] = {
      snowDepthCm: depth === null ? null : Math.round(depth * 100),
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

function embedded(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try { return JSON.parse(value) } catch { return null }
}

function equipment(value: unknown) {
  const items = array(embedded(value)).map(object)
  const total = items.length || null
  const open = total && items.every(item => typeof item.is_open === 'boolean')
    ? items.filter(item => item.is_open).length : null
  return { items, open, total }
}

// Only used when a Pirineu365 report is missing or expired.
export function parseFgcReports(rows: Row[]) {
  const reports: ByResort<SkiReport> = {}
  for (const row of rows) {
    const id = number(object(embedded(row.bunit)).id)
    const station = resorts.find(resort => resort.fgcId === id)
    if (!station || object(embedded(row.season)).value !== 'winter') continue
    const timestamp = Date.parse(label(row.last_update) ?? '')
    if (!Number.isFinite(timestamp)) continue
    const snow = object(embedded(row.snow))
    const slopes = equipment(row.skislopes)
    const lifts = equipment(row.skilifts)
    const status = object(embedded(row.open_status)).value
    const km = (openOnly: boolean) => {
      if (!slopes.total || (openOnly && slopes.open === null)) return null
      const lengths = slopes.items.filter(item => !openOnly || item.is_open).map(item => number(item.skiable_length, 0))
      if (lengths.some(n => n === null)) return null
      return lengths.reduce<number>((sum, n) => sum + (n ?? 0), 0) / 1000
    }
    try {
      reports[station.slug] = summary(new Date(timestamp).toISOString(),
        'https://dadesobertes.fgc.cat/explore/assets/estat-obertura-equipaments-turistics-dev/', {
          sourceName: 'FGC Dades Obertes', state: status === 'closed' ? 'Tancat' : status === 'open' ? 'Obert' : '',
          snowMin: number(snow.min_snow, 0), snowMax: number(snow.max_snow, 0),
          quality: label(object(object(snow.quality).literals).ca),
          trailsOpen: slopes.open, trailsTotal: slopes.total, liftsOpen: lifts.open, liftsTotal: lifts.total,
          skiableKmOpen: km(true), skiableKmTotal: km(false),
        })
    } catch { /* A missing report must not suppress the other stations. */ }
  }
  return reports
}

export async function fetchFgcReports() {
  return parseFgcReports(await fgcRows('estat-obertura-equipaments-turistics-dev'))
}
