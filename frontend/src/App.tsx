import ZonePicker from './ZonePicker'
import Comparison from './Comparison'
import StationSearch from './StationSearch'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
    ArrowLeft, CableCar, Camera, SlidersHorizontal, Columns3, Layers, Route, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow,
    Download, ExternalLink, MapPin, MoreHorizontal, MountainSnow, Navigation, List, Map as MapIcon, ArrowUpDown, Share2, Snowflake, Sun, Thermometer, Wind,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { initialZone, selectZone, zones, type Zone } from './zones'
import { estimatedDepth, fetchMapZone, fetchResorts, formatDay, formatTime, measure, ratio, snowDepth, trailMapUrl } from './resorts'
import type { Resort, Station, Webcam } from './resorts'
import './styles.css'

const MapPage = lazy(() => import('./MapPage'))

type SortOrder = 'name' | 'snow' | 'trails' | 'temperature'
type Filter = 'all' | 'skiing' | 'closed'

type LoadState =
    | { status: 'partial'; stations: Station[]; resorts: Resort[]; interrupted: boolean }
    | { status: 'map'; stations: Station[] }
    | { status: 'loading' | 'error' | 'not-found' } | { status: 'ready'; resorts: Resort[] }

const sortOptions: Record<SortOrder, string> = {
    name: 'Nom',
    snow: 'Gruix de neu',
    trails: '% d’obertura',
    temperature: 'Temperatura',
}

function statusLabel(status: NonNullable<Resort['report']>['status'] | undefined) {
    switch (status) {
        case 'open': return 'Oberta'
        case 'partial': return 'Oberta parcialment'
        case 'closed': return 'Tancada'
        default: return 'Estat no disponible'
    }
}

function WeatherIcon({ code }: { code: number | null | undefined }) {
    if (code == null) return <Cloud aria-hidden="true" />
    if (code === 0 || code === 1) return <Sun aria-hidden="true" />
    if (code === 45 || code === 48) return <CloudFog aria-hidden="true" />
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return <CloudSnow aria-hidden="true" />
    if (code >= 95) return <CloudLightning aria-hidden="true" />
    if (code >= 61) return <CloudRain aria-hidden="true" />
    if (code >= 51) return <CloudDrizzle aria-hidden="true" />
    return <Cloud aria-hidden="true" />
}

function Brand() {
    return <a className="brand" href="/" aria-label="Cota Neu, inici">
        <span className="brand-icon"><MountainSnow size={23} strokeWidth={2.2} aria-hidden="true" /></span>
        <span>Cota Neu</span>
    </a>
}

function Status({ report }: { report: Resort['report'] }) {
    const zero = report?.trailsOpen === 0 || report?.skiableKmOpen === 0
    return <span className={`status status--${report?.status ?? 'unknown'}`}>
        <span aria-hidden="true" />{zero && !report?.status ? 'Sense pistes obertes' : statusLabel(report?.status)}
    </span>
}

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
    return <div className="metric">
        <dt><Icon size={16} aria-hidden="true" />{label}</dt>
        <dd>{value === '—' ? <abbr title="No disponible" aria-label="No disponible">—</abbr> : value}</dd>
    </div>
}

function AccessMetric({ resort }: { resort: Resort }) {
    const report = resort.report
    if (report?.trailsOpen != null) {
        return <Metric icon={MountainSnow} label={resort.zone === 'navarra' ? 'Circuits' : 'Pistes'} value={ratio(report.trailsOpen, report.trailsTotal)} />
    }
    if (report?.skiableKmOpen != null) return <Metric icon={Route} label="Km oberts" value={measure(report.skiableKmOpen, '')} />
    if (report?.liftsOpen != null) return <Metric icon={CableCar} label="Remuntadors" value={ratio(report.liftsOpen, report.liftsTotal)} />
    return <Metric icon={Wind} label="Vent" value={measure(resort.weather?.wind, 'km/h')} />
}

function ResortCard({ resort }: { resort: Resort }) {
    const estimate = estimatedDepth(resort)
    return <article className="resort-card">
        <div className="card-heading">
            <div>
                <h3><a href={`/estacions/${resort.slug}`}>{resort.name}</a></h3>
                <p><MapPin size={14} aria-hidden="true" />{resort.region}{resort.zone === 'navarra' && ' · Esquí nòrdic'}</p>
            </div>
        </div>
        <div className="card-status">
            {resort.liveCounter ? <span className="status">Recompte fora d’horari</span> : <Status report={resort.report} />}
            {resort.weather && <span className="card-weather"><WeatherIcon code={resort.weather.code} /></span>}
        </div>
        {resort.report?.scope && <p className="report-scope">{resort.report.scope}</p>}
        <dl className="metrics">
            <Metric icon={Snowflake} label={estimate == null ? 'Gruix' : 'Gruix estimat'} value={estimate == null ? snowDepth(resort.report) : measure(estimate, 'cm')} />
            <AccessMetric resort={resort} />
            <Metric icon={Thermometer} label="Temperatura" value={measure(resort.report?.observation?.temperature ?? resort.weather?.temperature, '°C')} />
        </dl>
        {resort.report?.closedSeason && <p className="card-note">Esquí alpí tancat · Temporada {resort.report.closedSeason}</p>}
        {resort.weatherStale && <p className="card-note">Previsió antiga</p>}
    </article>
}

function sortValue(resort: Resort, order: SortOrder) {
    switch (order) {
        case 'snow': return resort.report?.snowMax ?? resort.report?.snowMin ?? estimatedDepth(resort)
        case 'trails': {
            const report = resort.report
            if (report?.trailPercent != null) return report.trailPercent
            if (report?.skiableKmTotal && report.skiableKmOpen != null) return 100 * report.skiableKmOpen / report.skiableKmTotal
            return report?.status === 'closed' ? 0 : null
        }
        case 'temperature': return resort.report?.observation?.temperature ?? resort.weather?.temperature
    }
}

function Dashboard({ state, zone, onZone, onRetry }: {
    state: LoadState; zone: Zone; onZone: (zone: Zone) => void; onRetry: () => void
}) {
    const [order, setOrder] = useState<SortOrder>('name')
    const [filter, setFilter] = useState<Filter>('all')
    const resorts = state.status === 'ready' || state.status === 'partial' ? state.resorts : []
    const visible = resorts.filter(resort => {
        if (filter === 'closed') return resort.report?.status === 'closed' || (!resort.report?.status && (resort.report?.trailsOpen === 0 || resort.report?.skiableKmOpen === 0))
        if (filter === 'skiing') return resort.report?.status === 'open' || resort.report?.status === 'partial'
        return true
    }).sort((a, b) => {
        const first = sortValue(a, order)
        const second = sortValue(b, order)
        if (first != null && second != null && first !== second) return order === 'temperature' ? first - second : second - first
        if (first != null && second == null) return -1
        if (first == null && second != null) return 1
        return a.name.localeCompare(b.name, 'ca')
    })
    const count = visible.length
    const total = state.status === 'partial' ? state.stations.length : resorts.length
    const loading = state.status === 'partial' && !state.interrupted
    const cards: (Station | Resort)[] = visible
    if (state.status === 'partial' && filter === 'all') {
        const loaded = new Set(resorts.map(r => r.slug))
        cards.push(...state.stations.filter(s => !loaded.has(s.slug)))
        if (order === 'name') cards.sort((a,b) => a.name.localeCompare(b.name, 'ca'))
    }
    return <section id="estacions" className="container stations" aria-labelledby="station-heading">
        <div className="section-heading">
            <h1 id="station-heading">{zone.range} <span>· {zone.label}</span></h1>
            <p aria-live="polite">{loading ? resorts.length + ' de ' + total + ' carregades' : total > 0 && `${count} de ${total} ${total === 1 ? 'estació' : 'estacions'}`}</p>
        </div>
        <div className="controls" role="group" aria-label="Filtra i ordena les estacions">
            <ZonePicker zone={zone} onZone={onZone} />
            <label className={filter === 'all' ? '' : 'active'} title="Filtra per estat">
                <SlidersHorizontal size={19} aria-hidden="true"/>
                <select aria-label="Estat de les pistes" value={filter} onChange={e => setFilter(e.target.value as Filter)}>
                    <option value="all">Totes</option><option value="skiing">Amb pistes obertes</option><option value="closed">Sense pistes obertes</option>
                </select>
            </label>
            <label className={order === 'name' ? '' : 'active'} title={'Ordena per ' + sortOptions[order]}>
                <ArrowUpDown size={20} aria-hidden="true"/>
                <select aria-label="Ordena per" value={order} onChange={e => setOrder(e.target.value as SortOrder)}>
                    {Object.entries(sortOptions).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>
        </div>
        {state.status === 'partial' && state.interrupted && <p className="notice" role="alert">Falten dades d’algunes estacions. <button onClick={onRetry}>Torna-ho a provar</button></p>}
        {state.status === 'ready' && resorts.length > 0 && resorts.every(resort => !resort.weather) && <p className="notice">La previsió meteorològica no està disponible en aquest moment.</p>}
        {state.status === 'loading' ? <div className="message" role="status">Carregant les estacions…</div>
            : state.status === 'error' ? <div className="message" role="alert">
                <h2>No s’han pogut carregar les dades</h2><button type="button" onClick={onRetry}>Torna-ho a provar</button>
            </div>
            : cards.length > 0 ? <div className="resort-grid">
                {cards.map(resort => 'report' in resort ? <ResortCard resort={resort} key={resort.slug} />
                    : <article className="resort-card pending-card" key={resort.slug}>
                        <div className="card-heading"><div>
                            <h3><a href={'/estacions/' + resort.slug}>{resort.name}</a></h3>
                            <p><MapPin size={14} aria-hidden="true"/>{resort.region}</p>
                        </div></div>
                        <p className="card-note">{loading ? 'Carregant dades…' : 'Dades no disponibles'}</p>
                    </article>)}
            </div> : loading ? <p role="status">Carregant les estacions…</p> : <div className="message">
                <h3>No s’ha trobat cap estació</h3>
                <button type="button" onClick={() => { setFilter('all') }}>Mostra totes les estacions</button>
            </div>}
    </section>
}

function WebcamCard({ camera }: { camera: Webcam }) {
    const [imageFailed, setImageFailed] = useState(false)

    return <li>
        <a className="camera-card" href={camera.url} target="_blank" rel="noopener noreferrer">
            {camera.previewUrl && <div className="camera-preview">
                {camera.previewUrl && !imageFailed
                    ? <img src={camera.previewUrl} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
                    : <span className="camera-placeholder"><Camera size={24} aria-hidden="true" />Previsualització no disponible</span>}
            </div>}
            <span className="camera-name"><Camera size={18}/>{camera.name}<ExternalLink size={15} aria-hidden="true" /></span>
        </a>
    </li>
}

function Opening({ icon: Icon, label, open, total, percent, unit = '' }: {
    icon: LucideIcon; label: string; open: number | null; total: number | null; percent?: number | null; unit?: string
}) {
    if (open == null) return null
    return <div className="opening">
        <dt><Icon size={18} aria-hidden="true" />{label}</dt>
        <dd>{percent != null && <small>{measure(percent, '%')}</small>}{ratio(open, total, unit)}</dd>
        {total != null && total > 0 && <dd className="track" aria-hidden="true"><span style={{ width: Math.min(100, open / total * 100) + '%' }} /></dd>}
    </div>
}

function SkiPanel({ resort }: { resort: Resort }) {
    const { report, oldReportDate, weather } = resort
    const estimate = estimatedDepth(resort)
    return <section className="panel ski-panel" aria-labelledby="report-title">
        <div className="panel-heading">
            <h2 id="report-title">Part d’esquí</h2>
            {report && !resort.liveCounter && <Status report={report} />}
        </div>
        {resort.liveCounter && <p className="season-note">Recompte en directe fora de l’horari habitual. Les xifres poden diferir de les de la jornada.</p>}
        {report?.scope && <p className="report-scope">{report.scope}</p>}
        {report?.closedSeason && <p className="season-note">Esquí alpí tancat tota la temporada {report.closedSeason}.</p>}
        {estimate != null && weather ? <>
            <dl className="snow-band">
                <Metric icon={Snowflake} label="Gruix estimat" value={measure(estimate, 'cm')} />
                {report?.quality && <Metric icon={Layers} label="Qualitat" value={report.quality} />}
            </dl>
            <p className="source">Estimació d’Open-Meteo sobre el terreny · {formatTime(weather.asOf)}</p>
        </> : report && !report.closedSeason && <dl className="snow-band">
            <Metric icon={Snowflake} label="Gruix de neu" value={snowDepth(report)} />
            {report.quality && <Metric icon={Layers} label="Qualitat" value={report.quality} />}
        </dl>}
        {report ? <>
            <dl className="openings">
                <Opening label={resort.zone === 'navarra' ? 'Circuits oberts' : 'Pistes obertes'} icon={MountainSnow} open={report.trailsOpen} total={report.trailsTotal} percent={report.trailPercent} />
                <Opening label="Km esquiables" icon={Route} open={report.skiableKmOpen} total={report.skiableKmTotal} unit="km" />
                <Opening label="Remuntadors oberts" icon={CableCar} open={report.liftsOpen} total={report.liftsTotal} />
            </dl>
            <p className="source"><a href={report.source || resort.website} target="_blank" rel="noopener noreferrer">{report.sourceName ?? 'Part oficial'}</a> · {report.retrieved && 'Consultat el '}<time dateTime={report.asOf}>{formatTime(report.asOf)}</time></p>
        </> : <div className="missing-report">
            {!!resort.circuits?.length && <>
                <h3>Circuits d’esquí nòrdic</h3>
                <dl className="circuits">{resort.circuits.map(c => <div key={c.name}>
                    <dt>{c.name}</dt><dd>{measure(c.km, 'km')}</dd>
                </div>)}</dl>
            </>}
            <p>{oldReportDate ? `El darrer part publicat, del ${formatTime(oldReportDate)}, està desactualitzat.` : resort.slug === 'abodi' ? 'Obertura dels circuits sense confirmar.' : 'No s’ha pogut verificar l’obertura de pistes.'}</p>
            <a href={resort.website} target="_blank" rel="noopener noreferrer">{resort.slug === 'abodi' ? 'Consulta els circuits d’Abodi' : 'Consulta l’estat de les pistes'} <ExternalLink size={15} aria-hidden="true" /></a>
        </div>}
    </section>
}

function WeatherPanel({ resort }: { resort: Resort }) {
    const { weather, report } = resort
    const observed = report?.observation
    const current = observed ?? weather
    return <section className="panel weather-panel" aria-labelledby="weather-title">
        <h2 id="weather-title">{observed ? 'Temps a l’estació' : 'Temps estimat'}</h2>
        {current ? <>
            <dl className="conditions">
                <Metric icon={Thermometer} label="Temperatura" value={measure(current.temperature, '°C')} />
                {current.wind != null && <Metric icon={Wind} label="Vent" value={measure(current.wind, 'km/h')} />}
                <Metric icon={MountainSnow} label="Cota" value={measure(current.elevation, 'm')} />
            </dl>
            {observed && report && <p className="source">Observació de {resort.name} · Part del {formatTime(report.asOf)}</p>}
        </> : <p>Temperatura i vent no disponibles.</p>}
        {weather ? <>
            <h3>Previsió de {weather.days.length} dies</h3>
            <table className="forecast">
                <thead><tr><th>Dia</th><th>Mín. / màx.</th><th>Vent màx.<small>km/h</small></th><th>Neu<small>cm</small></th></tr></thead>
                <tbody>{weather.days.map(day => <tr key={day.date}>
                    <th scope="row"><span><WeatherIcon code={day.code} /><time dateTime={day.date}>{formatDay(day.date)}</time></span></th>
                    <td><span className="low">{measure(day.minTemperature, '°')}</span> / {measure(day.maxTemperature, '°')}</td>
                    <td>{measure(day.wind, '')}</td>
                    <td>{measure(day.snowfall, '')}</td>
                </tr>)}</tbody>
            </table>
            <p className="source">Model Open-Meteo · {measure(weather.elevation, 'm')} · <time dateTime={weather.asOf}>{formatTime(weather.asOf)}</time></p>
            {resort.weatherStale && <p className="notice">La previsió pot estar desactualitzada.</p>}
        </> : <p className="source">Previsió meteorològica no disponible.</p>}
    </section>
}

function ResortDetail({ resort }: { resort: Resort }) {
    const [actionsOpen, setActionsOpen] = useState(false)
    const actionsRef = useRef<HTMLDivElement>(null)
    const actionsButtonRef = useRef<HTMLButtonElement>(null)
    const [showShareOptions, setShowShareOptions] = useState(false)
    const [shareMessage, setShareMessage] = useState('')
    const shareUrl = new URL(`/estacions/${resort.slug}`, window.location.origin).href
    const shareText = `${resort.name} · Cota Neu`
    const directionsUrl = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${resort.name} ski, ${resort.region}, ${zones.find(z => z.id === resort.zone)?.label}` })}`

    useEffect(() => {
        if (!actionsOpen) return
        function dismiss(event: PointerEvent) {
            if (event.target instanceof Node && !actionsRef.current?.contains(event.target)) setActionsOpen(false)
        }
        function escape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setActionsOpen(false)
                actionsButtonRef.current?.focus()
            }
        }
        document.addEventListener('pointerdown', dismiss)
        document.addEventListener('keydown', escape)
        return () => {
            document.removeEventListener('pointerdown', dismiss)
            document.removeEventListener('keydown', escape)
        }
    }, [actionsOpen])

    async function shareResort() {
        setActionsOpen(false)
        actionsButtonRef.current?.focus()
        setShareMessage('')
        if (navigator.share) {
            try {
                await navigator.share({ title: shareText, text: `Consulta ${resort.name} a Cota Neu`, url: shareUrl })
                return
            } catch (error) {
                if (error instanceof Error && error.name === 'AbortError') return
            }
        }
        setShowShareOptions(true)
    }

    async function copyLink() {
        try {
            await navigator.clipboard.writeText(shareUrl)
            setShareMessage('Enllaç copiat!')
        } catch {
            setShareMessage('No s’ha pogut copiar automàticament. Selecciona l’enllaç i copia’l.')
        }
    }

    return <div className="container detail">
        <header className="detail-cover">
            <div className="detail-topline">
                <nav aria-label="Ubicació"><a href={`/?zona=${resort.zone}#estacions`}><ArrowLeft size={17} aria-hidden="true" />Estacions</a></nav>
                <div className="resort-actions" ref={actionsRef} onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setActionsOpen(false)
                }}>
                    <button className="more-actions" type="button" ref={actionsButtonRef} aria-label="Més opcions de l’estació" aria-expanded={actionsOpen} aria-controls="resort-actions-panel" onClick={() => setActionsOpen(open => !open)}>
                        <MoreHorizontal size={23} aria-hidden="true" />
                    </button>
                    {actionsOpen && <div className="resort-actions-panel" id="resort-actions-panel">
                        <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => { setActionsOpen(false); actionsButtonRef.current?.focus() }}><Navigation size={17} aria-hidden="true" /> Com arribar-hi</a>
                        <button type="button" onClick={shareResort}><Share2 size={17} aria-hidden="true" /> Comparteix</button>
                    </div>}
                </div>
            </div>
            <div className="detail-heading">
                <div>
                    <p><MapPin size={17} aria-hidden="true" />{resort.region}{resort.zone === 'navarra' && ' · Esquí nòrdic'}</p>
                    <h1>{resort.name}</h1>
                </div>
                <div className="detail-actions">
                    {resort.mapSectors ? <details className="sector-maps">
                        <summary className="external"><Download size={17}/> Plànols</summary>
                        {resort.mapSectors.map(s => <a key={s.id} className="external" href={trailMapUrl(resort.slug) + '?sector=' + s.id}>{s.name}</a>)}
                    </details> : resort.trailMapFormat && <a className="external" href={trailMapUrl(resort.slug)}>
                        <Download size={17} aria-hidden="true" /> Plànol{resort.trailMapProvider && " · " + resort.trailMapProvider}
                    </a>}
                    <a className="external map-link" href={resort.website} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden="true" /> Web oficial</a>
                </div>
            </div>
            {showShareOptions && <section className="share-options" aria-label="Comparteix l’estació">
                <a className="external" href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <button className="external" type="button" onClick={copyLink}>Copia l’enllaç</button>
                <label>Enllaç de la fitxa<input readOnly value={shareUrl} onFocus={event => event.currentTarget.select()} /></label>
                <button className="share-close" type="button" onClick={() => setShowShareOptions(false)}>Tanca</button>
                <p role="status">{shareMessage}</p>
            </section>}
        </header>
        <div className="detail-grid">
            <SkiPanel resort={resort} />
            <WeatherPanel resort={resort} />
        </div>
        {resort.webcams.length > 0 && <section className="panel" aria-labelledby="camera-title">
            <h2 id="camera-title">Webcams</h2>
            <ul className="cameras">{resort.webcams.map(camera => (
                <WebcamCard key={`${camera.url}|${camera.name}|${camera.previewUrl ?? ''}`} camera={camera} />
            ))}</ul>
            {resort.webcams.some(camera => camera.previewUrl) && <p className="source camera-source">
                Imatges de <a href="https://dadesobertes.fgc.cat/explore/assets/webcams-actives-tim/">FGC Dades Obertes</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            </p>}
        </section>}
    </div>
}

export default function App() {
    const path = window.location.pathname
    const isMap = path === '/mapa' || path === '/mapa/'
    const comparing = path === '/comparador' || path === '/comparador/'
    const slug = /^\/estacions\/([a-z0-9-]+)\/?$/.exec(path)?.[1]
    const [state, setState] = useState<LoadState>({ status: 'loading' })
    const [zone, setZone] = useState(initialZone)
    const activeZone = state.status === 'ready' ? state.resorts[0]?.zone ?? zone.id : zone.id
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (!slug && path !== '/' && !isMap) return
        const controller = new AbortController()
        const update = (next: LoadState) => {
            if (!controller.signal.aborted) setState(next)
        }
        async function load() {
            if (isMap) {
                update({ status: 'map', stations: await fetchMapZone(zone.id, controller.signal) })
                return
            }
            const resorts = await fetchResorts(slug, zone.id, controller.signal, (stations, items, interrupted) =>
                update({ status: 'partial', stations, resorts: items, interrupted }))
            if (resorts) update({ status: 'ready', resorts })
            else if (slug) update({ status: 'not-found' })
        }
        load().catch(() => update({ status: 'error' }))
        return () => controller.abort()
    }, [path, slug, isMap, attempt, zone.id])

    useEffect(() => {
        if (slug && state.status === 'ready') document.title = `${state.resorts[0].name} · Cota Neu`
        else if (isMap) document.title = 'Mapa d’estacions · Cota Neu'
        else if (comparing) document.title = 'Comparador · Cota Neu'
    }, [slug, isMap, comparing, state])

    useEffect(() => {
        if (path === '/' && window.location.hash === '#estacions') {
            document.getElementById('estacions')?.scrollIntoView()
        }
    }, [path])

    function changeZone(next: Zone) {
        selectZone(next)
        setZone(next)
        setState({ status: 'loading' })
    }

    const notFound = (!slug && path !== '/' && !isMap && !comparing) || state.status === 'not-found'

    return <>
        <header className="site-header"><div className="container site-nav">
            <Brand />
            <StationSearch />
            <nav aria-label="Principal">
                <a href={`/?zona=${activeZone}#estacions`} aria-current={path === '/' ? 'page' : undefined} aria-label="Estacions"><List size={21}/><span>Estacions</span></a>
                <a href={`/mapa?zona=${activeZone}`} aria-current={isMap ? 'page' : undefined} aria-label="Mapa"><MapIcon size={20}/><span>Mapa</span></a>
                <a href="/comparador" aria-current={comparing ? 'page' : undefined} aria-label="Comparador"><Columns3 size={20}/><span>Comparador</span></a>
            </nav>
        </div></header>
        <main>
            {isMap && <div className="container map-selector"><h1>Mapa d’estacions</h1><ZonePicker zone={zone} onZone={changeZone} /></div>}
            {notFound ? <div className="container message"><h1>Pàgina no trobada</h1><a href="/">Torna a l’inici</a></div>
                : comparing ? <Comparison />
                : path === '/' ? <Dashboard state={state} zone={zone} onZone={changeZone} onRetry={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }} />
                : state.status === 'loading' ? <div className="container message" role="status">{slug ? 'Carregant la fitxa…' : 'Carregant les estacions…'}</div>
                    : state.status === 'error' ? <div className="container message" role="alert">
                        <h2>No s’han pogut carregar les dades</h2>
                        <button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Torna-ho a provar</button>
                    </div>
                        : state.status === 'ready' ? <ResortDetail resort={state.resorts[0]} />
                            : state.status === 'map' && (<Suspense fallback={<div className="container message" role="status">Carregant el mapa…</div>}><MapPage resorts={state.stations} /></Suspense>)}
        </main>
        <footer className="site-footer"><div className="container footer-inner">
            <Brand />
            <div>
                <p>Parts dels webs oficials, Lumiplan, InfoSnow, Suïssa Turisme, ATUDEM i <a href="https://esqui.aralleida.cat/">Neu de Lleida</a>. Fonts complementàries d’Esquiades, OnTheSnow i Skiresort. Cada fitxa enllaça el part utilitzat.</p>
                <p>Previsions i estimacions d’<a href="https://open-meteo.com/">Open-Meteo</a> i dades de pistes i webcams d’<a href="https://dadesobertes.fgc.cat/">FGC</a>, adaptades sota <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
            </div>
        </div></footer>
    </>
}
