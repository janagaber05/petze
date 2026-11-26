import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

function interpolateRoute(route, t) {
  if (!route?.length) return null
  if (t <= 0) return route[0]
  if (t >= 1) return route[route.length - 1]

  const total = route.length - 1
  const scaled = t * total
  const i = Math.min(Math.floor(scaled), total - 1)
  const local = scaled - i
  const a = route[i]
  const b = route[i + 1]
  return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local]
}

function storeIcon(logo) {
  return L.divIcon({
    className: 'track-leaflet-pin',
    html: `<span class="track-map-pin store"><img src="${logo}" alt="" /></span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  })
}

function homeIcon() {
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

function riderIcon() {
  return L.divIcon({
    className: 'track-leaflet-pin',
    html: `<span class="track-map-pin rider" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20">
        <circle cx="6.5" cy="17.5" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/>
        <circle cx="17.5" cy="17.5" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/>
        <path d="M8.5 17.5h6.2M14.8 17.5 13 10.5H8.2M13 10.5h3.4l1.3 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M8.2 10.5V8.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
      </svg>
    </span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })
}

export default function TrackMap({
  mapData,
  storeLogo,
  status,
  riderProgress,
  showRider,
  faded,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const layersRef = useRef({})

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined

    const map = L.map(containerRef.current, {
      center: mapData.center,
      zoom: mapData.zoom,
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'track-map-tiles',
    }).addTo(map)

    L.control
      .attribution({ prefix: false, position: 'bottomright' })
      .addAttribution('© OpenStreetMap')
      .addTo(map)

    const routeLine = L.polyline(mapData.route, {
      color: '#0b2545',
      weight: 5,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map)

    const storeMarker = L.marker([mapData.store.lat, mapData.store.lng], {
      icon: storeIcon(storeLogo),
      interactive: false,
    }).addTo(map)

    const homeMarker = L.marker([mapData.home.lat, mapData.home.lng], {
      icon: homeIcon(),
      interactive: false,
    }).addTo(map)

    map.fitBounds(routeLine.getBounds(), { padding: [36, 36], maxZoom: 16 })

    mapRef.current = map
    layersRef.current = { routeLine, storeMarker, homeMarker, riderMarker: null }

    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    window.setTimeout(onResize, 80)

    return () => {
      window.removeEventListener('resize', onResize)
      map.remove()
      mapRef.current = null
      layersRef.current = {}
    }
  }, [mapData, storeLogo])

  useEffect(() => {
    const map = mapRef.current
    const layers = layersRef.current
    if (!map || !layers.storeMarker) return

    const el = layers.storeMarker.getElement()?.querySelector('.track-map-pin.store')
    if (el) el.classList.toggle('pulse', status === 'preparing')
  }, [status])

  useEffect(() => {
    const map = mapRef.current
    const layers = layersRef.current
    if (!map || !layers) return

    const shouldShow = showRider && status !== 'delivered'
    if (!shouldShow) {
      if (layers.riderMarker) {
        map.removeLayer(layers.riderMarker)
        layers.riderMarker = null
      }
      return
    }

    const latlng = interpolateRoute(mapData.route, riderProgress)
    if (!latlng) return

    if (!layers.riderMarker) {
      layers.riderMarker = L.marker(latlng, {
        icon: riderIcon(),
        interactive: false,
        zIndexOffset: 600,
      }).addTo(map)
    } else {
      layers.riderMarker.setLatLng(latlng)
    }
  }, [mapData.route, riderProgress, showRider, status])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    window.setTimeout(() => map.invalidateSize(), 120)
  }, [faded, status])

  return (
    <div
      ref={containerRef}
      className={`track-leaflet${faded ? ' is-faded' : ''}${status === 'placed' ? ' focus-store' : ''}`}
      aria-hidden="true"
    />
  )
}
