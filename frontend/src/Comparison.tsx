import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, Columns3, X } from 'lucide-react'
import StationSearch from './StationSearch'
import { estimatedDepth, fetchResorts, formatDay, formatTime, measure, ratio, snowDepth, type Resort } from './resorts'
import { zones } from './zones'

const key = 'cota-neu:comparador'
const limit = 3

function initialSelection() {
    let list = new URLSearchParams(location.search).get('estacions')
    try { list ??= localStorage.getItem(key) } catch { /* The URL works without storage. */ }
    return [...new Set((list ?? '').split(',').filter(s => /^[a-z0-9-]{1,80}$/.test(s)))].slice(0, limit)
}

export function useComparison(active: boolean) {
    const [selected, setSelected] = useState(initialSelection)
    const href = '/comparador?estacions=' + selected.join(',')
    useEffect(() => {
        try { localStorage.setItem(key, selected.join(',')) } catch { /* Optional */ }
        if (active) history.replaceState(null, '', href)
    }, [active, selected, href])
    function toggle(slug: string) {
        setSelected(items => items.includes(slug) ? items.filter(s => s !== slug)
            : items.length < limit ? [...items, slug] : items)
    }
    return { selected, toggle, clear: () => setSelected([]), href }
}

export const ComparisonContext = createContext<ReturnType<typeof useComparison> | null>(null)

export function CompareButton({ resort, detail = false }: { resort: Resort; detail?: boolean }) {
    const { selected, toggle } = useContext(ComparisonContext)!
    const added = selected.includes(resort.slug)
    const full = !added && selected.length >= limit
    const label = full ? 'Comparador ple · Màxim tres estacions' : added ? 'Treu del comparador' : 'Compara'
    return <button type="button" className="compare-button" disabled={full} aria-pressed={added}
        title={label} aria-label={label + ' · ' + resort.name} onClick={() => toggle(resort.slug)}>
        {added ? <Check size={18}/> : <Columns3 size={18}/>}
        {detail && (added ? 'Afegida' : 'Compara')}
    </button>
}

export function ComparisonBar() {
    const { selected, href, clear } = useContext(ComparisonContext)!
    if (!selected.length) return null
    return <div className="compare-bar">
        <a href={href}><Columns3 size={17}/> Compara · {selected.length} de {limit} <ArrowRight size={17}/></a>
        <button type="button" onClick={clear} aria-label="Buida el comparador"><X size={17}/></button>
    </div>
}

type Result = Resort | 'error' | 'missing'
type Metric = [string, (r: Resort) => ReactNode]

function depth(r: Resort) {
    const estimate = estimatedDepth(r)
    return estimate === null ? snowDepth(r.report) : <>{measure(estimate, 'cm')}<small>Estimat</small></>
}

function opening(r: Resort) {
    if (r.liveCounter) return 'Fora d’horari'
    if (r.report?.status === 'closed') return 'Tancada'
    if (r.report?.status === 'partial') return 'Parcial'
    if (r.report?.status === 'open') return 'Oberta'
    return r.report?.trailsOpen === 0 || r.report?.skiableKmOpen === 0 ? 'Sense pistes' : '—'
}

const snow: Metric[] = [
    ['Estat', opening],
    ['Gruix de neu', depth],
    ['Qualitat', r => r.report?.quality],
    ['Pistes obertes', r => ratio(r.report?.trailsOpen, r.report?.trailsTotal)],
    ['Pistes obertes (%)', r => measure(r.report?.trailPercent, '%')],
    ['Km esquiables', r => measure(r.report?.skiableKmOpen, 'km')],
    ['Remuntadors', r => ratio(r.report?.liftsOpen, r.report?.liftsTotal)],
    ['Domini del part', r => r.report?.scope],
    ['Font del part', r => r.report && <><a href={r.report.source} target="_blank" rel="noopener noreferrer">{r.report.sourceName}</a>
        <small>{r.report.retrieved && 'Consultat el '}{formatTime(r.report.asOf)}</small></>],
]

const weather: Metric[] = [
    ['Temperatura', r => measure(r.report?.observation?.temperature ?? r.weather?.temperature, '°C')],
    ['Vent', r => measure(r.report?.observation?.wind ?? r.weather?.wind, 'km/h')],
    ['Previsió actualitzada', r => r.weather && <>{formatTime(r.weather.asOf)}{r.weatherStale && <small>Previsió antiga</small>}</>],
]

export default function Comparison() {
    const { selected, toggle, clear } = useContext(ComparisonContext)!
    const [results, setResults] = useState<Record<string, Result>>({})
    const pending = useRef(new Map<string, AbortController>())
    useEffect(() => {
        const requests = pending.current
        return () => {
            for (const controller of requests.values()) controller.abort()
            requests.clear()
        }
    }, [])

    useEffect(() => {
        for (const [slug, controller] of pending.current) {
            if (selected.includes(slug)) continue
            controller.abort()
            pending.current.delete(slug)
        }
        if (Object.keys(results).some(slug => !selected.includes(slug))) {
            setResults(old => Object.fromEntries(Object.entries(old).filter(([slug]) => selected.includes(slug))))
        }
        for (const slug of selected) {
            if (results[slug] || pending.current.has(slug)) continue
            const controller = new AbortController()
            pending.current.set(slug, controller)
            function save(value: Result) {
                if (controller.signal.aborted) return
                pending.current.delete(slug)
                setResults(old => ({ ...old, [slug]: value }))
            }
            fetchResorts(slug, 'comparador', controller.signal).then(list => save(list?.[0] ?? 'missing')).catch(() => save('error'))
        }
    }, [selected, results])

    const columns = selected.map(slug => results[slug])
    const dates = [...new Set(columns.flatMap(r => typeof r === 'object' ? r.weather?.days.map(d => d.date) ?? [] : []))].sort().slice(0, 5)
    const forecast: Metric[] = dates.map(date => [formatDay(date), r => measure(r.weather?.days.find(day => day.date === date)?.snowfall, 'cm')])
    function group(title: string, rows: Metric[]) {
        const metrics = rows.map(([name, read]) => ({
            name, values: columns.map(r => typeof r === 'object' ? read(r) : null),
        })).filter(row => row.values.some(v => v != null && v !== '—'))
        if (!metrics.length) return null
        return <tbody>
            <tr><th colSpan={selected.length + 1} className="compare-section">{title}</th></tr>
            {metrics.map(({name, values}) => <tr key={name}>
                <th scope="row">{name}</th>
                {values.map((v, i) => <td key={selected[i]}>{v ?? '—'}</td>)}
            </tr>)}
        </tbody>
    }

    return <section className="container compare-page">
        <div className="compare-title"><h1>Comparador</h1>
            {!!selected.length && <button type="button" onClick={clear}>Buida la selecció</button>}
        </div>
        <p role="status">{selected.length === 0 ? 'Tria fins a tres estacions dels Pirineus o dels Alps.'
            : selected.length === 1 ? 'Afegeix una altra estació per comparar-les.'
            : selected.length === limit ? '3 de 3 estacions · Treu-ne una per canviar-la.' : '2 de 3 estacions'}</p>
        {selected.length < limit && <StationSearch onPick={toggle} exclude={selected}/>}
        {columns.includes('error') && <button className="external" onClick={() =>
            setResults(old => Object.fromEntries(Object.entries(old).filter(([, value]) => value !== 'error')))
        }>Torna-ho a provar</button>}
        {!!selected.length && <>
            <table className="comparison" aria-label="Comparació d’estacions" style={{ '--columns': selected.length } as React.CSSProperties}>
                <thead><tr><th className="sr-only" scope="col">Indicador</th>{selected.map((slug, i) => {
                    const value = columns[i]
                    const r = typeof value === 'object' ? value : null
                    return <th scope="col" key={slug}>
                        <button type="button" aria-label={'Treu ' + (r?.name ?? slug)} onClick={() => toggle(slug)}><X size={16}/></button>
                        {r ? <><a href={'/estacions/' + slug}>{r.name}</a><small>{zones.find(z => z.id === r.zone)?.label}</small></>
                            : <>{slug}<small>{value === 'missing' ? 'No trobada' : value === 'error' ? 'Error de càrrega' : 'Carregant…'}</small></>}
                    </th>
                })}</tr></thead>
                {group('Neu i pistes', snow)}
                {group('Temps', weather)}
                {group('Nevada prevista · Open-Meteo', forecast)}
            </table>
            <p>El guió indica una dada no disponible. Els gruixos estimats provenen d’Open-Meteo.</p>
        </>}
    </section>
}
