import { amount, reportTime, summary, type SkiReport } from './reports.js'
import { counts, depths, namedDate, plainText } from './bulletins.js'
import type { Resort } from './catalog.js'

export const esquiadesUrl = 'https://www.esquiades.com/informacion-interes/estado-pistas/'
const names: Record<string, string> = {
  astun: 'Astún y Candanchú', candanchu: 'Astún y Candanchú', 'cambre-aze': "Cambre d'Aze",
  'ax-3-domaines': 'AX 3 Domaines', 'font-romeu': 'Font-Romeu Pyrénées 2000',
}

export function esquiades(t: string, r: Resort) {
  const region = r.zone === 'arago' ? 'Pirineo Aragonés' : r.zone === 'catalunya' ? 'Pirineo Catalán' : 'Pirineo Francés'
  const section = t.split(region + ' Kms Pistas Última nevada Espesores ')[1] ?? ''
  const [rows, date] = section.split('Última actualización del ')
  const name = names[r.slug] ?? r.name
  const row = rows.split(name + ' ' + region + ' ')[1]?.match(/^(Abierta|Cerrada) Kms (.*?) Pistas (.*?) Última nevada .*? Espesores ([^ ]+) cm/)
  if (!row) throw new Error('Station missing from Esquiades')
  const closed = row[1] === 'Cerrada'
  return summary(namedDate(date), esquiadesUrl, {
    sourceName: 'Esquiades', state: row[1], scope: name === names.astun ? 'Domini Astún–Candanchú' : undefined,
    ...counts(closed ? '0/' + row[3].split('/').pop() : row[3], '', closed ? row[2].replace('-', '0') : row[2]),
    ...depths(...row[4].split('-').map(amount)),
  })
}

export function skiResort(html: string, url: string) {
  const t = plainText(html)
  const date = namedDate(t.match(/Updated on: (\d+ \w+ \d{4})/)?.[1])
  const snow = t.match(/Snow depths (\d+) cm Mountain \([^)]*\) (\d+) cm Base/)
  return summary(date, url, {
    sourceName: 'Skiresort', state: /Ski resort closed/i.test(t) ? 'Tancat' : undefined,
    ...counts('', t.match(/(\d+ of \d+) lifts/)?.[1].replace(' of ', '/'),
      t.match(/([\d.,]+ of [\d.,]+) km of slopes/)?.[1].replace(' of ', '/')),
    ...depths(amount(snow?.[1]), amount(snow?.[2])),
  })
}

// Read the two JSON representations embedded in the public national bulletin.
// Never execute scripts. Join the chunks first as a resort may straddle a boundary.
export function nationalReports(html: string, source: string) {
  const chunks: string[] = []
  for (const match of html.matchAll(/<script[^>]*>self\.__next_f\.push\((\[1,".*?"\])\)<\/script>/gs)) {
    try { chunks.push(JSON.parse(match[1])[1]) } catch { continue }
  }
  type Row = Record<string, unknown>
  const rows = new Map<number, Row>()
  const kms = new Map<number, Row>()
  const object = (v: unknown): v is Row => typeof v === 'object' && v !== null
  function visit(o: unknown) {
    if (!object(o)) return
    if (object(o.path) && o.id && o.path.uuid === o.id && o.upd) {
      rows.set(Number(o.id), o)
    } else if (o.uuid && o.snow && o.updatedAt && object(o.km)) {
      kms.set(Number(o.uuid), o.km)
    } else {
      for (const item of Object.values(o)) visit(item)
    }
  }
  for (const line of chunks.join('').split('\n')) {
    if (!line.includes('"upd"') && !line.includes('"updatedAt"')) continue
    try { visit(JSON.parse(line.slice(line.indexOf(':') + 1))) } catch { continue }
  }
  const result = new Map<number, SkiReport>()
  const num = (v: unknown) => typeof v === 'number' && v >= 0 ? v : null
  for (const [id, row] of rows) {
    const date = Date.parse(String(row.upd))
    if (!Number.isFinite(date)) continue
    const km = kms.get(id)
    try {
      result.set(id, summary(new Date(date).toISOString(), source, {
        sourceName: 'OnTheSnow',
        state: row.flag === 2 || row.flag === 3 ? 'Tancat' : row.flag === 1 ? 'Obert' : undefined,
        trailsOpen: num(row.ro), trailsTotal: num(row.rt), liftsOpen: num(row.lo), liftsTotal: num(row.lt),
        skiableKmOpen: row.ro && km?.open === 0 ? null : num(km?.open), skiableKmTotal: num(km?.total),
        ...depths(num(row.base) || null, num(row.mid) || null, num(row.summit) || null),
      }))
    } catch { continue }
  }
  if (!result.size) throw new Error('Missing national bulletin')
  return result
}

export function renderedReport(r: Resort, text: string) {
  const t = text.replace(/\s+/g, ' ')
  if (r.slug === 'krvavec') {
    const date = t.match(/Zadnjič posodobljeno: (\d+)\. (\w+) (\d+), (\d+:\d+)/i)
    if (!date) throw new Error('Missing date')
    const month = 'jan feb mar apr maj jun jul avg sep okt nov dec'.split(' ').indexOf(date[2].toLowerCase()) + 1
    return summary(reportTime(date[1] + '/' + month + '/' + date[3] + ' ' + date[4]), r.website, {
      ...counts(t.match(/(\d+\s*\/\s*\d+) PROGE/i)?.[1], t.match(/(\d+\s*\/\s*\d+) NAPRAVE/i)?.[1]),
      snowMax: amount(t.match(/(\d+) cm SNEŽNA ODEJA/i)?.[1]),
    })
  }
  const date = reportTime(t.match(/Mise à jour du \d+\/\d+\/\d+ \d+:\d+/i)?.[0] ?? '')
  const ratios = t.match(/\d+\s*\/\s*\d+/g)
  const snow = t.match(/HAUTEUR DE NEIGE (\d+) CM (\d+) CM/i)
  if (!ratios || ratios.length < 2) throw new Error('Missing Digisnow totals')
  return summary(date, r.website, {
    ...counts(ratios[1], ratios[0]), ...depths(amount(snow?.[1]), amount(snow?.[2])),
  })
}
