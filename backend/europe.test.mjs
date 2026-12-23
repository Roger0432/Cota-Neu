import assert from 'node:assert/strict'
import test from 'node:test'
import { resorts } from './src/catalog.ts'
import { parseBulletin } from './src/bulletins.ts'
import { esquiades, nationalReports, renderedReport, skiResort } from './src/portals.ts'
import { currentReport } from './src/reports.ts'
import { getTrailMap, mapSectors } from './src/trail-maps.ts'
import { resortCameras } from './src/cameras.ts'
import { preferDayReport, parseCircuits } from './src/europe.ts'
import { zones } from '../frontend/src/zones.ts'

const station = slug => resorts.find(r => r.slug === slug)
const read = (slug, text) => parseBulletin(station(slug), station(slug).website, text)

test('Each selector has a zone, all station links are unique and forecast coordinates are in Europe', () => {
  assert.deepEqual(new Set(resorts.map(r => r.zone)), new Set(zones.map(z => z.id)))
  assert.equal(new Set(resorts.map(r => r.slug)).size, resorts.length)
  assert.equal(resorts.length, 82)
  for (const r of resorts) {
    assert.match(r.slug, /^[a-z0-9-]+$/)
    assert.equal(new URL(r.website).protocol, 'https:')
    assert.ok(r.latitude > 41 && r.latitude < 49 && r.longitude > -2 && r.longitude < 16)
  }
})

test('Andorran bulletin reads the whole domain before sectors and converts local time', () => {
  const r = read('grandvalira', 'Darrera actualització: dt., 22/12/2026 - 12:58 Pistes 62 / 140 Pistes Verda 21/23 Instal·lacions 52 / 73 Quilòmetres esquiables 82/214 Gruixos de neu (cm) 10-70')
  assert.equal(r.asOf, '2026-12-22T11:58:00.000Z')
  assert.deepEqual([r.trailsOpen, r.liftsTotal, r.skiableKmOpen, r.snowMin, r.snowMax], [62,73,82,10,70])
})

test('French bulletin separates fresh snowfall and projected openings', () => {
  const r = read('cauterets', "Dernière mise à jour le 22 décembre 2026 à 17:55 Comparer les infos neige 45 cm Pont d'Espagne 115 cm Cauterets Lys 35 cm Dernière chute de neige Remontées mécaniques 10/14 Ouvert Piste de ski alpin 16/23 Ouvert 7 En prévision")
  assert.deepEqual([r.snowMin,r.snowMax,r.trailsOpen,r.liftsOpen], [45,115,16,10])
  const closed = read('saint-lary','Dernière mise à jour 22/12/2026 17:29 Pistes ouvertes 0/59 Remontées ouvertes 1/24 Pistes prévision 21/59')
  assert.equal(closed.trailsOpen, 0)
  assert.equal(closed.status, null)
})

test('Aramón separates resorts and rejects incomplete or future data', () => {
  const day = 'Emitido a las 09:00 h del 22 de diciembre de 2026 Panticosa 23 Km, Formigal 100 Km '
  const sectors = ['Sabocos','Petrosos','Sextas-Tres Hombres','Izas - Sarrios','Anayet','Portalet']
  const rows = sectors.map(s => s + ' Pistas 2 / 4 Azul Remontes 1 / 2').join(' ')
  assert.equal(read('formigal', day + rows).trailsOpen,8)
  const p = read('panticosa', day + rows)
  assert.deepEqual([p.trailsOpen,p.skiableKmOpen], [4,23])
  assert.throws(() => read('formigal',day + rows.split('Portalet')[0]))
  assert.throws(() => read('panticosa','Previsión de apertura para mañana ' + day + rows))
})

test('Shared Aragon fallback is labelled and uses the update of its own section', () => {
  const r = esquiades('Pirineo Aragonés Kms Pistas Última nevada Espesores Astún y Candanchú Pirineo Aragonés Abierta Kms 24 / 100 (24%) Pistas 31 / 116 (27%) Última nevada 21/12/2026 Espesores 50-140 cm Última actualización del 22 de Diciembre de 2026 a las 12:26',station('astun'))
  assert.match(r.scope,/Astún–Candanchú/)
  assert.equal(r.asOf,'2026-12-22T11:26:00.000Z')
  assert.equal(r.trailsOpen,31)
})

test('Swiss reports use decimal kilometres and preserve a measured zero', () => {
  const r = read('zermatt','Last update: 22.12.2026, 06:58 Depth of snow in resort at 1620 metres 0 cm Depth of snow on upper runs 43 cm Lifts open 19/21 Pistes open (open today/total) 71.8/103.3 km')
  assert.deepEqual([r.trailsOpen,r.skiableKmOpen,r.status,r.snowMin,r.snowMax],[null,71.8,'partial',0,43])
})

test('A national bulletin joins split data by exact ID and rejects an expired record', () => {
  const rows = [{id:'600',path:{uuid:'600'},flag:1,base:40,summit:80,ro:15,rt:40,upd:'2026-12-22T09:00:00Z'},
    {uuid:'600',updatedAt:'2026-12-22T09:00:00Z',snow:{},km:{open:25,total:90}},
    {id:'601',path:{uuid:'602'},ro:45,upd:'2026-12-22T09:00:00Z'}]
  const line = 'ab:' + JSON.stringify(rows)
  const html = [line.slice(0,30),line.slice(30)].map(chunk => '<script>self.__next_f.push(' + JSON.stringify([1,chunk]) + ')</script>').join('')
  const reports = nationalReports(html,'https://example.org')
  assert.equal(reports.size,1)
  assert.equal(reports.get(600).skiableKmOpen,25)
  assert.equal(currentReport(reports.get(600),Date.parse('2026-12-24T11:00:00Z')),null)
})

test('Digisnow counts lifts first. Date-only Skiresort data expires at local midnight', () => {
  const ax = renderedReport(station('ax-3-domaines'),'32 % 10 / 21 12 / 38 Mise à jour du 22/12/2026 17:14 HAUTEUR DE NEIGE 125 CM 40 CM')
  assert.deepEqual([ax.liftsOpen,ax.trailsOpen,ax.snowMax],[10,12,125])
  const r = skiResort('Updated on: 22 Dec 2026 Snow depths 75 cm Mountain (2265 m) 35 cm Base (1501 m) 41 of 143 km of slopes 14 of 21 lifts','https://example.org')
  assert.equal(r.skiableKmOpen,41)
  assert.equal(currentReport(r,Date.parse('2026-12-22T23:05:00Z')),null)
})

test('Undated live pages expire in an hour and Nordic circuits are independent of opening', () => {
  const r = read('solden','20-141 cm Snow report 28 of 31 Lifts 136.7 of 147.2km Slopes')
  assert.equal(r.retrieved,true)
  assert.equal(currentReport(r, Date.parse(r.asOf)+3600001),null)
  assert.deepEqual(parseCircuits('<li>Zerrillar: 4,5 kiómetros.</li><li>Koixta: 16 kilómetros.</li>'),[{name:'Zerrillar',km:4.5},{name:'Koixta',km:16}])
})

test('Every resort has a map and the expansion links to camera galleries', () => {
  for (const r of resorts) {
    const map = getTrailMap(r.slug)
    assert.equal(new URL(map.url).protocol,'https:')
    assert.ok(['jpg','pdf','png','webp'].includes(map.extension))
    if (r.zone !== 'catalunya') {
      const [gallery] = resortCameras(r.slug,r.name)
      assert.equal(new URL(gallery.url).protocol,'https:')
    }
  }
  assert.equal(mapSectors('larra-belagua').length,4)
  assert.equal(getTrailMap('constructor'),undefined)
})

test('Courchevel switches from live counters to a daily bulletin outside skiing hours', () => {
  const r = station('courchevel')
  assert.equal(preferDayReport(r,Date.parse('2026-12-22T11:00:00Z')),false)
  assert.equal(preferDayReport(r,Date.parse('2026-12-22T16:00:00Z')),true)
  assert.equal(preferDayReport(r,Date.parse('2026-12-22T05:00:00Z')),true)
})

test('Astún uses its own sector when the daytime bulletin adds weather before depths', () => {
  const r = read('astun','Astún-Candanchú miércoles, 23 diciembre 10:09 ASTÚN Abierta CANDANCHÚ Abierta ASTÚN Temperatura -3,0ºC Espesor min/max (en cm) 60 / 110 Km. esquiables 20 CANDANCHÚ Temperatura -2ºC Espesor min/max (en cm) 50 / 140 Km. esquiables 23,5 Instalaciones y más Astún Pistas 25 Ver más información Remontes 6')
  assert.deepEqual([r.trailsOpen,r.skiableKmOpen,r.snowMax],[25,20,110])
})
