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
  latitude: number
  longitude: number
  website: string
  trailMapFormat: 'pdf' | 'jpg' | null
  weather: {
    asOf: string
    elevation: number | null
    temperature: number | null
    wind: number | null
    code: number | null
    days: WeatherDay[]
  } | null
  weatherStale: boolean
  report: {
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

const origin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/$/, '')

export function trailMapUrl(slug: string) {
  return `${origin}/api/resorts/${encodeURIComponent(slug)}/trail-map`
}

export async function fetchResorts(slug: string | undefined, signal: AbortSignal): Promise<Resort[] | null> {
  const path = slug ? `/api/resorts/${encodeURIComponent(slug)}` : '/api/resorts'
  const response = await fetch(origin + path, { signal })
  if (slug && response.status === 404) return null
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = await response.json()
  return slug ? [body.resort] : body.resorts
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
  month: 'short',
  timeZone: 'UTC',
})

export function measure(value: number | null | undefined, unit: string): string {
  return value == null ? '—' : `${numberFormat.format(value)} ${unit}`
}

export function ratio(open: number | null | undefined, total: number | null | undefined, unit = ''): string {
  if (open == null || total == null) return '—'
  return `${numberFormat.format(open)} / ${numberFormat.format(total)}${unit ? ` ${unit}` : ''}`
}

export function snowDepth(report: Resort['report']): string {
  if (!report) return '—'
  const { snowMin, snowMax } = report
  if (snowMin === null || snowMax === null || snowMin === snowMax) return measure(snowMax ?? snowMin, 'cm')
  return `${numberFormat.format(snowMin)}–${numberFormat.format(snowMax)} cm`
}

export function formatTime(value: string) {
  return dateFormat.format(new Date(value))
}

export function formatDay(date: string) {
  return dayFormat.format(new Date(date + 'T12:00:00Z'))
}
