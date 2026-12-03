import { Mountain } from 'lucide-react'

const initials: Record<string, string> = {
  'baqueira-beret': 'BB',
  'la-molina': 'LM',
  masella: 'MA',
  'boi-taull': 'BT',
  espot: 'ES',
  'port-aine': 'PA',
  vallter: 'VT',
  'vall-de-nuria': 'VN',
  'port-del-comte': 'PC',
  tavascan: 'TV',
}

export default function ResortBadge({ slug }: { slug: string }) {
  return <span className="resort-badge" data-resort={slug} aria-hidden="true">
    <Mountain />
    {initials[slug]}
  </span>
}
