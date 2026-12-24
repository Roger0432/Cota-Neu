export interface WeatherDay {
  date: string
  minTemperature: number | null
  maxTemperature: number | null
  wind: number | null
  snowfall: number | null
  code: number | null
}

export interface Webcam {
  name: string
  url: string
  previewUrl: string | null
}

export interface Resort {
  slug: string
  name: string
  region: string
  zone: string
  circuits?: { name: string; km: number }[]
  latitude: number
  longitude: number
  website: string
  trailMapProvider?: string
  mapSectors?: { id: string; name: string }[]
  trailMapFormat: 'pdf' | 'jpg' | 'png' | 'webp' | null
  weather: {
    snowDepthCm: number | null
    asOf: string
    elevation: number | null
    temperature: number | null
    wind: number | null
    code: number | null
    days: WeatherDay[]
  } | null
  liveCounter?: boolean
  weatherStale: boolean
  report: {
    source: string
    sourceName: string
    retrieved: boolean
    scope: string | null
    closedSeason: string | null
    observation: { temperature: number; wind: number | null; elevation: number | null } | null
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
  } | null
  oldReportDate: string | null
  webcams: Webcam[]
}

export const origin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/$/, '')
export type Station = Pick<Resort, 'slug' | 'name' | 'region' | 'zone' | 'latitude' | 'longitude'>

export async function fetchMapZone(zone: string, signal: AbortSignal): Promise<Station[]> {
  const response = await fetch(origin + '/api/stations', { signal })
  if (!response.ok) throw new Error('Station catalogue unavailable')
  const { stations }: { stations: Station[] } = await response.json()
  const group = stations.filter(item => item.zone === zone)
  if (!group.length || group.some(item => !Number.isFinite(item.latitude) || !Number.isFinite(item.longitude))) {
    throw new Error('Invalid map coordinates')
  }
  return group
}

type Progress = (stations: Station[], resorts: Resort[], interrupted: boolean) => void

async function readZone(response: Response, progress: Progress) {
  if (!response.body) throw new Error('Empty zone stream')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let stations: Station[] = []
  const loaded = new Map<string, Resort>()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop()!
      if (!lines.length) continue
      for (const line of lines) {
        const event = JSON.parse(line)
        if (event.stations) stations = event.stations
        if (event.resort) loaded.set(event.resort.slug, event.resort)
      }
      progress(stations, [...loaded.values()], false)
    }
    if (!stations.length || loaded.size !== stations.length) throw new Error('Incomplete zone')
    return stations.map(s => loaded.get(s.slug)!)
  } catch (error) {
    if (!loaded.size) throw error
    progress(stations, [...loaded.values()], true)
    return null
  } finally {
    reader.releaseLock()
  }
}

export function trailMapUrl(slug: string) {
  return `${origin}/api/resorts/${encodeURIComponent(slug)}/trail-map`
}

export async function fetchResorts(slug: string | undefined, zone: string, signal: AbortSignal, progress?: Progress): Promise<Resort[] | null> {
  // Reuse a recently loaded list when opening a station or returning to the map.
  const key = 'cota-neu:v4:' + zone + ':' + origin
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (cached?.expires > Date.now()) {
      if (!slug) return cached.resorts
      const resort = cached.resorts.find((item: Resort) => item.slug === slug)
      if (resort) return [resort]
    }
  } catch { /* Storage can be disabled. */ }
  const path = slug ? `/api/resorts/${encodeURIComponent(slug)}` : '/api/resorts?zone=' + encodeURIComponent(zone)
  const response = await fetch(origin + path + (!slug && progress ? '&stream=1' : ''), { signal })
  if (slug && response.status === 404) return null
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  if (slug) return [(await response.json()).resort]
  const resorts: Resort[] | null = progress && response.headers.get('content-type')?.includes('application/x-ndjson')
    ? await readZone(response, progress) : (await response.json()).resorts
  if (resorts?.some(item => item.report)) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ expires: Date.now() + 180_000, resorts }))
    } catch { /* Storage can be disabled. */ }
  }
  return resorts
}

const numberFormat = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: 1 })
const dateFormat = new Intl.DateTimeFormat('ca-ES', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Madrid',
})
const dayFormat = new Intl.DateTimeFormat('ca-ES', {
  weekday: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

export function measure(value: number | null | undefined, unit: string): string {
  return value == null ? '—' : `${numberFormat.format(value)}${unit && unit !== '°' ? ' ' : ''}${unit}`
}

export function ratio(open: number | null | undefined, total: number | null | undefined, unit = ''): string {
  if (open == null) return '—'
  if (total == null) return measure(open, unit)
  return `${numberFormat.format(open)} / ${numberFormat.format(total)}${unit ? ` ${unit}` : ''}`
}

export function estimatedDepth(resort: Resort) {
  if (resort.report?.snowMin != null || resort.report?.snowMax != null || resort.weatherStale) return null
  return resort.weather?.snowDepthCm ?? null
}

export function snowDepth(report: Resort['report']): string {
  if (!report) return '—'
  const { snowMin, snowMax } = report
  if (snowMin === null || snowMax === null || snowMin === snowMax) return measure(snowMax ?? snowMin, 'cm')
  return `${numberFormat.format(snowMin)}–${numberFormat.format(snowMax)} cm`
}

export function formatTime(value: string) {
  if (value.length === 10) return new Date(value).toLocaleDateString('ca-ES', { timeZone: 'UTC' })
  return dateFormat.format(new Date(value))
}

export function formatDay(date: string) {
  return dayFormat.format(new Date(date + 'T12:00:00Z'))
}
