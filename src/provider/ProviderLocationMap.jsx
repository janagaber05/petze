import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

function pinIcon() {
  return L.divIcon({
    className: 'track-leaflet-pin',
    html: `<span class="track-map-pin home" aria-hidden="true">
      <svg viewBox="0 0 24 32" width="24" height="32">
        <path d="M12 0C6.5 0 2 4.4 2 9.8c0 7.2 8.4 15.4 9.4 16.3a1 1 0 0 0 1.4 0C13.6 25.2 22 17 22 9.8 22 4.4 17.5 0 12 0z" fill="currentColor"/>
        <circle cx="12" cy="10" r="3.2" fill="var(--white)"/>
      </svg>
    </span>`,
    iconSize: [28, 36],
    iconAnchor: [14, 34],
  })
}

function ProviderLocationMap({ lat, lng, onChange, height = 200 }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const coords = [lat ?? 29.9602, lng ?? 31.2569]

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined
    const map = L.map(containerRef.current, {
      center: coords,
      zoom: 15,
      zoomControl: true,
      attributionControl: false,
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'track-map-tiles',
    }).addTo(map)
    const marker = L.marker(coords, { icon: pinIcon(), draggable: true }).addTo(map)
    marker.on('dragend', () => {
      const pos = marker.getLatLng()
      onChange?.({ lat: pos.lat, lng: pos.lng })
    })
    map.on('click', (e) => {
      marker.setLatLng(e.latlng)
      onChange?.({ lat: e.latlng.lat, lng: e.latlng.lng })
    })
    mapRef.current = map
    markerRef.current = marker
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    const t1 = window.setTimeout(onResize, 80)
    return () => {
      window.clearTimeout(t1)
      window.removeEventListener('resize', onResize)
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return
    if (lat == null || lng == null) return
    const pos = L.latLng(lat, lng)
    markerRef.current.setLatLng(pos)
    mapRef.current.setView(pos, mapRef.current.getZoom())
  }, [lat, lng])

  return (
    <div
      ref={containerRef}
      className="pp-loc-map"
      style={{ height, borderRadius: 'var(--radius-md)', overflow: 'hidden' }}
    />
  )
}

export default ProviderLocationMap
