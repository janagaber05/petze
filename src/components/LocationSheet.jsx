import { useMemo, useSyncExternalStore } from 'react'
import BottomSheet from './BottomSheet.jsx'
import { CheckIcon, PinIcon } from './Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAddresses } from '../data/profile.js'
import { cairoGizaAreas, getSelectedArea, setSelectedArea, subscribeLocation } from '../data/location.js'
import { formatArea } from '../utils/areas.js'
import './LocationSheet.css'

function LocationSheet({ open, onClose, onSelect }) {
  const { t, tOr, locale } = useLocale()
  const selected = useSyncExternalStore(subscribeLocation, getSelectedArea, getSelectedArea)
  const addresses = useMemo(() => getAddresses(), [open])

  function choose(area) {
    setSelectedArea(area)
    onSelect?.(area)
    onClose?.()
  }

  return (
    <BottomSheet open={open} title={t('location.title')} onClose={onClose} className="location-sheet">
      <button type="button" className="location-current" onClick={() => choose('Current location')}>
        <span className="location-current-icon" aria-hidden="true">
          <PinIcon />
        </span>
        <span>
          <strong>{t('location.useCurrent')}</strong>
          <span className="caption">{t('location.detect')}</span>
        </span>
      </button>

      {addresses.length ? (
        <section className="location-section">
          <h3>{t('location.saved')}</h3>
          <div className="location-list">
            {addresses.map((addr) => {
              const label = addr.area || addr.label
              const on = selected === label || selected === addr.label
              return (
                <button
                  key={addr.id}
                  type="button"
                  className={`location-row${on ? ' on' : ''}`}
                  onClick={() => choose(label)}
                >
                  <span>
                    <strong>{tOr(`addrLabel.${addr.label}`, addr.label)}</strong>
                    <span className="caption">
                      {[formatArea(addr.area, locale, tOr), addr.street].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {on ? <CheckIcon /> : null}
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      <section className="location-section">
        <h3>{t('location.cairoGiza')}</h3>
        <div className="location-list">
          {cairoGizaAreas.map((area) => {
            const on = selected === area
            return (
              <button
                key={area}
                type="button"
                className={`location-row${on ? ' on' : ''}`}
                onClick={() => choose(area)}
              >
                <span>
                  <strong>{formatArea(area, locale, tOr)}</strong>
                </span>
                {on ? <CheckIcon /> : null}
              </button>
            )
          })}
        </div>
      </section>
    </BottomSheet>
  )
}

export default LocationSheet
