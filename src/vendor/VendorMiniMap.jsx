import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const AREA_COORDS = {
  Maadi: [29.9602, 31.2569],
  Zamalek: [30.0611, 31.2197],
  'New Cairo': [30.0300, 31.4700],
  Heliopolis: [30.1008, 31.3330],
  Dokki: [30.0380, 31.2120],
  'Nasr City': [30.0511, 31.3360],
}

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

export function resolveVendorCoords(order) {
  if (order?.lat != null && order?.lng != null) return [order.lat, order.lng]
  const area = order?.customer?.area
  return AREA_COORDS[area] || AREA_COORDS.Maadi
}

function VendorMiniMap({ order, label }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const coords = resolveVendorCoords(order)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined

    const map = L.map(containerRef.current, {
      center: coords,
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'track-map-tiles',
    }).addTo(map)

    L.control
      .attribution({ prefix: false, position: 'bottomright' })
      .addAttribution('© OpenStreetMap')
      .addTo(map)

    L.marker(coords, { icon: pinIcon(), interactive: false }).addTo(map)

    mapRef.current = map
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    const t1 = window.setTimeout(onResize, 80)
    const t2 = window.setTimeout(onResize, 280)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.removeEventListener('resize', onResize)
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- remount when order coords change via key
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setView(coords, 15, { animate: false })
    window.setTimeout(() => map.invalidateSize(), 60)
  }, [coords[0], coords[1]])

  return (
    <div className="vod-map-wrap" aria-label={label}>
      <div ref={containerRef} className="vod-map track-leaflet" />
    </div>
  )
}

export default VendorMiniMap
