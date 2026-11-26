import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { serviceCategories, serviceLocation } from '../data/services.js'

function pinColor(item) {
  if (item.pinColor) return item.pinColor
  return serviceCategories.find((c) => c.id === item.category)?.pinColor || '#0b2545'
}

function providerIcon(provider) {
  const color = pinColor(provider)
  const ring = provider.verified ? ' verified' : ''
  return L.divIcon({
    className: 'svc-leaflet-pin',
    html: `<span class="svc-map-pin${ring}" style="--pin:${color}">
      <img src="${provider.photo}" alt="" />
    </span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })
}

export default function ServiceMap({
  providers,
  selectedId,
  onSelect,
  onMove,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef(new Map())
  const moveTimer = useRef(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined

    const map = L.map(containerRef.current, {
      center: serviceLocation.center,
      zoom: serviceLocation.zoom,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)

    L.control
      .attribution({ prefix: false, position: 'bottomright' })
      .addAttribution('© OpenStreetMap')
      .addTo(map)

    const bump = () => {
      if (moveTimer.current) window.clearTimeout(moveTimer.current)
      moveTimer.current = window.setTimeout(() => onMove?.(), 180)
    }
    map.on('dragend', bump)
    map.on('zoomend', bump)

    mapRef.current = map
    window.setTimeout(() => map.invalidateSize(), 80)

    return () => {
      map.off('dragend', bump)
      map.off('zoomend', bump)
      map.remove()
      mapRef.current = null
      markersRef.current.clear()
    }
  }, [onMove])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((marker) => map.removeLayer(marker))
    markersRef.current.clear()

    providers.forEach((provider) => {
      const marker = L.marker([provider.lat, provider.lng], {
        icon: providerIcon(provider),
        riseOnHover: true,
      })
      marker.on('click', () => onSelect?.(provider.id))
      marker.addTo(map)
      markersRef.current.set(provider.id, marker)
    })

    if (providers.length) {
      const bounds = L.latLngBounds(providers.map((p) => [p.lat, p.lng]))
      map.fitBounds(bounds.pad(0.2), { maxZoom: 15, animate: false })
    }

    window.setTimeout(() => map.invalidateSize(), 60)
  }, [providers, onSelect])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedId) return
    const marker = markersRef.current.get(selectedId)
    if (!marker) return
    map.panTo(marker.getLatLng(), { animate: true })
    markersRef.current.forEach((m, id) => {
      const el = m.getElement()?.querySelector('.svc-map-pin')
      if (el) el.classList.toggle('selected', id === selectedId)
    })
  }, [selectedId])

  return <div ref={containerRef} className="svc-leaflet" aria-hidden="true" />
}
