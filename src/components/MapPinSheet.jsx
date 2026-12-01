import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import BottomSheet from './BottomSheet.jsx'
import './MapPinSheet.css'

/** Fallback map seed only — never treated as a confirmed pin. */
export const DEFAULT_MAP_CENTER = [29.9602, 31.2738]

/** Approximate city centers (seed cities) for map open position. */
const CITY_CENTERS = {
  maadi: [29.96, 31.27],
  'zahraa-maadi': [29.9632, 31.2788],
  degla: [29.9584, 31.2701],
  digla: [29.9584, 31.2701],
  'nasr-city': [30.05, 31.34],
  'new-cairo': [30.03, 31.47],
  heliopolis: [30.091, 31.324],
  zamalek: [30.062, 31.219],
  dokki: [30.038, 31.211],
  giza: [30.013, 31.208],
  '6th-of-october': [29.938, 30.914],
  'sheikh-zayed': [30.05, 30.97],
  'new-maadi': [29.9611, 31.2754],
  helwan: [29.85, 31.333],
  mohandessin: [30.057, 31.2],
  basateen: [29.99, 31.28],
  cairo: [30.0444, 31.2357],
}

/**
 * Resolve an initial map center from a profile area / city slug or name.
 * @returns {[number, number] | null}
 */
export function mapCenterFromCity(areaOrSlug) {
  const raw = String(areaOrSlug || '').trim().toLowerCase()
  if (!raw) return null
  const slug = raw.replace(/\s+/g, '-')
  if (CITY_CENTERS[slug]) return CITY_CENTERS[slug]
  const byName = Object.entries(CITY_CENTERS).find(([id]) =>
    id.replace(/-/g, ' ') === raw || id === slug,
  )
  return byName ? byName[1] : null
}

function normalizeCenter(center) {
  if (Array.isArray(center) && center.length >= 2) {
    return [Number(center[0]), Number(center[1])]
  }
  if (center && typeof center === 'object' && center.lat != null && center.lng != null) {
    return [Number(center.lat), Number(center.lng)]
  }
  return DEFAULT_MAP_CENTER
}

function MapPinSheet({
  open,
  onClose,
  onConfirm,
  title = 'Drop a pin',
  initialCenter = DEFAULT_MAP_CENTER,
}) {
  const mapNodeRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const center = normalizeCenter(initialCenter)
  const [coords, setCoords] = useState(center)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const openCenter = normalizeCenter(initialCenter)
    setCoords(openCenter)
    setTouched(false)

    const id = window.setTimeout(() => {
      if (!mapNodeRef.current || mapRef.current) return
      const map = L.map(mapNodeRef.current, {
        center: openCenter,
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
      })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map)

      const marker = L.marker(openCenter, { draggable: true }).addTo(map)
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLatLng()
        setCoords([lat, lng])
        setTouched(true)
      })
      map.on('click', (event) => {
        marker.setLatLng(event.latlng)
        setCoords([event.latlng.lat, event.latlng.lng])
        setTouched(true)
      })

      mapRef.current = map
      markerRef.current = marker
      window.setTimeout(() => map.invalidateSize(), 80)
    }, 40)

    return () => {
      window.clearTimeout(id)
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        markerRef.current = null
      }
    }
  }, [open, initialCenter])

  function confirm() {
    if (!touched) return
    onConfirm?.({ lat: coords[0], lng: coords[1] })
    onClose?.()
  }

  return (
    <BottomSheet open={open} title={title} onClose={onClose} className="map-pin-sheet">
      <div ref={mapNodeRef} className="map-pin-canvas" aria-label="Map pin picker" />
      <p className="caption map-pin-hint">Move the pin to the exact spot</p>
      <button
        type="button"
        className="btn btn-primary map-pin-confirm"
        onClick={confirm}
        disabled={!touched}
      >
        Confirm location
      </button>
    </BottomSheet>
  )
}

export default MapPinSheet
