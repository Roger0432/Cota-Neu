const logos: Record<string, { file: string; light?: boolean }> = {
  'baqueira-beret': { file: 'baqueira-beret.svg' },
  'la-molina': { file: 'la-molina.png', light: true },
  masella: { file: 'masella.svg' },
  'boi-taull': { file: 'boi-taull.png', light: true },
  espot: { file: 'espot.png', light: true },
  'port-aine': { file: 'port-aine.png', light: true },
  vallter: { file: 'vallter.png', light: true },
  'vall-de-nuria': { file: 'vall-de-nuria.png', light: true },
  'port-del-comte': { file: 'port-del-comte.png', light: true },
  tavascan: { file: 'tavascan.png', light: true },
}

export default function ResortBadge({ slug }: { slug: string }) {
  const logo = logos[slug]
  if (!logo) return null

  return <span className="resort-badge" data-light={logo.light}>
    <img src={`/logos/${logo.file}`} alt="" />
  </span>
}
