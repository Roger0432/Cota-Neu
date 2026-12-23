import { load } from 'cheerio'
import type { Resort } from './catalog.js'
import { amount, pair, reportTime, summary } from './reports.js'

export function plainText(html: string) {
  const $ = load(html)
  $('script,style,svg,noscript,header,footer,nav').remove()
  $('br,div,p,span,li,td,th,dt,dd,h1,h2,h3,h4,b,strong,a').append(' ')
  return $('body').text().replace(/\s+/g, ' ').trim()
}

export function depths(...values: (number | null)[]) {
  const valid = values.filter(v => v !== null)
  return valid.length ? { snowMin: Math.min(...valid), snowMax: Math.max(...valid) } : {}
}

export function counts(runs = '', lifts = '', km = '') {
  const [trailsOpen, trailsTotal] = pair(runs)
  const [liftsOpen, liftsTotal] = pair(lifts)
  const [skiableKmOpen, skiableKmTotal] = pair(km)
  return { trailsOpen, trailsTotal, liftsOpen, liftsTotal, skiableKmOpen, skiableKmTotal }
}

const months = [
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre',
  'janvier février mars avril mai juin juillet août septembre octobre novembre décembre',
  'jan feb mar apr may jun jul aug sep oct nov dec',
].map(s => s.split(' '))

export function namedDate(date = '') {
  const [day, month, year, hour] = date.toLowerCase().replace(/ (?:de|a las|à) /g, ' ').split(' ')
  const n = Math.max(...months.map(m => m.indexOf(month))) + 1
  if (!n) throw new Error('Unrecognized month')
  return reportTime(day + '/' + n + '/' + year + ' ' + (hour ?? ''))
}

function aragon(r: Resort, t: string) {
  if (['astun', 'candanchu'].includes(r.slug)) {
    const forecast = t.match(/(?:para el|Parte de nieve del) \d+\/\d+\/\d+/i)
    const issue = t.match(/Astún-Candanchú \p{L}+, (\d+) (\p{L}+) (\d+:\d+)/u)
    if (!forecast && !issue) throw new Error('Missing issue date')
    const date = forecast ? reportTime(forecast[0]) : namedDate([issue![1], issue![2], new Date().getFullYear(), issue![3]].join(' '))
    const segment = t.split(r.name.toUpperCase() + ' ').find(part => /^(Temperatura|Espesor)/.test(part))
    const info = segment?.split('Espesor min/max (en cm) ')[1]?.split('Km. esquiables ')
    const numbers = t.split('Instalaciones y más ' + r.name + ' ')[1]?.match(/^Pistas (\d+) Ver más información Remontes (\d+)/)
    if (!info || !numbers) throw new Error('Missing sector')
    return summary(date, r.website, { ...depths(...pair(info[0])), skiableKmOpen: amount(info[1]),
      trailsOpen: +numbers[1], liftsOpen: +numbers[2] })
  }
  if (/apertura para mañana/i.test(t)) throw new Error('Tomorrow’s forecast')
  const emitted = t.match(/Emitido a las (\d+:\d+) h del (\d+ de \w+ de \d{4})/)
  if (!emitted) throw new Error('Missing issue date')
  const date = namedDate(emitted[2] + ' ' + emitted[1])
  if (r.slug === 'cerler') {
    return summary(date, r.website, {
      ...counts(t.match(/Pistas \d+ \/ \d+/)?.[0], t.match(/Remontes \d+ \/ \d+/)?.[0]),
      ...depths(...pair(t.match(/\d+\s*\/\s*\d+ Espesor de la nieve/)?.[0] ?? '')),
      skiableKmOpen: amount(t.match(/[\d,.]+ km Kilómetros esquiables/i)?.[0]),
    })
  }
  // Aramón's headline combines both resorts. Only sum a complete set of sectors.
  const sectors = r.slug === 'panticosa' ? ['Sabocos', 'Petrosos'] : ['Sextas-Tres Hombres', 'Izas - Sarrios', 'Anayet', 'Portalet']
  const rows = [...t.matchAll(/(Sabocos|Petrosos|Sextas-Tres Hombres|Izas - Sarrios|Anayet|Portalet) (?:Espesor de la nieve (\d+) \/ (\d+) Calidad de nieve [\p{L} /-]+ )?Pistas (\d+) \/ (\d+) (?:(?!Pistas \d+ \/).)*?Remontes (\d+) \/ (\d+)/gu)]
  const selected = rows.filter(row => sectors.includes(row[1]))
  if (selected.length !== sectors.length || !sectors.every(s => selected.some(row => row[1] === s))) throw new Error('Incomplete sectors')
  const sum = (i: number) => selected.reduce((n, row) => n + Number(row[i]), 0)
  return summary(date, r.website, {
    ...depths(...selected.flatMap(row => [amount(row[2]), amount(row[3])])),
    trailsOpen: sum(4), trailsTotal: sum(5), liftsOpen: sum(6), liftsTotal: sum(7),
    skiableKmOpen: amount(t.match(new RegExp(r.name + ' [0-9.,]+ Km', 'i'))?.[0]),
  })
}

export function parseBulletin(r: Resort, url: string, html: string, snowHtml = '') {
  if (r.bulletin) {
    const $ = load(html)
    const metric = (icon: string) => $('.totaux_row img[src$="/' + icon + '.svg"]').first().siblings('.text').text()
    const snow = $('.meteo_matin img[src$="/image_neige.svg"]').siblings('.text').toArray().map(e => amount($(e).text()))
    const date = $('body').text().replace(/\s+/g, ' ').match(/Mis à jour le (\d+\/\d+\/\d+ à \d+:\d+)/i)
    const totals = counts(metric('DOWNHILL_SKIING'), metric('LIFTS'))
    if (totals.trailsOpen === null && totals.liftsOpen === null) throw new Error('Empty bulletin')
    return summary(reportTime(date?.[1].replace(' à ', ' ') ?? ''), url, {
      sourceName: 'Lumiplan', ...totals, ...depths(...snow.filter(v => v !== 0)),
    })
  }
  const consulted = { retrieved: true }
  const now = new Date().toISOString()
  if (r.slug === 'larra-belagua') {
    const $ = load(html)
    const row = $('tr').filter((_, e) => $(e).children('td').first().text().includes('Larra-Belagua')).last()
    const values = row.children('td').toArray().map(e => amount($(e).text()))
    return summary(now, url, { ...consulted, sourceName: 'ATUDEM', state: row.find('[title]').first().attr('title'),
      trailsOpen: values[3], trailsTotal: values[4], skiableKmOpen: values[5], skiableKmTotal: values[6],
      snowMin: values[7] || null, snowMax: values[8] || null })
  }
  const t = plainText(html)
  const match = (re: RegExp) => t.match(re)?.[1]
  const num = (re: RegExp) => amount(match(re))
  if (r.zone === 'arago') return aragon(r, t)
  if (r.zone === 'andorra') {
    const date = match(/Darrera actualització:.{0,15}?(\d+\/\d+\/\d+ - \d+:\d+)/)
    return summary(reportTime(date?.replace(' - ', ' ') ?? ''), url, {
      ...counts(match(/Pistes ([\d /]+)/), match(/Instal·lacions ([\d /]+)/), match(/Quilòmetres esquiables ([\d /]+)/)),
      ...depths(...pair(match(/Gruixos de neu \(cm\) ([\d -]+)/)?.replace('-', '/') ?? '')),
    })
  }
  if (url.includes('www.n-py.com')) {
    const date = namedDate(match(/Dernière mise à jour le (\d+ \p{L}+ \d{4} à \d+:\d+)/u))
    const snow = match(/Comparer les infos neige (.{1,180}?) Dernière chute/) ?? ''
    return summary(date, url, {
      ...counts(match(/Piste de ski alpin \D{0,60}(\d+\/\d+) Ouvert/), match(/Remontées mécaniques \D{0,60}(\d+\/\d+) Ouvert/)),
      ...depths(...[...snow.matchAll(/(\d+) cm (?:Pied|Interm|Sommet|Haut station|Pont d.Espagne|Cauterets Lys)/g)].map(m => +m[1])),
      state: /Ouverture station Station Fermée/i.test(t) ? 'Tancat' : undefined,
    })
  }
  if (url.includes('www.altiservice.com')) {
    const snow = plainText(snowHtml).match(/Hauteur de neige En haut (\d+)\s*cm En bas (\d+)\s*cm/i)
    return summary(reportTime(match(/Dernière mise à jour (\d+\/\d+\/\d+ \d+:\d+)/) ?? ''), url, {
      ...counts(match(/Pistes ouvertes ([\d/]+)/), match(/Remontées ouvertes ([\d/]+)/)),
      ...depths(amount(snow?.[1]), amount(snow?.[2])),
    })
  }
  if (r.swissId || r.slug === 'malbun') {
    const date = reportTime(match(/(?:Last update|Letzte Änderung): ([\d.]+,? \d+:\d+)/)?.replaceAll('.', '/').replace(',', '') ?? '')
    if (!r.swissId) return summary(date, url, {
      sourceName: 'InfoSnow',
      ...counts(match(/Pisten \((\d+ von \d+)/)?.replace(' von ', '/'), match(/Anlagen \((\d+ von \d+)/)?.replace(' von ', '/')),
      ...depths(num(/im Pistengebiet unten (\d+) cm/), num(/im Pistengebiet oben (\d+) cm/)),
    })
    return summary(date, url, {
      sourceName: 'Suïssa Turisme',
      ...counts('', match(/Lifts open ([\d/]+)/), match(/Pistes open \(open today\/total\) ([\d./]+) km/)),
      ...depths(num(/Depth of snow in resort(?: at [\d,]+ metres)? (\d+) cm/), num(/Depth of snow on upper runs(?: at [\d,]+ metres)? (\d+) cm/)),
    })
  }
  if (r.zone === 'alemanya') {
    const sector = t.split(r.name + ' Lifts & cable cars ')[1]?.split(' Lifts & cable cars ')[0] ?? ''
    return summary(now, url, { ...consulted,
      ...counts(sector.match(/Ski runs (\d+ of \d+) open/)?.[1].replace(' of ', '/'), sector.match(/^(\d+ of \d+) open/)?.[1].replace(' of ', '/')),
      snowMax: r.slug === 'zugspitze' ? num(/Snow depth Mountain (\d+) cm/) : null,
    })
  }
  if (r.slug === 'madonna-campiglio') return summary(now, url, {
    ...consulted, scope: 'Campiglio Dolomiti di Brenta',
    ...counts('', match(/([\d /]+) Lift status/), match(/([\d /]+) Ski run status Km/)),
    ...depths(num(/Snow (\d+) cm at 1500m/), num(/(\d+) cm at 2200m/)),
  })
  if (r.slug === 'solden') return summary(now, url, {
    ...consulted,
    ...counts('', match(/(\d+ of \d+) Lifts/)?.replace(' of ', '/'), match(/([\d.]+ of [\d.]+)\s*km Slopes/)?.replace(' of ', '/')),
    ...depths(num(/(\d+)-\d+ cm Snow report/), num(/-(\d+) cm Snow report/)),
  })
  if (r.slug === 'ischgl') {
    const $ = load(html)
    const facilities = (suffix: string) => amount($('a[href="/en/winter/silvretta-arena/open-facilities' + suffix + '"]').first().text())
    return summary(now, url, {
      ...consulted, scope: 'Silvretta Arena · Ischgl/Samnaun',
      liftsOpen: facilities(''), skiableKmOpen: facilities('?type=slope'),
      ...depths(num(/(\d+) cm Mountain \(2320 m\)/), num(/(\d+) cm Valley \(1400 m\)/)),
    })
  }
  if (r.slug === 'lech-zurs' || r.slug === 'st-anton-arlberg') {
    const $ = load(html)
    // The second page lists neighbouring sectors. Count only the current sector.
    const open = (path: string) => {
      const items = $('.sa-primary .sa-item').has('img.sa-type-icon[src*="' + path + '"]')
      const available = items.find('.sa-status-icon[alt="open"]').length
      const closed = items.find('.sa-status-icon[alt="closed"]').length
      return items.length && items.length === available + closed ? available + '/' + items.length : ''
    }
    return summary(reportTime(match(/Today ([\d/]+)/) ?? ''), url, {
      ...counts(open('/piste_'), open('/lift_types/')),
      ...depths(num(/Snow \(valley\) (\d+) cm/), num(/Snow \(mountain\) (\d+) cm/)),
      scope: r.slug === 'lech-zurs' ? 'Lech–Oberlech–Zürs' : 'St. Anton–St. Christoph–Stuben',
    })
  }
  if (r.slug === 'alta-badia') return summary(now, url, {
    ...consulted, ...counts('', match(/Open lifts ([\d /]+)/), match(/Open slopes ([\d /]+)/)),
    ...depths(num(/Snow height on the mountain (\d+) cm/), num(/Snow height on valley (\d+) cm/)),
  })
  if (r.slug === 'val-gardena') {
    const levels = plainText(snowHtml).match(/Snow level Valley: (\d+) cm Mount\.: (\d+) cm/)
    return summary(now, url, {
      ...depths(amount(levels?.[1]), amount(levels?.[2])),
      ...consulted, scope: 'Val Gardena / Alpe di Siusi',
      ...counts(match(/Number of open slopes: (\d+ of \d+)/)?.replace(' of ', '/'), '',
        match(/Km of skiable slopes: ([\d.,]+ of [\d.,]+)/)?.replace(' of ', '/')),
    })
  }
  if (r.slug === 'vogel') return summary(now, url, {
    ...consulted, ...counts('', match(/Operating ([\d/]+) lifts/), match(/([\d.,]+ km\/ [\d.,]+) km slopes/)?.replace('km', '')),
    snowMax: num(/snow depths Ski resort: (\d+)\s*cm/i),
    state: /WE ARE CURRENTLY CLOSED/i.test(t) ? 'Tancat' : undefined,
  })
  throw new Error('Unknown source')
}
