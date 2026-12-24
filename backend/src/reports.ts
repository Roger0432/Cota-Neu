import { load, type CheerioAPI } from 'cheerio'

interface Observation {
  elevation: number | null
  temperature: number
  wind: number | null
}

interface Fields {
  retrieved?: boolean
  scope?: string
  sourceName?: string
  closedSeason?: string
  snowMin?: number | null
  snowMax?: number | null
  quality?: string | null
  trailsOpen?: number | null
  trailsTotal?: number | null
  skiableKmOpen?: number | null
  skiableKmTotal?: number | null
  liftsOpen?: number | null
  liftsTotal?: number | null
  observation?: Observation | null
  state?: string
}

const madrid = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

// Source dates are Madrid local time. Preserve day-only precision where no hour is published.
export function reportTime(text: string) {
  const match = text.match(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b(?:[\s,(]+(\d{1,2}):(\d{2})\s*(AM|PM)?)?/i)
  if (!match) throw new Error('Missing publication date')
  const [, d, m, y, h, min, period] = match
  if (period && (+h < 1 || +h > 12)) throw new Error('Invalid publication hour')
  const hour = period ? Number(h) % 12 + (period.toUpperCase() === 'PM' ? 12 : 0) : Number(h ?? 0)
  const wall = Date.UTC(Number(y.padStart(4, '20')), +m - 1, +d, hour, Number(min ?? 0))
  const local = new Date(wall).toISOString().slice(0, 16).replace('T', ' ')
  const date = y.padStart(4, '20') + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0')
  const utc = [wall - 3600000, wall - 7200000].find(t => madrid.format(t) === local)
  if (!utc || !local.startsWith(date) || hour > 23 || Number(min) > 59) throw new Error('Invalid publication date')
  return h ? new Date(utc).toISOString() : date
}

export function freshness(asOf: string, now: number) {
  if (asOf.length === 10) {
    const today = madrid.format(now).slice(0, 10)
    return asOf === today ? 'current' : asOf < today ? 'old' : 'future'
  }
  const elapsed = now - Date.parse(asOf)
  return elapsed < -600000 ? 'future' : elapsed > 36 * 3600000 ? 'old' : 'current'
}

export function amount(text?: string) {
  const match = text?.match(/-?\d+(?:[.,]\d+)?/)
  return match ? Number(match[0].replace(',', '.')) : null
}

export function pair(text: string) {
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/)
  return [amount(match?.[1]), amount(match?.[2])] as const
}

export function summary(asOf: string, source: string, fields: Fields) {
  for (const value of Object.values(fields)) {
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) throw new Error('Invalid ski metric')
  }
  const { snowMin = null, snowMax = null, quality, state = '', observation = null } = fields
  const invalidRange = snowMin !== null && snowMax !== null && snowMin > snowMax
  const total = (open?: number | null, count?: number | null) =>
    count && count >= (open ?? 0) ? count : null
  const trailsTotal = total(fields.trailsOpen, fields.trailsTotal)
  const liftsTotal = total(fields.liftsOpen, fields.liftsTotal)
  const skiableKmTotal = total(fields.skiableKmOpen, fields.skiableKmTotal)
  const closed = /^(tanca[td]|cerrad)/i.test(state)
  // An explicit closure takes precedence over counts left in the page template.
  const trailsOpen = closed && fields.trailsOpen ? null : fields.trailsOpen ?? null
  const liftsOpen = closed && fields.liftsOpen ? null : fields.liftsOpen ?? null
  const skiableKmOpen = closed && fields.skiableKmOpen ? null : fields.skiableKmOpen ?? null
  let status: 'closed' | 'open' | 'partial' | null = null
  if (closed) status = 'closed'
  else if (trailsOpen || skiableKmOpen || (trailsOpen === null && skiableKmOpen === null && /^(obert|abiert)/i.test(state))) {
    status = (trailsTotal && trailsOpen !== null && trailsOpen < trailsTotal) ||
      (skiableKmTotal && skiableKmOpen !== null && skiableKmOpen < skiableKmTotal) ? 'partial' : 'open'
  }
  if (!status && [trailsOpen, skiableKmOpen, liftsOpen, snowMin, snowMax].every(n => n === null)) {
    throw new Error('Missing ski report')
  }
  return {
    retrieved: fields.retrieved ?? false, scope: fields.scope ?? null,
    sourceName: fields.sourceName ?? 'Part oficial', closedSeason: fields.closedSeason ?? null,
    source, asOf, status, observation, trailsOpen, trailsTotal, liftsOpen, liftsTotal, skiableKmOpen, skiableKmTotal,
    snowMin: invalidRange ? null : snowMin,
    snowMax: invalidRange ? null : snowMax,
    quality: quality && !/^([-–—]|no aplica|n\/a)$/i.test(quality) ? quality : null,
    trailPercent: trailsTotal && trailsOpen !== null ? 100 * trailsOpen / trailsTotal : null,
    liftPercent: liftsTotal && liftsOpen !== null ? 100 * liftsOpen / liftsTotal : null,
  }
}

function text($: CheerioAPI, selector: string) {
  return $(selector).first().text().replace(/\s+/g, ' ').trim()
}

function pirineu($: CheerioAPI, url: string) {
  const read = (selector: string) => text($, selector)
  const highlights = new Map<string, string>()
  $('.highlight-container-item').each((_, node) => {
    const label = $(node).find('.elementor-icon-box-title').text().trim().toLowerCase()
    highlights.set(label, $(node).find('.highlight-info').text().trim())
  })
  if (!highlights.has('pistes')) throw new Error('No winter highlights')
  const [trailsOpen, trailsTotal] = pair(highlights.get('pistes') ?? '')
  const [liftsOpen, liftsTotal] = pair(highlights.get('remuntadors') ?? '')
  const [skiableKmOpen, skiableKmTotal] = pair(highlights.get('km esquiables') ?? '')
  const depth = read('.status-snow-min-max')
  const observations: Observation[] = []
  $('.meteo-observation-item').each((_, e) => {
    const metric = (key: string) => amount($(e).find('.meteo-observation-' + key).text())
    const temperature = metric('temperature')
    if (temperature !== null) observations.push({ temperature, elevation: metric('altitude'), wind: metric('wind-speed') })
  })
  return summary(reportTime(read('.status-date-updated')), url, {
    state: [read('.status-is-open-false'), read('.status-is-open-true')].find(t => /^(obert|tancat)/i.test(t)),
    trailsOpen, trailsTotal, skiableKmOpen, skiableKmTotal, liftsOpen, liftsTotal,
    snowMin: amount(depth.match(/(\d+)\s*cm\s*mín/i)?.[1]),
    snowMax: amount(depth.match(/(\d+)\s*cm\s*màx/i)?.[1]),
    quality: read('.status-snow-quality'),
    observation: observations.sort((a, b) => (a.elevation ?? Infinity) - (b.elevation ?? Infinity))[0],
  })
}

function masella($: CheerioAPI, url: string) {
  const value = (name: string) => text($, '.meteo-icons [data-title="' + name + '"]')
  const temperature = amount(text($, '.temperatura-header .temp'))
  return summary(reportTime(text($, '.meteo-icons [title="Data"]')), url, {
    trailsOpen: amount(value('PISTAS ABIERTAS')), liftsOpen: amount(value('REMONTES ABIERTOS')),
    skiableKmOpen: amount(value('KM ESQUIABLES')), quality: value('TIPO NIEVE'),
    snowMin: amount(value('ESPESOR MINIMO')), snowMax: amount(value('ESPESOR MAXIMO')),
    observation: temperature === null ? null : {
      temperature, elevation: amount(text($, '.temperatura-header .station').match(/(\d+)\s*m/)?.[1]), wind: null,
    },
  })
}

function portDelComte($: CheerioAPI, url: string) {
  const read = (selector: string) => text($, selector)
  const pistes = $('.pistas-contenedor .pista').filter((_, node) =>
    /blava|verda|vermella|negra/i.test($(node).find('.pista-tipo').text()))
  const lifts = $('.remonte .remonte-estado span')
  const trailsOpen = amount(read('.resumen-pistas > span'))
  return summary(reportTime(read('.actualizacion-pistas')), url, {
    state: read('.estado-estacion-pista span'), trailsOpen,
    trailsTotal: pistes.filter('.obert').length === trailsOpen ? pistes.length : null,
    liftsOpen: lifts.length && lifts.filter('.obert, .tancat').length === lifts.length ? lifts.filter('.obert').length : null,
    liftsTotal: lifts.length, skiableKmOpen: amount(read('.kilometros-pistas span')),
    snowMin: amount(read('.gruix-min-pistas span')), snowMax: amount(read('.gruix-max-pistas span')),
    quality: read('.qualitat-pistas span'),
  })
}

function tavascan($: CheerioAPI, url: string) {
  const heading = $('.elementor-heading-title').filter((_, el) => /Actualitzat el/i.test($(el).text())).first().text()
  const field = (label: string) => $('.jet-headline').filter((_, el) =>
    $(el).find('.jet-headline__first').text().trim() === label).first().find('.jet-headline__second').text().trim()
  // The Nordic area has its own trail count and is never an alpine fallback.
  const alpine = $('.elementor-accordion-item, .jet-toggle, details').filter((_, el) =>
    /^Àrea (?:d.esquí )?alp[ií]/i.test($(el).text().trim())).first().text()
  const [trailsOpen, trailsTotal] = pair(alpine.match(/Pistes obertes:\s*[\d /]+/i)?.[0] ?? '')
  const depth = field('Gruix de neu:').match(/\d+/g)
  return summary(reportTime(heading), url, {
    closedSeason: field('Alpí:').match(/^tancat(?:a)?\s+(?:tota la )?temporada\s+(\d{4}[-–]\d{4})/i)?.[1].replace('–', '-'),
    state: field('Alpí:') || heading.match(/ESTACIÓ\s+(TANCADA)/i)?.[1],
    trailsOpen, trailsTotal, quality: field('Qualitat de la neu:'),
    snowMin: amount(depth?.[0]), snowMax: amount(depth?.[1]),
  })
}

// Only accept dated, labelled totals. Never infer the station totals from sector rows.
export function parseBaqueira(body: string, url: string) {
  const updated = body.match(/actualiza(?:do|ción)[^\d]{0,20}\d{1,2}\/\d{1,2}\/\d{2,4}(?:[\s,]+\d{1,2}:\d{2})?/i)
  const totals = body.split(/(?:^\s*(?:Baqueira|Beret|Baciver|Bonaigua)\s*$|Baqueira\s+1800|por sectores|estado de los sectores)/im)[0]
  const [trailsOpen, trailsTotal] = pair(totals.match(/pistas(?: abiertas)?\s*:?\s*[\d /]+/i)?.[0] ?? '')
  const [liftsOpen, liftsTotal] = pair(totals.match(/remontes(?: abiertos)?\s*:?\s*[\d /]+/i)?.[0] ?? '')
  const [skiableKmOpen, skiableKmTotal] = pair(totals.match(/(?:km|kil[oó]metros)(?: esquiables)?(?: abiertos)?\s*:?\s*[\d., /]+/i)?.[0] ?? '')
  // Only present a station-wide quality when the reporting sectors agree.
  const qualities = new Set(Array.from(body.matchAll(/tipo de nieve:\s*([^\r\n]+)/gi),
    match => match[1].trim().toLowerCase()).filter(value => /[a-z]/i.test(value)))
  const [quality] = qualities
  const translations: Record<string, string> = { polvo: 'Pols', primavera: 'Primavera', dura: 'Dura', húmeda: 'Humida' }
  const depth = totals.match(/espesor(?: de nieve)?\s*:?\s*(\d+)\s*(?:cm)?\s*[-/–]\s*(\d+)\s*cm/i)
  return summary(reportTime(updated?.[0] ?? ''), url, {
    trailsOpen, trailsTotal, liftsOpen, liftsTotal, skiableKmOpen, skiableKmTotal,
    quality: qualities.size === 1 ? translations[quality] ?? quality : null,
    snowMin: amount(depth?.[1]), snowMax: amount(depth?.[2]),
  })
}

export function parseReport(html: string, url: string) {
  const $ = load(html)
  switch (new URL(url).hostname) {
    case 'pirineu365.cat': return pirineu($, url)
    case 'www.masella.com': return masella($, url)
    case 'portdelcomte.net': return portDelComte($, url)
    case 'www.tavascan365.com': return tavascan($, url)
    default: throw new Error('Unknown report source')
  }
}

export type SkiReport = ReturnType<typeof summary>

// Seasonal closures outlive daily bulletins. Keep only the explicit alpine closure,
// never an old depth, lift count, Nordic opening or weather observation.
export function currentReport(report: SkiReport | undefined, now: number): SkiReport | null {
  if (!report || freshness(report.asOf, now) === 'future') return null
  if (report.retrieved && now - Date.parse(report.asOf) > 3600000) return null
  if (report.closedSeason) {
    const [start, end] = report.closedSeason.split('-').map(Number)
    const today = madrid.format(now).slice(0, 10)
    if (end === start + 1 && today >= start + '-09-01' && today < end + '-07-01') {
      return summary(report.asOf, report.source, { state: 'Tancat', closedSeason: report.closedSeason, trailsOpen: 0 })
    }
  }
  return freshness(report.asOf, now) === 'current' ? report : null
}

// The regional tourism board publishes only day, month and local time.
export function parseLleida(html: string, url: string, now: number) {
  const $ = load(html)
  const updated = $('.estat-neu__dades').next('.nota').text().trim()
  const date = updated.match(/Actualitzat:\s*(\d{1,2})\s+(?:de\s+|d['’])?([a-z]+)\.?,\s*(\d{1,2}:\d{2})/i)
  if (!date) throw new Error('Missing Neu de Lleida date')
  const months = ['gen', 'feb', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'des']
  const month = months.indexOf(date[2].slice(0, 3).toLowerCase()) + 1
  const today = madrid.format(now)
  const year = Number(today.slice(0, 4)) - (month === 12 && today.slice(5, 7) === '01' ? 1 : 0)
  const asOf = reportTime(date[1] + '/' + month + '/' + year + ' ' + date[3])
  const values = new Map<string, string>()
  $('.estat-neu__dades dt, .xifres dt').each((_, node) => {
    values.set($(node).text().trim(), $(node).next('dd').text().trim())
  })
  const [trailsOpen, trailsTotal] = pair(values.get('Pistes') ?? '')
  const [skiableKmOpen, skiableKmTotal] = pair(values.get('Km esquiables') ?? '')
  return summary(asOf, url, {
    sourceName: 'Neu de Lleida', state: values.get('Estat'), trailsOpen, trailsTotal, skiableKmOpen, skiableKmTotal,
    snowMin: amount(values.get('Gruix mín.')), snowMax: amount(values.get('Gruix màx.')), quality: values.get('Qualitat'),
  })
}
