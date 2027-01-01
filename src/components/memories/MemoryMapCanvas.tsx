import { useEffect, useRef, useState } from 'react'
import { Map as LibreMap, Marker, Popup, NavigationControl, LngLatBounds } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { displayCoordinates, type Coordinates } from '../../lib/memories/locations'

export type MemoryMapPoint = Coordinates & { id: string; title: string; location: string }
const styles = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
}

export default function MemoryMapCanvas({ points, draft, onPick }: {
  points: MemoryMapPoint[]
  draft: Coordinates | null
  onPick?: (coords: Coordinates) => void
}) {
  const element = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!element.current) return
    const box = element.current
    let map: LibreMap
    try {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches || document.documentElement.classList.contains('dark')
      map = new LibreMap({ container: box, style: dark ? styles.dark : styles.light, center: [0, 0], zoom: 1,
        renderWorldCopies: false, attributionControl: { compact: true }, cooperativeGestures: true })
    } catch {
      const frame = requestAnimationFrame(() => setError(true))
      return () => cancelAnimationFrame(frame)
    }
    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.on('load', () => setReady(true))
    map.on('error', () => setError(true))
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(box)
    return () => { observer.disconnect(); mapRef.current = null; map.remove() }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const markers = points.map(point => {
      const popup = document.createElement('div')
      const title = document.createElement('strong')
      title.textContent = point.title
      const location = document.createElement('div')
      location.textContent = point.location
      popup.append(title, location)
      const marker = new Marker({ color: '#d44b92' }).setLngLat(displayCoordinates(point))
        .setPopup(new Popup({ offset: 24 }).setDOMContent(popup)).addTo(map)
      marker.getElement().setAttribute('aria-label', point.title)
      return marker
    })
    if (points.length === 1) map.jumpTo({ center: displayCoordinates(points[0]), zoom: 12 })
    else if (points.length > 1) {
      const bounds = new LngLatBounds()
      points.forEach(point => bounds.extend(displayCoordinates(point)))
      map.fitBounds(bounds, { padding: 45, maxZoom: 12, duration: 0 })
    }
    return () => markers.forEach(marker => marker.remove())
  }, [points, ready])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !onPick) return
    const click = (event: { lngLat: { lat: number; lng: number } }) => {
      const longitude = ((event.lngLat.lng + 180) % 360 + 360) % 360 - 180
      onPick({ latitude: Math.round(event.lngLat.lat * 1e6) / 1e6, longitude: Math.round(longitude * 1e6) / 1e6 })
    }
    map.getCanvas().style.cursor = 'crosshair'
    map.on('click', click)
    return () => { map.off('click', click); map.getCanvas().style.cursor = '' }
  }, [ready, onPick])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !draft) return
    const marker = new Marker({ color: '#f8b84e' }).setLngLat(displayCoordinates(draft)).addTo(map)
    return () => { marker.remove() }
  }, [draft, ready])

  return <div className="memory-map-canvas">
    <div ref={element} aria-label="Mapa dos lugares visitados" className="memory-map-surface" />
    {error && <div className="memory-map-notice" role="status">O mapa de fundo não carregou por completo. A edição de coordenadas continua disponível.</div>}
    {!ready && !error && <div className="memory-map-notice" role="status">Carregando mapa…</div>}
  </div>
}
