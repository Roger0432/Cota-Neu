// The preview catalogue lives only in the browser. No report jobs, coordinates
// or detail routes are registered for these cards.
export type RangeName = 'Pirineus' | 'Alps'
export interface Zone {
  id: string
  range: RangeName
  label: string
  names: string[]
}

export const zones: Zone[] = [
  { id: 'catalunya', range: 'Pirineus', label: 'Catalunya', names: [] },
  { id: 'andorra', range: 'Pirineus', label: 'Andorra', names: [
    'Grandvalira', 'Ordino Arcalís', 'Pal Arinsal',
  ] },
  { id: 'arago', range: 'Pirineus', label: 'Aragó', names: [
    'Astún', 'Candanchú', 'Cerler', 'Formigal', 'Panticosa',
  ] },
  { id: 'navarra', range: 'Pirineus', label: 'Navarra', names: [
    'Larra-Belagua', 'Abodi',
  ] },
  { id: 'pirineu-frances', range: 'Pirineus', label: 'Pirineu francès', names: [
    'Ax 3 Domaines', 'Cambre d’Aze', 'Cauterets', 'Font-romeu Pyrénées 2000',
    'Gourette', 'Grand Tourmalet', 'Guzet', 'La Pierre Saint-Martin', 'Les Angles',
    'Luchon-Superbagnères', 'Luz-Ardiden', 'Peyragudes', 'Porté-Puymorens', 'Piau-Engaly', 'Saint-Lary',
  ] },
  { id: 'alps-francesos', range: 'Alps', label: 'França', names: [
    'Alpe d’Huez', 'Avoriaz', 'Chamonix', 'Courchevel', 'La Plagne', 'Les Arcs', 'Les Deux Alpes',
    'Méribel', 'Morzine', 'Serre Chevalier', 'Tignes', 'Val d’Isère', 'Val Thorens',
  ] },
  { id: 'suissa', range: 'Alps', label: 'Suïssa', names: [
    'Andermatt', 'Crans-Montana', 'Davos Klosters', 'Grindelwald', 'Laax', 'Saas-Fee', 'St. Moritz', 'Verbier', 'Zermatt',
  ] },
  { id: 'italia', range: 'Alps', label: 'Itàlia', names: [
    'Alta Badia', 'Bormio', 'Breuil-Cervinia', 'Cortina d’Ampezzo', 'Courmayeur',
    'Livigno', 'Madonna di Campiglio', 'Sestriere', 'Val Gardena',
  ] },
  { id: 'austria', range: 'Alps', label: 'Àustria', names: [
    'Ischgl', 'Kitzbühel', 'Lech Zürs', 'Mayrhofen', 'Saalbach-Hinterglemm', 'Sölden', 'St. Anton am Arlberg', 'Zell am See',
  ] },
  { id: 'alemanya', range: 'Alps', label: 'Alemanya', names: [
    'Fellhorn', 'Garmisch-Classic', 'Nebelhorn', 'Zugspitze',
  ] },
  { id: 'eslovenia', range: 'Alps', label: 'Eslovènia', names: [
    'Kranjska Gora', 'Krvavec', 'Vogel',
  ] },
  { id: 'liechtenstein', range: 'Alps', label: 'Liechtenstein', names: ['Malbun'] },
]

export function initialZone(): Zone {
  let id = new URLSearchParams(location.search).get('zona')
  try { id ??= localStorage.getItem('cota-neu:zona') } catch { /* Optional preference */ }
  return zones.find(zone => zone.id === id) ?? zones[0]
}

export function selectZone(zone: Zone) {
  const url = new URL(location.href)
  url.searchParams.set('zona', zone.id)
  history.replaceState(null, '', url)
  try { localStorage.setItem('cota-neu:zona', zone.id) } catch { /* URL still records the selection */ }
}
