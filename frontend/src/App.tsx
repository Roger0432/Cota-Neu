import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
    ArrowLeft, CableCar, Camera, ChevronDown, Layers, Route, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow,
    Download, ExternalLink, MapPin, MoreHorizontal, MountainSnow, Navigation, Search, Share2, Snowflake, Sun, Thermometer, Wind,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { initialZone, selectZone, zones, type Zone } from './zones'
import { estimatedDepth, fetchResorts, formatDay, formatTime, measure, ratio, snowDepth, trailMapUrl } from './resorts'
import type { Resort, Webcam } from './resorts'
import './styles.css'

const MapPage = lazy(() => import('./MapPage'))

type SortOrder = 'name' | 'snow' | 'trails' | 'temperature'
type Filter = 'all' | 'skiing'

type LoadState = { status: 'loading' | 'error' | 'not-found' } | { status: 'ready'; resorts: Resort[] }

const sortOptions: Record<SortOrder, string> = {
    name: 'Nom',
    snow: 'Gruix de neu',
    trails: 'Pistes obertes',
    temperature: 'Temperatura',
}

const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'Totes' },
    { value: 'skiing', label: 'Amb pistes obertes' },
]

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
    return <span className={`status status--${report?.status ?? 'unknown'}`}>
        <span aria-hidden="true" />{statusLabel(report?.status)}
    </span>
}

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
    return <div className="metric">
        <dt><Icon size={16} aria-hidden="true" />{label}</dt>
        <dd>{value === '—' ? <abbr title="No disponible" aria-label="No disponible">—</abbr> : value}</dd>
    </div>
}

function ResortCard({ resort }: { resort: Resort }) {
    const estimate = estimatedDepth(resort)
    return <article className="resort-card">
        <div className="card-heading">
            <div>
                <h3><a href={`/estacions/${resort.slug}`}>{resort.name}</a></h3>
                <p><MapPin size={14} aria-hidden="true" />{resort.region}</p>
            </div>
        </div>
        <div className="card-status">
            <Status report={resort.report} />
            {resort.weather && <span className="card-weather"><WeatherIcon code={resort.weather.code} /></span>}
        </div>
        <dl className="metrics">
            <Metric icon={Snowflake} label={estimate == null ? 'Gruix' : 'Gruix estimat'} value={estimate == null ? snowDepth(resort.report) : measure(estimate, 'cm')} />
            <Metric icon={MountainSnow} label="Pistes" value={ratio(resort.report?.trailsOpen, resort.report?.trailsTotal)} />
            <Metric icon={Thermometer} label="Temperatura" value={measure(resort.report?.observation?.temperature ?? resort.weather?.temperature, '°C')} />
        </dl>
        <div className="card-footer">
            {resort.report?.closedSeason ? <span>Esquí alpí tancat · Temporada {resort.report.closedSeason}</span>
                : resort.report ? <span>{resort.report.sourceName ?? 'Part oficial'} · <time dateTime={resort.report.asOf}>{formatTime(resort.report.asOf)}</time></span> : resort.weather && <span>{resort.weatherStale ? 'Previsió antiga' : 'Previsió'} · <time dateTime={resort.weather.asOf}>{formatTime(resort.weather.asOf)}</time></span>}
        </div>
    </article>
}

function normalized(input: string) {
    return input.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

function sortValue(resort: Resort, order: SortOrder) {
    switch (order) {
        case 'snow': return resort.report?.snowMax ?? resort.report?.snowMin ?? estimatedDepth(resort)
        case 'trails': return resort.report?.trailsOpen
        case 'temperature': return resort.report?.observation?.temperature ?? resort.weather?.temperature
    }
}

function Dashboard({ state, zone, onZone, onRetry }: {
    state: LoadState; zone: Zone; onZone: (zone: Zone) => void; onRetry: () => void
}) {
    const [query, setQuery] = useState('')
    const [order, setOrder] = useState<SortOrder>('name')
    const [filter, setFilter] = useState<Filter>('all')
    const needle = normalized(query)
    const preview = zone.id !== 'catalunya'
    const resorts = !preview && state.status === 'ready' ? state.resorts : []
    const names = zone.names.filter(name => normalized(name).includes(needle)).sort((a, b) => a.localeCompare(b, 'ca'))
    const visible = resorts.filter(resort => {
        if (!normalized(`${resort.name} ${resort.region}`).includes(needle)) return false
        if (filter === 'skiing') return (resort.report?.trailsOpen ?? 0) > 0 && resort.report?.status !== 'closed'
        return true
    }).sort((a, b) => {
        const first = sortValue(a, order)
        const second = sortValue(b, order)
        if (first != null && second != null && first !== second) return order === 'temperature' ? first - second : second - first
        if (first != null && second == null) return -1
        if (first == null && second != null) return 1
        return a.name.localeCompare(b.name, 'ca')
    })
    const count = preview ? names.length : visible.length
    const total = preview ? zone.names.length : resorts.length
    const options = zones.filter(item => item.range === zone.range)
    function changeZone(next: Zone) {
        setQuery('')
        setFilter('all')
        onZone(next)
    }

    return <section id="estacions" className="container stations" aria-labelledby="station-heading">
        <div className="section-heading">
            <h1 id="station-heading">Estacions d’esquí</h1>
            <p aria-live="polite">{total > 0 && `${count} de ${total} ${total === 1 ? 'estació' : 'estacions'}`}</p>
        </div>
        <div className="zone-toolbar">
            <div className="range-switch" role="group" aria-label="Serralada">
                {(['Pirineus', 'Alps'] as const).map(range => <button key={range} type="button" aria-pressed={zone.range === range}
                    onClick={() => { if (range !== zone.range) changeZone(zones.find(item => item.range === range)!) }}>
                    {range}
                </button>)}
            </div>
            <label className="zone-select">
                <MapPin size={18} aria-hidden="true" /><span className="sr-only">Zona</span>
                <select value={zone.id} onChange={event => changeZone(options[event.target.selectedIndex])}>
                    {options.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
                <ChevronDown size={17} aria-hidden="true" />
            </label>
            <label className="search"><Search size={19} aria-hidden="true" /><span className="sr-only">Cerca dins de la zona</span>
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={preview ? 'Cerca una estació' : 'Estació o comarca'} />
            </label>
        </div>
        {preview ? <p className="preview-notice">El part de neu i la previsió encara no estan disponibles en aquesta zona.</p>
            : <div className="toolbar">
                <div className="filters" role="group" aria-label="Filtra les estacions">
                    {filters.map(({ value, label }) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
                </div>
                <label className="sort">Ordena per <span>
                    <select value={order} onChange={event => setOrder(event.target.value as SortOrder)}>
                        {Object.entries(sortOptions).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                    <ChevronDown size={16} aria-hidden="true" />
                </span></label>
            </div>}
        {resorts.length > 0 && resorts.every(resort => !resort.weather) && <p className="notice">La previsió meteorològica no està disponible en aquest moment.</p>}
        {!preview && state.status === 'loading' ? <div className="message" role="status">Carregant les estacions…</div>
            : !preview && state.status === 'error' ? <div className="message" role="alert">
                <h2>No s’han pogut carregar les dades</h2><button type="button" onClick={onRetry}>Torna-ho a provar</button>
            </div>
            : count > 0 ? <div className="resort-grid">
                {preview ? names.map(name => <article className="resort-card preview-card" key={name}>
                    <span className="preview-icon"><MountainSnow size={24} aria-hidden="true" /></span>
                    <div><h3>{name}</h3><p>{zone.label} · {zone.range}{zone.id === 'navarra' && ' · Esquí nòrdic'}</p></div>
                    <span className="preview-state">En preparació</span>
                </article>) : visible.map(resort => <ResortCard resort={resort} key={resort.slug} />)}
            </div> : <div className="message">
                <h3>No s’ha trobat cap estació</h3>
                <button type="button" onClick={() => { setQuery(''); setFilter('all') }}>Mostra totes les estacions</button>
            </div>}
    </section>
}

function WebcamCard({ camera }: { camera: Webcam }) {
    const [imageFailed, setImageFailed] = useState(false)

    return <li>
        <a className="camera-card" href={camera.url}>
            <div className="camera-preview">
                {camera.previewUrl && !imageFailed
                    ? <img src={camera.previewUrl} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
                    : <span className="camera-placeholder"><Camera size={24} aria-hidden="true" />Previsualització no disponible</span>}
            </div>
            <span className="camera-name">{camera.name}<ExternalLink size={15} aria-hidden="true" /></span>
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
            {report?.status && <Status report={report} />}
        </div>
        {report?.closedSeason && <p className="season-note">Esquí alpí tancat tota la temporada {report.closedSeason}.</p>}
        {estimate != null && weather ? <>
            <dl className="snow-band">
                <Metric icon={Snowflake} label="Gruix estimat" value={measure(estimate, 'cm')} />
                <Metric icon={MountainSnow} label="Cota del model" value={measure(weather.elevation, 'm')} />
            </dl>
            <p className="source">Estimació d’Open-Meteo sobre el terreny · {formatTime(weather.asOf)}</p>
        </> : report && !report.closedSeason && <dl className="snow-band">
            <Metric icon={Snowflake} label="Gruix de neu" value={snowDepth(report)} />
            <Metric icon={Layers} label="Qualitat" value={report.quality || '—'} />
        </dl>}
        {report ? <>
            <dl className="openings">
                <Opening label="Pistes obertes" icon={MountainSnow} open={report.trailsOpen} total={report.trailsTotal} percent={report.trailPercent} />
                <Opening label="Km esquiables" icon={Route} open={report.skiableKmOpen} total={report.skiableKmTotal} unit="km" />
                <Opening label="Remuntadors oberts" icon={CableCar} open={report.liftsOpen} total={report.liftsTotal} />
            </dl>
            <p className="source"><a href={report.source || resort.website} target="_blank" rel="noopener noreferrer">{report.sourceName ?? 'Part oficial'}</a> · <time dateTime={report.asOf}>{formatTime(report.asOf)}</time></p>
        </> : <div className="missing-report">
            <p>{oldReportDate ? `El darrer part publicat, del ${formatTime(oldReportDate)}, està desactualitzat.` : 'No s’ha pogut verificar l’obertura de pistes.'}</p>
            <a href={resort.website} target="_blank" rel="noopener noreferrer">Consulta l’estat de les pistes <ExternalLink size={15} aria-hidden="true" /></a>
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
    const directionsUrl = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `Estació d’esquí ${resort.name}, Catalunya` })}`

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
                <nav aria-label="Ubicació"><a href="/#estacions"><ArrowLeft size={17} aria-hidden="true" />Estacions</a></nav>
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
                    <p><MapPin size={17} aria-hidden="true" />{resort.region}</p>
                    <h1>{resort.name}</h1>
                </div>
                <div className="detail-actions">
                    {resort.trailMapFormat && <a className="external" href={trailMapUrl(resort.slug)}>
                        <Download size={17} aria-hidden="true" /> Plànol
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
        <section className="panel" aria-labelledby="camera-title">
            <h2 id="camera-title">Webcams</h2>
            {resort.webcams.length ? <>
                <ul className="cameras">{resort.webcams.map(camera => (
                    <WebcamCard key={`${camera.url}|${camera.name}|${camera.previewUrl ?? ''}`} camera={camera} />
                ))}</ul>
                {resort.webcams.some(camera => camera.previewUrl) && <p className="source camera-source">
                    Imatges de <a href="https://dadesobertes.fgc.cat/explore/assets/webcams-actives-tim/">FGC Dades Obertes</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
                </p>}
            </> : <p>Sense webcams verificades a Cota Neu. Consulta el web oficial de l’estació.</p>}
        </section>
    </div>
}

export default function App() {
    const path = window.location.pathname
    const isMap = path === '/mapa' || path === '/mapa/'
    const slug = /^\/estacions\/([a-z0-9-]+)\/?$/.exec(path)?.[1]
    const [state, setState] = useState<LoadState>({ status: 'loading' })
    const [zone, setZone] = useState(initialZone)
    const preview = path === '/' && zone.id !== 'catalunya'
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (preview || (!slug && path !== '/' && !isMap)) return
        const controller = new AbortController()
        fetchResorts(slug, controller.signal).then(resorts => {
            if (!controller.signal.aborted) setState(resorts ? { status: 'ready', resorts } : { status: 'not-found' })
        }).catch(() => {
            if (!controller.signal.aborted) setState({ status: 'error' })
        })
        return () => controller.abort()
    }, [path, slug, isMap, attempt, preview])

    useEffect(() => {
        if (slug && state.status === 'ready') document.title = `${state.resorts[0].name} · Cota Neu`
        else if (isMap) document.title = 'Mapa d’estacions · Cota Neu'
    }, [slug, isMap, state])

    useEffect(() => {
        if (path === '/' && window.location.hash === '#estacions') {
            document.getElementById('estacions')?.scrollIntoView()
        }
    }, [path])

    const notFound = (!slug && path !== '/' && !isMap) || state.status === 'not-found'

    return <>
        <header className="site-header"><div className="container site-nav">
            <Brand />
            <nav aria-label="Principal">
                <a href="/#estacions" aria-current={path === '/' ? 'page' : undefined}>Estacions</a>
                <a href="/mapa" aria-current={isMap ? 'page' : undefined}>Mapa</a>
            </nav>
        </div></header>
        <main>
            {notFound ? <div className="container message"><h1>Pàgina no trobada</h1><a href="/">Torna a l’inici</a></div>
                : path === '/' ? <Dashboard state={state} zone={zone} onZone={next => {
                    selectZone(next)
                    setZone(next)
                    setState({ status: 'loading' })
                }} onRetry={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }} />
                : state.status === 'loading' ? <div className="container message" role="status">{slug ? 'Carregant la fitxa…' : 'Carregant les estacions…'}</div>
                    : state.status === 'error' ? <div className="container message" role="alert">
                        <h2>No s’han pogut carregar les dades</h2>
                        <button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Torna-ho a provar</button>
                    </div>
                        : state.status === 'ready' && (slug ? <ResortDetail resort={state.resorts[0]} />
                            : <Suspense fallback={<div className="container message" role="status">Carregant el mapa…</div>}><MapPage resorts={state.resorts} /></Suspense>)}
        </main>
        <footer className="site-footer"><div className="container footer-inner">
            <Brand />
            <div>
                <p>Parts dels webs oficials de les estacions i de <a href="https://esqui.aralleida.cat/">Neu de Lleida</a>.</p>
                <p>Previsions i estimacions d’<a href="https://open-meteo.com/">Open-Meteo</a> i dades de pistes i webcams d’<a href="https://dadesobertes.fgc.cat/">FGC</a>, adaptades sota <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
            </div>
        </div></footer>
    </>
}
