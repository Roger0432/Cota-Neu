import { useEffect, useState } from 'react'
import {
  Camera, ChevronDown, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow,
  Download, ExternalLink, MapPin, MountainSnow, Search, Snowflake, Star, Sun, Thermometer, Wind,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { fetchResorts, formatDay, formatTime, measure, snowDepth, trailMapUrl } from './resorts'
import type { Resort } from './resorts'
import { useFavorites } from './favorites'
import ResortBadge from './ResortBadge'
import './styles.css'

type SortOrder = 'name' | 'snow' | 'trails' | 'temperature'
type Filter = 'all' | 'skiing' | 'reported' | 'favorites'
type Favorites = ReturnType<typeof useFavorites>
type LoadState = { status: 'loading' | 'error' | 'not-found' } | { status: 'ready'; resorts: Resort[] }

const sortOptions: Record<SortOrder, string> = {
  name: 'Nom',
  snow: 'Gruix de neu',
  trails: 'Percentatge de pistes obertes',
  temperature: 'Temperatura',
}

const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Totes' },
  { value: 'favorites', label: 'Favorites' },
  { value: 'skiing', label: 'Amb pistes obertes' },
  { value: 'reported', label: 'Amb part oficial' },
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

function FavoriteButton({ resort, favorites }: { resort: Resort; favorites: Favorites }) {
  const saved = favorites.slugs.has(resort.slug)
  return <button
    className="favorite-button"
    type="button"
    aria-pressed={saved}
    aria-label={`Estació favorita · ${resort.name}`}
    title={saved ? 'Treu de les favorites' : 'Afegeix a les favorites'}
    onClick={() => favorites.toggle(resort.slug)}
  ><Star size={20} aria-hidden="true" /></button>
}

function ResortCard({ resort, favorites }: { resort: Resort; favorites: Favorites }) {
  return <article className="resort-card">
    <div className="card-heading">
      <div className="station-identity">
        <ResortBadge slug={resort.slug} />
        <div>
          <h3><a href={`/estacions/${resort.slug}`}>{resort.name}</a></h3>
          <p><MapPin size={14} aria-hidden="true" />{resort.region}</p>
        </div>
      </div>
      <FavoriteButton resort={resort} favorites={favorites} />
    </div>
    <div className="card-status">
      <Status report={resort.report} />
      {resort.weather && <span className="card-weather"><WeatherIcon code={resort.weather.code} /></span>}
    </div>
    <dl className="metrics">
      <Metric icon={Snowflake} label="Gruix" value={snowDepth(resort.report)} />
      <Metric icon={MountainSnow} label="Pistes" value={measure(resort.report?.trailPercent, '%')} />
      <Metric icon={Thermometer} label="Temperatura" value={measure(resort.weather?.temperature, '°C')} />
    </dl>
    <div className="card-footer">
      {resort.weather && <span>{resort.weatherStale ? 'Previsió antiga' : 'Previsió'} · <time dateTime={resort.weather.asOf}>{formatTime(resort.weather.asOf)}</time></span>}
      <a href={`/estacions/${resort.slug}`}>Veure fitxa<span className="sr-only"> de {resort.name}</span></a>
    </div>
  </article>
}

function normalized(input: string) {
  return input.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

function sortValue(resort: Resort, order: SortOrder) {
  switch (order) {
    case 'snow': return resort.report?.snowMax ?? resort.report?.snowMin
    case 'trails': return resort.report?.trailPercent
    case 'temperature': return resort.weather?.temperature
  }
}

function Dashboard({ resorts, favorites }: { resorts: Resort[]; favorites: Favorites }) {
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState<SortOrder>('name')
  const [filter, setFilter] = useState<Filter>('all')
  const needle = normalized(query)
  const visible = resorts.filter(resort => {
    if (!normalized(`${resort.name} ${resort.region}`).includes(needle)) return false
    if (filter === 'favorites') return favorites.slugs.has(resort.slug)
    if (filter === 'reported') return resort.report !== null
    if (filter === 'skiing') return (resort.report?.trailPercent ?? 0) > 0 && resort.report?.status !== 'closed'
    return true
  }).sort((a, b) => {
    const favoriteOrder = Number(favorites.slugs.has(b.slug)) - Number(favorites.slugs.has(a.slug))
    if (favoriteOrder) return favoriteOrder
    const first = sortValue(a, order)
    const second = sortValue(b, order)
    if (first != null && second != null && first !== second) return second - first
    if (first != null && second == null) return -1
    if (first == null && second != null) return 1
    return a.name.localeCompare(b.name, 'ca')
  })
  const noWeather = resorts.every(resort => resort.weather === null)

  return <section id="estacions" className="container stations" aria-labelledby="station-heading">
    <div className="section-heading">
      <div><h2 id="station-heading">Estacions d’esquí</h2><p aria-live="polite">{visible.length} de {resorts.length} estacions</p></div>
      <label className="search"><Search size={19} aria-hidden="true" /><span className="sr-only">Cerca per estació o comarca</span>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Estació o comarca" />
      </label>
    </div>
    <div className="toolbar">
      <div className="filters" role="group" aria-label="Filtra les estacions">
        {filters.map(({ value, label }) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      <label className="sort">Ordena per <span>
        <select value={order} onChange={event => setOrder(event.target.value as SortOrder)}>
          {Object.entries(sortOptions).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </span></label>
    </div>
    {noWeather && <p className="notice">La previsió meteorològica no està disponible en aquest moment.</p>}
    {visible.length > 0
      ? <div className="resort-grid">{visible.map(resort => <ResortCard resort={resort} favorites={favorites} key={resort.slug} />)}</div>
      : <div className="message">
        {filter === 'favorites' && favorites.slugs.size === 0
          ? <><h3>Encara no tens estacions favorites</h3><p>Marca l’estrella d’una estació per desar-la aquí.</p></>
          : <h3>No s’ha trobat cap estació</h3>}
        <button type="button" onClick={() => { setQuery(''); setFilter('all') }}>Mostra totes les estacions</button>
      </div>}
  </section>
}

function ResortDetail({ resort, favorites }: { resort: Resort; favorites: Favorites }) {
  const { report, weather } = resort
  return <div className="container detail">
    <nav aria-label="Ubicació"><a href="/#estacions">Totes les estacions</a></nav>
    <header className="detail-heading">
      <div className="station-identity">
        <ResortBadge slug={resort.slug} />
        <div>
          <p><MapPin size={17} aria-hidden="true" />{resort.region}</p>
          <h1>{resort.name}</h1>
          <Status report={report} />
        </div>
      </div>
      <div className="detail-actions">
        <FavoriteButton resort={resort} favorites={favorites} />
        {resort.trailMapFormat && <a className="external map-link" href={trailMapUrl(resort.slug)}>
          <Download size={17} aria-hidden="true" /> Descarrega el plànol · {resort.trailMapFormat.toUpperCase()}
        </a>}
        <a className="external" href={resort.website}><ExternalLink size={17} aria-hidden="true" /> Web oficial</a>
      </div>
    </header>
    <div className="detail-grid">
      <section className="panel" aria-labelledby="report-title">
        <h2 id="report-title">Part d’esquí</h2>
        {report ? <>
          <dl className="detail-metrics">
            <Metric icon={Snowflake} label="Gruix de neu" value={snowDepth(report)} />
            <Metric icon={MountainSnow} label="Pistes obertes" value={measure(report.trailPercent, '%')} />
            <Metric icon={MountainSnow} label="Remuntadors oberts" value={measure(report.liftPercent, '%')} />
          </dl>
          {report.quality && <p>Qualitat de la neu · {report.quality}</p>}
          <p className="source">FGC · <time dateTime={report.asOf}>{formatTime(report.asOf)}</time></p>
        </> : <p>{resort.oldReportDate ? `El darrer part d’FGC, del ${formatTime(resort.oldReportDate)}, està desactualitzat.` : 'Part d’esquí no disponible. Consulta el web oficial de l’estació.'}</p>}
      </section>
      <section className="panel" aria-labelledby="weather-title">
        <h2 id="weather-title">Meteorologia</h2>
        {weather ? <>
          <dl className="detail-metrics">
            <Metric icon={Thermometer} label="Temperatura" value={measure(weather.temperature, '°C')} />
            <Metric icon={Wind} label="Vent" value={measure(weather.wind, 'km/h')} />
            <Metric icon={MountainSnow} label="Cota del model" value={measure(weather.elevation, 'm')} />
          </dl>
          <p className="source">Open-Meteo · Estimació del model · <time dateTime={weather.asOf}>{formatTime(weather.asOf)}</time></p>
          {resort.weatherStale && <p className="notice">Es mostra l’última previsió disponible, que pot estar desactualitzada.</p>}
        </> : <p>Previsió meteorològica no disponible.</p>}
      </section>
    </div>
    {weather && <section className="panel forecast" aria-labelledby="forecast-title">
      <h2 id="forecast-title">Previsió de {weather.days.length} dies</h2>
      <div className="forecast-days">
        {weather.days.map(day => <article key={day.date}>
          <h3><time dateTime={day.date}>{formatDay(day.date)}</time></h3>
          <span className="weather-icon"><WeatherIcon code={day.code} /></span>
          <dl>
            <div><dt>Mín. / màx.</dt><dd>{measure(day.minTemperature, '°C')} / {measure(day.maxTemperature, '°C')}</dd></div>
            <div><dt>Vent màxim</dt><dd>{measure(day.wind, 'km/h')}</dd></div>
            <div><dt>Neu prevista</dt><dd>{measure(day.snowfall, 'cm')}</dd></div>
          </dl>
        </article>)}
      </div>
    </section>}
    <section className="panel" aria-labelledby="camera-title">
      <h2 id="camera-title">Webcams</h2>
      {resort.webcams.length ? <ul className="cameras">{resort.webcams.map(camera => <li key={camera.url + camera.name}>
        <a href={camera.url}><Camera size={19} aria-hidden="true" />{camera.name}<ExternalLink size={15} aria-hidden="true" /></a>
      </li>)}</ul> : <p>Sense webcams verificades a Cota Neu. Consulta el web oficial de l’estació.</p>}
    </section>
  </div>
}

export default function App() {
  const path = window.location.pathname
  const slug = /^\/estacions\/([a-z0-9-]+)\/?$/.exec(path)?.[1]
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const favorites = useFavorites()

  useEffect(() => {
    if (!slug && path !== '/') return
    const controller = new AbortController()
    fetchResorts(slug, controller.signal).then(resorts => {
      if (!controller.signal.aborted) setState(resorts ? { status: 'ready', resorts } : { status: 'not-found' })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' })
    })
    return () => controller.abort()
  }, [path, slug, attempt])

  useEffect(() => {
    if (slug && state.status === 'ready') document.title = `${state.resorts[0].name} · Cota Neu`
  }, [slug, state])

  useEffect(() => {
    if (!slug && state.status === 'ready' && window.location.hash === '#estacions') {
      document.getElementById('estacions')?.scrollIntoView()
    }
  }, [slug, state])

  const notFound = (!slug && path !== '/') || state.status === 'not-found'

  return <>
    <header className="site-header"><div className="container site-nav">
      <Brand />
      <nav aria-label="Principal"><a href="/#estacions">Estacions</a></nav>
    </div></header>
    <main>
      {path === '/' && <section className="hero container">
        <div>
          <h1>La neu al Pirineu català</h1>
          <p>Estat de les pistes i previsió de deu estacions.</p>
        </div>
        <img src="/pirineu.jpg" alt="" width={300} height={106} />
      </section>}
      {notFound ? <div className="container message"><h1>Pàgina no trobada</h1><a href="/">Torna a l’inici</a></div>
        : state.status === 'loading' ? <div className="container message" role="status">Carregant les estacions…</div>
        : state.status === 'error' ? <div className="container message" role="alert">
          <h2>No s’han pogut carregar les dades</h2>
          <button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Torna-ho a provar</button>
        </div>
        : state.status === 'ready' && (slug ? <ResortDetail resort={state.resorts[0]} favorites={favorites} /> : <Dashboard resorts={state.resorts} favorites={favorites} />)}
    </main>
    <footer className="site-footer"><div className="container footer-inner">
      <Brand />
      <div>
        <p>Dades de <a href="https://open-meteo.com/">Open-Meteo</a> i <a href="https://dadesobertes.fgc.cat/">FGC</a>, adaptades sota <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p>Fotografia retallada d’<a href="https://commons.wikimedia.org/wiki/File:Pyrenees_Catalonia.jpg">Akuppa</a> · <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>.</p>
      </div>
    </div></footer>
  </>
}
