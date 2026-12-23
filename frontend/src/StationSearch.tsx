import { useEffect, useRef, useState } from 'react'
import { Search, ArrowUpRight, Plus } from 'lucide-react'
import { origin, type Resort } from './resorts'
import { zones } from './zones'

type Entry = Pick<Resort, 'slug' | 'name' | 'region' | 'zone'>
function normalize(text: string) {
    return text.normalize('NFD').toLowerCase().replace(/[\p{Diacritic}\p{P}\s]/gu, '')
}

export default function StationSearch({ onPick, exclude = [] }: {
    onPick?: (slug: string) => void; exclude?: string[]
}) {
    const [entries, setEntries] = useState<Entry[]>()
    const [error, setError] = useState(false)
    const [query, setQuery] = useState('')
    const [focused, setFocused] = useState(false)
    const input = useRef<HTMLInputElement>(null)
    useEffect(() => {
        if (!focused || entries) return
        const controller = new AbortController()
        setError(false)
        fetch(origin + '/api/stations', { signal: controller.signal }).then(async response => {
            if (!response.ok) throw new Error()
            setEntries((await response.json()).stations)
        }).catch(() => { if (!controller.signal.aborted) setError(true) })
        return () => controller.abort()
    }, [focused, entries])

    const needle = normalize(query)
    const matches = entries?.flatMap(entry => {
        if (exclude.includes(entry.slug)) return []
        const zone = zones.find(z => z.id === entry.zone)!
        const name = normalize(entry.name)
        const rank = name.startsWith(needle) ? 0 : name.includes(needle) || normalize(entry.slug).includes(needle) ? 1 : 2
        if (rank === 2 && ![entry.region, zone.label, zone.range].some(s => normalize(s).includes(needle))) return []
        return [{ ...entry, rank, label: zone.label }]
    }).sort((a,b) => a.rank - b.rank || a.name.localeCompare(b.name, 'ca'))
    const open = focused && (!!needle || !!onPick)
    return <div className="station-search" role="search" onFocus={() => setFocused(true)}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}
        onKeyDown={e => {
            if (e.key === 'Escape') { setQuery(''); input.current?.focus(); setFocused(false) }
            if (!open || !matches?.length) return
            const links = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.matches a, .matches button'))
            const index = links.findIndex(link => link === e.target)
            if (e.key === 'Enter' && e.target === input.current) links[0]?.click()
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const next = index + (e.key === 'ArrowDown' ? 1 : -1)
                if (next < 0) input.current?.focus()
                else links[next]?.focus()
            }
        }}>
        <label className="search"><Search size={18} aria-hidden="true"/>
            <input ref={input} type="search" autoComplete="off" placeholder={onPick ? 'Afegeix una estació' : 'Cerca estacions'}
                aria-label={onPick ? 'Afegeix una estació al comparador' : 'Cerca a totes les estacions'}
                value={query} onClick={() => setFocused(true)} onChange={e => { setFocused(true); setQuery(e.target.value) }} />
        </label>
        {open && <div className="matches">
            <p role="status">{error ? 'No s’ha pogut carregar la cerca' : !matches ? 'Cercant…' : !matches.length ? 'Cap estació trobada' :
                matches.length === 1 ? '1 estació' : matches.length + ' estacions'}</p>
            {matches?.map(entry => {
                const label = <span><strong>{entry.name}</strong><small>{entry.region} · {entry.label}</small></span>
                return onPick ? <button key={entry.slug} type="button" onClick={() => {
                    setQuery('')
                    setFocused(false)
                    onPick(entry.slug)
                }}>{label}<Plus size={18}/></button>
                    : <a key={entry.slug} href={'/estacions/' + entry.slug}>{label}<ArrowUpRight size={17}/></a>
            })}
        </div>}
    </div>
}
