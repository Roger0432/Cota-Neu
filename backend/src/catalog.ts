export interface Resort {
  slug: string
  name: string
  region: string
  latitude: number
  longitude: number
  website: string
  fgcId?: number
}

// The six FGC points use the operator's technical inventory. The other
// points approximate the base area and are used for model forecasts only.
export const resorts: Resort[] = [
  { slug: 'baqueira-beret', name: 'Baqueira Beret', region: 'Val d’Aran', latitude: 42.697, longitude: 0.946, website: 'https://www.baqueira.es/es/estado-de-la-estacion' },
  { slug: 'la-molina', name: 'La Molina', region: 'Cerdanya', latitude: 42.336696, longitude: 1.942802, website: 'https://pirineu365.cat/lamolina/en-directe/infoneu/', fgcId: 15 },
  { slug: 'masella', name: 'Masella', region: 'Cerdanya', latitude: 42.349, longitude: 1.894, website: 'https://www.masella.com/ca/infoneu' },
  { slug: 'boi-taull', name: 'Boí Taüll', region: 'Alta Ribagorça', latitude: 42.4771, longitude: 0.869774, website: 'https://pirineu365.cat/boitaull/en-directe/infoneu/', fgcId: 20 },
  { slug: 'espot', name: 'Espot', region: 'Pallars Sobirà', latitude: 42.564126, longitude: 1.093954, website: 'https://pirineu365.cat/espotesqui/en-directe/infoneu/', fgcId: 18 },
  { slug: 'port-aine', name: 'Port Ainé', region: 'Pallars Sobirà', latitude: 42.428325, longitude: 1.211841, website: 'https://pirineu365.cat/portaine/en-directe/infoneu/', fgcId: 19 },
  { slug: 'vallter', name: 'Vallter', region: 'Ripollès', latitude: 42.427676, longitude: 2.265226, website: 'https://pirineu365.cat/vallter/en-directe/infoneu/', fgcId: 17 },
  { slug: 'vall-de-nuria', name: 'Vall de Núria', region: 'Ripollès', latitude: 42.397721, longitude: 2.158710, website: 'https://pirineu365.cat/valldenuria/en-directe/infoneu/', fgcId: 16 },
  { slug: 'port-del-comte', name: 'Port del Comte', region: 'Solsonès', latitude: 42.173, longitude: 1.534, website: 'https://portdelcomte.net/pistes/' },
  { slug: 'tavascan', name: 'Tavascan', region: 'Pallars Sobirà', latitude: 42.657, longitude: 1.219, website: 'https://www.tavascan365.com/estacio-de-muntanya-de-tavascan/butlleti-informatiu/' },
]
