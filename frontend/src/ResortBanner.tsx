const licenses = {
  publicDomain: { label: 'Domini públic', url: null },
  by25: { label: 'CC BY 2.5', url: 'https://creativecommons.org/licenses/by/2.5/' },
  bySa30: { label: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' },
} as const

interface Photo {
  file: string
  author: string
  license: keyof typeof licenses
  alt: string
}

const photos: Record<string, Photo> = {
  'baqueira-beret': {
    file: "VISTA_BAQUEIRA_1500.jpg",
    author: "Eldelcarro",
    license: 'publicDomain',
    alt: "Vista de Baqueira a la cota 1.500",
  },
  'la-molina': {
    file: "Molina_La2.JPG",
    author: "Antonio De Lorenzo",
    license: 'by25',
    alt: "Pistes de l’estació de La Molina",
  },
  'masella': {
    file: "Coma_Oriola.JPG",
    author: "Ensopegador",
    license: 'bySa30',
    alt: "Sector de Coma Oriola a Masella",
  },
  'boi-taull': {
    file: "Ski_resort_Boí-Taüll.jpg",
    author: "Antoni mo",
    license: 'publicDomain',
    alt: "Domini esquiable de Boí Taüll",
  },
  'espot': {
    file: "Espot_Esquí_des_del_coll_de_Fogueruix.jpg",
    author: "Pere prlpz",
    license: 'bySa30',
    alt: "Pistes d’Espot Esquí vistes des del coll de Fogueruix",
  },
  'port-aine': {
    file: "Port_ainé.JPG",
    author: "Pallares1",
    license: 'bySa30',
    alt: "Port Ainé vist des de la Vall de Cardós",
  },
  'vallter': {
    file: "Vallter2000.jpg",
    author: "Monster1000",
    license: 'bySa30',
    alt: "Estació de Vallter amb el Bastiments al fons",
  },
  'vall-de-nuria': {
    file: "El_cremallera_i_la_Vall_de_Núria.JPG",
    author: "Victor molas",
    license: 'bySa30',
    alt: "El cremallera i la Vall de Núria a l’hivern",
  },
  'port-del-comte': {
    file: "Port_del_Comte-Estivella.JPG",
    author: "Ensopegador",
    license: 'bySa30',
    alt: "Pistes del Port del Comte vistes des d’Estivella",
  },
  'tavascan': {
    file: "Refugi_de_Pleta_del_Prat1.jpg",
    author: "Joan Simon",
    license: 'bySa30',
    alt: "Refugi de la Pleta del Prat, a l’estació de Tavascan",
  },
}

export default function ResortBanner({ slug }: { slug: string }) {
  const photo = photos[slug]
  if (!photo) return null

  return <figure className="resort-banner">
    <img src={`/resort-photos/${slug}.jpg`} alt={photo.alt} decoding="async" />
  </figure>
}

export function PhotoCredit({ slug }: { slug: string }) {
  const photo = photos[slug]
  if (!photo) return null

  const license = licenses[photo.license]
  const source = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(photo.file)}`

  return <p className="photo-credit">
    Crèdit de la fotografia: <a href={source}>{photo.author}</a>
    {' · '}{license.url ? <a href={license.url}>{license.label}</a> : license.label}
    {' · Enquadrament retallat'}
  </p>
}
