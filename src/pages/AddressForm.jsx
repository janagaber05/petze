import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { PinIcon } from '../components/Icons.jsx'
import {
  addressLabels,
  emptyAddressForm,
  getAddress,
  getProfile,
  profileAreas,
  saveAddress,
} from '../data/profile.js'
import MapPinSheet, { mapCenterFromCity } from '../components/MapPinSheet.jsx'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import './AddressForm.css'

function AddressForm() {
  const { locale, tOr } = useLocale()
  const { addressId } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(addressId)
  const existing = isEdit ? getAddress(addressId) : null
  const missing = isEdit && !existing

  const [form, setForm] = useState(() => {
    const current = addressId ? getAddress(addressId) : null
    if (!current) return emptyAddressForm()
    return {
      label: current.label,
      area: current.area,
      street: current.street,
      building: current.building,
      floor: current.floor || '',
      apartment: current.apartment || '',
      landmark: current.landmark || '',
      isDefault: Boolean(current.isDefault),
      mapImage: current.mapImage || '/photos/food-b.jpg',
      lat: current.lat ?? null,
      lng: current.lng ?? null,
      phone: current.phone || '',
      outOfZone: Boolean(current.outOfZone),
    }
  })
  const [error, setError] = useState('')
  const [pinOpen, setPinOpen] = useState(false)

  if (missing) {
    return <Navigate to="/profile/addresses/new" replace />
  }

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile/addresses')
  }

  function update(patch) {
    setForm((prev) => ({ ...prev, ...patch }))
    setError('')
  }

  function submit() {
    if (!form.area.trim() || !form.street.trim() || !form.building.trim()) {
      setError('Add area, street, and building')
      return
    }
    saveAddress(form, isEdit ? addressId : null)
    navigate('/profile/addresses', { replace: true })
  }

  return (
    <div className="af-page">
      <SubHeader
        title={isEdit ? 'Edit address' : 'Add address'}
        onBack={goBack}
      />

      <button type="button" className="card af-map" aria-label="Adjust pin on map" onClick={() => setPinOpen(true)}>
        <img src={form.mapImage || '/photos/food-b.jpg'} alt="" className="af-map-art" />
        <span className="af-map-pin" aria-hidden="true">
          <PinIcon />
        </span>
        <span className="af-map-pill">
          {typeof form.lat === 'number' ? 'Pin set · Tap to adjust' : `Drop a pin · ${form.area || 'Cairo / Giza'}`}
        </span>
      </button>

      <section className="af-form">
        <div className="af-field">
          <span className="label">Label</span>
          <div className="af-chip-row" role="radiogroup" aria-label="Address label">
            {addressLabels.map((label) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={form.label === label}
                className={`chip${form.label === label ? ' on' : ''}`}
                onClick={() => update({ label })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="af-field">
          <span className="label">Area</span>
          <select
            value={form.area}
            onChange={(event) => update({ area: event.target.value })}
            aria-label="Area in Cairo or Giza"
          >
            {profileAreas.map((area) => (
              <option key={area} value={area}>
                {formatArea(area, locale, tOr)}
              </option>
            ))}
          </select>
        </label>

        <label className="af-field">
          <span className="label">Street</span>
          <input
            value={form.street}
            onChange={(event) => update({ street: event.target.value })}
            placeholder="St. 9"
          />
        </label>

        <div className="af-two">
          <label className="af-field">
            <span className="label">Building</span>
            <input
              value={form.building}
              onChange={(event) => update({ building: event.target.value })}
              placeholder="12"
            />
          </label>
          <label className="af-field">
            <span className="label">Floor</span>
            <input
              value={form.floor}
              onChange={(event) => update({ floor: event.target.value })}
              placeholder="4"
            />
          </label>
        </div>

        <div className="af-two">
          <label className="af-field">
            <span className="label">Apartment</span>
            <input
              value={form.apartment}
              onChange={(event) => update({ apartment: event.target.value })}
              placeholder="4"
            />
          </label>
          <label className="af-field">
            <span className="label">Landmark</span>
            <input
              value={form.landmark}
              onChange={(event) => update({ landmark: event.target.value })}
              placeholder="Near the bakery"
            />
          </label>
        </div>

        <div className="af-toggle-row card">
          <div>
            <strong>Set as default</strong>
            <p className="caption">Used first at checkout.</p>
          </div>
          <button
            type="button"
            className={`toggle${form.isDefault ? ' on' : ''}`}
            aria-pressed={form.isDefault}
            aria-label="Set as default"
            onClick={() => update({ isDefault: !form.isDefault })}
          >
            <span className="toggle-knob" />
          </button>
        </div>

        {error ? <p className="af-error">{error}</p> : null}
      </section>

      <div className="af-bar">
        <button type="button" className="btn btn-primary af-save" onClick={submit}>
          {isEdit ? 'Save changes' : 'Save address'}
        </button>
      </div>

      <MapPinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={({ lat, lng }) => update({ lat, lng })}
        title="Drop a pin"
        initialCenter={
          form.lat != null && form.lng != null
            ? [form.lat, form.lng]
            : mapCenterFromCity(form.area || getProfile()?.area) || undefined
        }
      />
    </div>
  )
}

export default AddressForm
