import assert from 'node:assert/strict'
import test from 'node:test'
import { currentReport, parseLleida, freshness, parseBaqueira, parseReport } from './src/reports.ts'

const pirineu = 'https://pirineu365.cat/lamolina/en-directe/infoneu/'
const masella = 'https://www.masella.com/'
const port = 'https://portdelcomte.net/pistes/'
const tavascan = 'https://www.tavascan365.com/estacio-de-muntanya-de-tavascan/butlleti-informatiu/'
const baqueira = 'https://www.baqueira.es/es/estado-de-la-estacion'
const highlight = (label, count) => `<div class="highlight-container-item">
    <h3 class="elementor-icon-box-title">${label}</h3>
    <div class="highlight-info">${count}</div>
  </div>`
const time = '<div class="status-date-updated">22/12/2026 08:00</div>'

test('Pirineu365 uses labels, preserves a zero wind reading and selects one observation point', () => {
  const report = parseReport(time + highlight('Remuntadors', '3 / 16') + highlight('Pistes', '3 / 67') +
    highlight('Km esquiables', '7,5 / 71') + `
    <div class="status-snow-min-max">20 cm mín - 40 cm màx</div>
    <div class="status-snow-quality">Dura</div>
    <div class="meteo-observation-item"><i class="meteo-observation-temperature">-8 ºC</i>
      <i class="meteo-observation-altitude">2537 m</i></div>
    <div class="meteo-observation-item"><i class="meteo-observation-temperature">-3,2 ºC</i>
      <i class="meteo-observation-altitude">1664 m</i><i class="meteo-observation-wind-speed">0 km/h</i></div>`, pirineu)
  assert.equal(report.asOf, '2026-12-22T07:00:00.000Z')
  assert.equal(report.status, 'partial')
  assert.equal(report.trailsTotal, 67)
  assert.equal(report.skiableKmOpen, 7.5)
  assert.equal(report.liftsTotal, 16)
  assert.deepEqual([report.snowMin, report.snowMax, report.quality], [20, 40, 'Dura'])
  assert.deepEqual(report.observation, { elevation: 1664, temperature: -3.2, wind: 0 })
})

test('A closed station stays closed even with residual lift counts', () => {
  const report = parseReport(time + highlight('Pistes', '0 / 14') + highlight('Remuntadors', '3 / 8') +
    '<p class="status-is-open-false">Tancat</p><p class="status-snow-min-max">0 cm mín - 0 cm màx</p>', pirineu)
  assert.equal(report.status, 'closed')
  assert.equal(report.snowMin, 0)
  assert.equal(report.trailPercent, 0)
  assert.equal(report.liftsOpen, null)
})

test('An empty template, summer activities or a missing date do not produce a report', () => {
  assert.throws(() => parseReport(time + highlight('Circuits de bici', '3 / 5'), pirineu))
  assert.throws(() => parseReport(time + highlight('Pistes', '—'), pirineu))
  assert.throws(() => parseReport(highlight('Pistes', '2 / 4'), pirineu))
  assert.throws(() => parseReport('<div class="actualizacion-pistas">31/02/26</div>', port), /Invalid publication/)
})

test('Masella has a dated summary with no denominator', () => {
  const report = parseReport(`<div class="meteo-icons"><span title="Data">Dia<br>22/12/2026</span>
    <span data-title="PISTAS ABIERTAS">1</span><span data-title="ESPESOR MAXIMO">/40cm</span></div>`, masella)
  assert.equal(report.trailsOpen, 1)
  assert.equal(report.trailsTotal, null)
  assert.equal(report.snowMax, 40)
  assert.equal(report.asOf, '2026-12-22')
  assert.equal(freshness(report.asOf, Date.parse('2026-12-21T22:59Z')), 'future')
  assert.equal(freshness(report.asOf, Date.parse('2026-12-21T23:00Z')), 'current')
  assert.equal(freshness(report.asOf, Date.parse('2026-12-22T23:00Z')), 'old')
})

test('Port del Comte handles summer time, decimals and excludes sledging', () => {
  const report = parseReport(`<div class="actualizacion-pistas">01/04/26 (02:09 PM)</div>
    <div class="resumen-pistas"><span>Total pistas oberts: 1</span></div>
    <div class="pistas-contenedor">
      <div class="pista obert"><div class="pista-tipo">verda</div></div>
      <div class="pista tancat"><div class="pista-tipo">trineus</div></div>
    </div><div class="kilometros-pistas"><span>5,9 km</span></div>`, port)
  assert.equal(report.trailsTotal, 1)
  assert.equal(report.skiableKmOpen, 5.9)
  assert.equal(report.asOf, '2026-04-01T12:09:00.000Z')
  assert.equal(freshness(report.asOf, Date.parse('2026-04-03T00:10Z')), 'old')
})

test('Tavascan cannot inherit the Nordic count or opening state', () => {
  const report = parseReport(`<p class="elementor-heading-title">Actualitzat el 09/12/2026 ESTACIÓ OBERTA</p>
    <span class="jet-headline"><span class="jet-headline__first">Alpí:</span>
    <span class="jet-headline__second">tancat temporada 2026-2027</span></span>
    <details>Àrea nòrdic Pistes obertes: 7/7</details>`, tavascan)
  assert.equal(report.status, 'closed')
  assert.equal(report.trailsOpen, null)
})

test('Baqueira reads the official summary, including zero lifts, independently of sector counters', () => {
  const text = `ACTUALIZADO 24/12/2026 17:05H
Kilómetros esquiables
109/175
Remontes
0/36
Kilómetros pisados
84/109
Pistas abiertas
83/133
Espesor
60/100 cm
BAQUEIRA
PISTAS
36/39
REMONTES
0/12
BERET
Tipo de nieve:
Polvo
BACIVER
Tipo de nieve:
Polvo`
  const part = parseBaqueira(text, baqueira)
  assert.equal(part.asOf, '2026-12-24T16:05:00.000Z')
  assert.deepEqual([part.skiableKmOpen, part.skiableKmTotal], [109, 175])
  assert.deepEqual([part.trailsOpen, part.trailsTotal], [83, 133])
  assert.deepEqual([part.liftsOpen, part.liftsTotal], [0, 36])
  assert.deepEqual([part.snowMin, part.snowMax, part.quality], [60, 100, 'Pols'])
  assert.equal(parseBaqueira(text.replace('Polvo', 'Dura'), baqueira).quality, null)
  assert.equal(parseBaqueira(text.replace('83/133', '—'), baqueira).trailsOpen, null)
})

test('Baqueira rejects an error page and ignores sector rows in a synthetic example', () => {
  assert.throws(() => parseBaqueira('403 Forbidden', baqueira))
  const report = parseBaqueira('Actualización 22/12/2026 08:00 Pistas abiertas 3 / 5 Por sectores Remontes 2 / 3', baqueira)
  assert.equal(report.trailsOpen, 3)
  assert.equal(report.liftsOpen, null)
})

test('Season closure persists without recycling the daily depth and expires before next winter', () => {
  const part = parseReport(`<p class="elementor-heading-title">Actualitzat el 09/12/2026</p>
    <div class="jet-headline"><span class="jet-headline__first">Alpí:</span>
      <span class="jet-headline__second">tancat temporada 2026-2027</span></div>
    <div class="jet-headline"><span class="jet-headline__first">Gruix de neu:</span>
      <span class="jet-headline__second">0 cm</span></div>`, tavascan)
  const current = currentReport(part, Date.parse('2027-01-21T11:00Z'))
  assert.equal(current.status, 'closed')
  assert.equal(current.trailsOpen, 0)
  assert.equal(current.snowMin, null)
  assert.equal(currentReport(part, Date.parse('2027-09-01T11:00Z')), null)
  assert.equal(currentReport({ ...part, closedSeason: null }, Date.parse('2027-01-21T11:00Z')), null)
})

test('Neu de Lleida reads the alpine report date across New Year and ignores technical inventories', () => {
  const html = `<dl class="estat-neu__dades"><dt>Estat</dt><dd>Oberta</dd>
    <dt>Gruix mín.</dt><dd>30 cm</dd><dt>Gruix màx.</dt><dd>60 cm</dd>
    <dt>Qualitat</dt><dd>–</dd></dl><p class="nota">Actualitzat: 31 de des., 09:10</p>
    <dl class="xifres"><dt>Km esquiables</dt><dd>63/175 km</dd>
      <dt>Pistes</dt><dd>38/125</dd></dl>
    <dl class="dades"><dt>Telecadires</dt><dd>18</dd></dl>`
  const now = Date.parse('2027-01-01T08:30Z')
  const part = parseLleida(html, 'https://esqui.aralleida.cat/estacions/baqueira-beret-esqui-alpi/', now)
  assert.equal(part.asOf, '2026-12-31T08:10:00.000Z')
  assert.equal(part.sourceName, 'Neu de Lleida')
  assert.equal(part.status, 'partial')
  assert.deepEqual([part.snowMin, part.snowMax, part.quality], [30, 60, null])
  assert.deepEqual([part.trailsOpen, part.trailsTotal, part.skiableKmOpen], [38, 125, 63])
  assert.equal(part.liftsOpen, null)
  assert.equal(currentReport(part, now + 24 * 3600000), null)
  assert.throws(() => parseLleida(html.replace('Actualitzat:', ''), baqueira, now))
})
