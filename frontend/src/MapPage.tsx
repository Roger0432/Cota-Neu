import { zones } from './zones'
import { useEffect, useRef } from 'react'
import { control, divIcon, map, marker, tileLayer } from 'leaflet'
import type { Resort } from './resorts'
import 'leaflet/dist/leaflet.css'

export default function MapPage({ resorts }: { resorts: Resort[] }) {
  const mapElement = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!mapElement.current) return

    const instance = map(mapElement.current, { zoomControl: false })
    control.zoom({ position: 'topright' }).addTo(instance)
    tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance)
    instance.fitBounds(resorts.map(r => [r.latitude, r.longitude] as [number, number]), { padding: [32, 32], maxZoom: 12 })

    const icon = divIcon({ className: 'station-pin', iconSize: [32, 32], iconAnchor: [16, 16] })
    for (const resort of resorts) {
      const popup = document.createElement('div')
      popup.className = 'station-popup'
      const name = document.createElement('strong')
      name.textContent = resort.name
      const region = document.createElement('span')
      region.textContent = resort.region
      const link = document.createElement('a')
      link.href = `/estacions/${encodeURIComponent(resort.slug)}`
      link.textContent = 'Veure fitxa'
      popup.append(name, region, link)

      marker([resort.latitude, resort.longitude], {
        icon,
        title: resort.name,
        alt: `Ubicació de ${resort.name}`,
      }).addTo(instance).bindPopup(popup)
    }

    return () => { instance.remove() }
  }, [resorts])

  const zone = zones.find(z => z.id === resorts[0]?.zone)
  const sorted = [...resorts].sort((a, b) => a.name.localeCompare(b.name, 'ca'))

  return <section className="container map-page" aria-labelledby="map-title">
    <div className="map-heading">
      <div>
        <p className="map-eyebrow">{zone?.range} · {zone?.label}</p>
        <h1 id="map-title">Mapa d’estacions</h1>
        <p>Selecciona un marcador per consultar la fitxa de l’estació.</p>
      </div>
      <span className="map-count">{resorts.length} {resorts.length === 1 ? 'estació' : 'estacions'}</span>
    </div>
    <div className="map-layout">
      <div ref={mapElement} className="map-canvas" role="region" aria-label={`Mapa interactiu d’estacions · ${zone?.label}`} />
      <aside className="map-sidebar" aria-labelledby="map-stations-title">
        <h2 id="map-stations-title">Estacions</h2>
        <ul className="map-stations">{sorted.map(resort => <li key={resort.slug}>
          <a href={`/estacions/${resort.slug}`}>
            <span className="map-station-dot" aria-hidden="true" />
            <span><strong>{resort.name}</strong><small>{resort.region}</small></span>
          </a>
        </li>)}</ul>
      </aside>
    </div>
    <p className="map-note">Els marcadors indiquen la zona de cada estació, no la posició de cada pista.</p>
  </section>
}
