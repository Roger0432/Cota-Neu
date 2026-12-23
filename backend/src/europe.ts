import type { Resort } from './catalog.js'
import { currentReport, type SkiReport } from './reports.js'
import { SourceCache } from './snapshots.js'
import { renderReport } from './scraper.js'
import { parseBulletin, plainText } from './bulletins.js'
import { esquiades, esquiadesUrl, nationalReports, renderedReport, skiResort } from './portals.js'

const countries: Record<string, string> = {
  catalunya: 'spain', arago: 'spain', andorra: 'andorra', 'pirineu-frances': 'france', 'alps-francesos': 'france',
  italia: 'italy', austria: 'austria', alemanya: 'germany', suissa: 'switzerland', eslovenia: 'slovenia', liechtenstein: 'liechtenstein',
}

const pending = new Map<string, Promise<string>>()
function page(url: string) {
  const existing = pending.get(url)
  if (existing) return existing
  const request = fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'accept-language': 'en,fr;q=0.8' } })
    .then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status)
      return response.text()
    }).finally(() => pending.delete(url))
  pending.set(url, request)
  return request
}

const ttl = 25 * 60_000
const reports = new Map([...new Set(Object.values(countries))].map(country => {
  const url = 'https://www.onthesnow.co.uk/' + country + '/skireport'
  return [country, new SourceCache(country, ttl, async () => nationalReports(await page(url), url))]
}))
const pyrenees = new SourceCache('esquiades', ttl, async () => plainText(await page(esquiadesUrl)))

function bulletinUrl(r: Resort) {
  if (r.bulletin) return 'https://bulletinv3.lumiplan.pro/bulletin.php?station=' + r.bulletin + '&lang=fr&isSoir=false'
  if (r.swissId) return 'https://snow.myswitzerland.com/snow_reports/' + r.swissId + '/'
  if (r.slug === 'solden') return 'https://www.soelden.com/en'
  if (r.slug === 'lech-zurs' || r.slug === 'st-anton-arlberg') {
    const id = r.slug === 'lech-zurs' ? 'lech_zuers' : 'anton'
    return 'https://srm-reports.intermaps.com/skiarlberg_snow_letter_' + id + '?lang=en'
  }
  if (r.slug === 'malbun') return 'https://www.infosnow.ch/~apgmontagne/?tab=web&xid=66&saison=1&lang=de'
  if (r.slug === 'larra-belagua') return 'https://www.atudem.es/20151009/Partes-nieve.aspx'
  if (['andorra', 'arago'].includes(r.zone) || /www\.(n-py|altiservice)\.com/.test(r.website) ||
    ['madonna-campiglio', 'ischgl', 'alta-badia', 'val-gardena', 'garmisch-classic', 'zugspitze', 'vogel'].includes(r.slug)) return r.website
}

function liveWidget(r: Resort) {
  return renderReport(r.website, async p => {
    if (r.slug === 'krvavec') {
      await p.waitForFunction(() => {
        const text = document.body?.innerText ?? ''
        const year = text.match(/Zadnjič posodobljeno: \d+\. \w+ (\d{4})/i)?.[1]
        return Number(year) === new Date().getFullYear() && /\d+\s*\/\s*\d+\s*PROGE/i.test(text)
      }, undefined, { timeout: 6000 })
      return renderedReport(r, await p.locator('body').innerText())
    }
    const widgets = p.locator('widget-digisnow-stats-estate,widget-digisnow-ski-area,widget-digisnow-snow')
    await p.waitForFunction(() => {
      const area = document.querySelector('widget-digisnow-ski-area')?.shadowRoot
      const totals = Array.from(document.querySelectorAll('widget-digisnow-stats-estate')).map(w => w.shadowRoot?.textContent).join(' ')
      return /Mise à jour du/i.test(area?.textContent ?? '') && /\d+\s*\/\s*\d+/.test(totals)
    }, undefined, { timeout: 6500 })
    const text = await widgets.evaluateAll(nodes => nodes.flatMap(node =>
      Array.from(node.shadowRoot?.children ?? []).filter(e => e.tagName !== 'STYLE').map(e => (e as HTMLElement).innerText)
    ).join(' '))
    return renderedReport(r, text)
  })
}

export function parseCircuits(html: string) {
  const routes = [...plainText(html).matchAll(/(Zerrillar|Cruz de Osaba|Zamukadoia|Koixta): ([\d,.]+) kil?ómetros/gi)]
  if (!routes.length) throw new Error('Missing Nordic routes')
  return routes.map(m => ({ name: m[1], km: Number(m[2].replace(',', '.')) }))
}

export async function fetchCircuits(url: string) {
  return parseCircuits(await page(url))
}

// Live lift counters are reset as facilities close. Outside operating hours
// prefer a dated daily bulletin to a partial count from the night shift.
const localTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
})

export function preferDayReport(r: Resort, now: number) {
  const hour = localTime.format(now).slice(-5)
  return (r.bulletin || r.swissId || r.website.includes('altiservice.com') || r.website.includes('n-py.com')) &&
    (hour < '09:00' || hour >= '16:30')
}

export async function fetchEuropeanReport(r: Resort) {
  const sources: (() => Promise<SkiReport | undefined>)[] = []
  const id = r.snowId
  const national = async () => id ? (await reports.get(countries[r.zone])?.get())?.data.get(id) : undefined
  const daily = preferDayReport(r, Date.now())
  if (daily && id) sources.push(async () => {
    const report = await national()
    const today = localTime.format(Date.now()).slice(0, 10)
    if (!report || localTime.format(Date.parse(report.asOf)).slice(0, 10) !== today) return
    if (report.trailsOpen != null || report.skiableKmOpen != null || report.status === 'closed') return report
  })
  const url = bulletinUrl(r)
  if (url) sources.push(async () => {
    const levels = url.includes('altiservice.com') ? url.replace('/info-pistes', '/meteo-et-enneigement')
      : r.slug === 'val-gardena' ? new URL('../', url).href : null
    const [html, snow] = await Promise.all([page(url), levels ? page(levels).catch(() => '') : ''])
    return parseBulletin(r, url, html, snow)
  })
  if (['ax-3-domaines', 'guzet', 'krvavec'].includes(r.slug)) sources.push(() => liveWidget(r))
  const skiResortFallback = async () => {
    const skiId = r.slug === 'bormio' ? 'bormio-cima-bianca' : r.slug
    const url = 'https://www.skiresort.com/en/ski-resort/' + skiId + '/snow-report/'
    return skiResort(await page(url), url)
  }
  if (r.slug === 'luchon-superbagneres') sources.push(skiResortFallback)
  if (['arago', 'pirineu-frances', 'catalunya'].includes(r.zone)) {
    sources.push(async () => esquiades((await pyrenees.get())?.data ?? '', r))
  }
  if (id) sources.push(national)
  if (['bormio', 'krvavec', 'malbun', 'cerler', 'formigal', 'panticosa', 'candanchu'].includes(r.slug)) {
    sources.push(skiResortFallback)
  }
  for (const source of sources) {
    try {
      const report = currentReport(await source(), Date.now())
      if (report) return report
    } catch (error) {
      if (process.env.DEBUG_REPORTS) console.warn(r.slug, String(error).slice(0, 100))
    }
  }
  if (!sources.length) return undefined // Abodi publishes routes, without a daily opening bulletin.
  throw new Error('No current snow report')
}
