import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import BottomSheet from './BottomSheet.jsx'
import './MapPinSheet.css'

const DEFAULT_CENTER = [29.9602, 31.2738]

function MapPinSheet({
  open,
  onClose,
  onConfirm,
  title = 'Drop a pin',
  initialCenter = DEFAULT_CENTER,
}) {
  const mapNodeRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const [coords, setCoords] = useState(initialCenter)

  useEffect(() => {
    if (!open) return undefined
    setCoords(initialCenter)

    const id = window.setTimeout(() => {
      if (!mapNodeRef.current || mapRef.current) return
      const map = L.map(mapNodeRef.current, {
        center: initialCenter,
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
      })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map)

      const marker = L.marker(initialCenter, { draggable: true }).addTo(map)
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLatLng()
        setCoords([lat, lng])
      })
      map.on('click', (event) => {
        marker.setLatLng(event.latlng)
        setCoords([event.latlng.lat, event.latlng.lng])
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
    onConfirm?.({ lat: coords[0], lng: coords[1] })
    onClose?.()
  }

  return (
    <BottomSheet open={open} title={title} onClose={onClose} className="map-pin-sheet">
      <div ref={mapNodeRef} className="map-pin-canvas" aria-label="Map pin picker" />
      <p className="caption map-pin-hint">Drag the pin or tap the map to adjust</p>
      <button type="button" className="btn btn-primary map-pin-confirm" onClick={confirm}>
        Confirm location
      </button>
    </BottomSheet>
  )
}

export default MapPinSheet
