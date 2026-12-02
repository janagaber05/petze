import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import MapPinSheet, { mapCenterFromCity } from '../components/MapPinSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getProfile } from '../data/profile.js'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import { getAuthState } from '../services/auth.service.js'
import { myStrayReportsQueryKey } from '../data/strayPartners.js'
import {
  ArrowRightIcon,
  InfoIcon,
  PhoneIcon,
  PinIcon,
  RescuePawIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  fetchSosOpenVets,
  getProviderPanelRevision,
  getSosOpenVets,
  resolveSosLocation,
  SOS_MAP_SEED,
  sosVetsQueryKey,
  subscribeProviderPanel,
  trackProviderEvent,
} from '../data/providerPanel.js'
import './Sos.css'

const guides = [
  {
    id: 'choking',
    time: 2,
    photo: '/photos/max.jpg',
    tone: 'photo',
  },
  {
    id: 'heatstroke',
    time: 2,
    photo: null,
    tone: 'navy',
  },
  {
    id: 'poisoning',
    time: 2,
    photo: '/photos/mix.jpg',
    tone: 'photo',
  },
]

function Sos() {
  const navigate = useNavigate()
  const { t, locale } = useLocale()
  const live = useLiveBackend()
  const [infoOpen, setInfoOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [locStatus, setLocStatus] = useState(live ? 'pending' : 'mock')
  const [coords, setCoords] = useState(null)
  const [locSource, setLocSource] = useState(null) // 'gps' | 'pin'
  const [areaLabel, setAreaLabel] = useState('')
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)

  useEffect(() => {
    if (!live) return undefined
    let cancelled = false
    setLocStatus('pending')
    resolveSosLocation().then((loc) => {
      if (cancelled) return
      if (loc.source === 'gps' && loc.lat != null && loc.lng != null) {
        setCoords({ lat: loc.lat, lng: loc.lng })
        setLocSource('gps')
        setAreaLabel('')
        setLocStatus('ready')
      } else {
        setCoords(null)
        setLocSource(null)
        setLocStatus('none')
      }
    })
    return () => {
      cancelled = true
    }
  }, [live])

  useEffect(() => {
    if (!live) return undefined
    const uid = getAuthState()?.user?.id
    if (!uid) return undefined
    return subscribeChannel(`sos:reporter:${uid}`, {
      privateChannel: true,
      broadcastEvent: ['INSERT', 'UPDATE'],
      onBroadcast: () => {},
      invalidateKeys: [myStrayReportsQueryKey],
    })
  }, [live])

  const hasCoords = coords?.lat != null && coords?.lng != null
  const sosQuery = useQuery({
    queryKey: sosVetsQueryKey(coords || {}),
    queryFn: () => fetchSosOpenVets({ ...coords, locale }),
    enabled: live && hasCoords,
  })
  const clinics = live ? (hasCoords ? sosQuery.data || [] : []) : getSosOpenVets()

  const locationCaption = useMemo(() => {
    if (!live) return null
    if (locStatus === 'pending') return 'Getting your location…'
    if (locSource === 'gps') return 'Near you'
    if (locSource === 'pin') return areaLabel ? `Near ${areaLabel}` : 'Near your pinned spot'
    return null
  }, [live, locStatus, locSource, areaLabel])

  useEffect(() => {
    clinics.forEach((c) => trackProviderEvent(c.id, 'sosView'))
    // Count SOS impressions when the open list loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinics.length])

  function retryGps() {
    setLocStatus('pending')
    resolveSosLocation().then((loc) => {
      if (loc.source === 'gps' && loc.lat != null && loc.lng != null) {
        setCoords({ lat: loc.lat, lng: loc.lng })
        setLocSource('gps')
        setAreaLabel('')
        setLocStatus('ready')
      } else {
        setLocStatus('none')
      }
    })
  }

  function onPickPin({ lat, lng }) {
    setCoords({ lat, lng })
    setLocSource('pin')
    setAreaLabel('pinned location')
    setLocStatus('ready')
  }

  return (
    <div className="sos">
      <MainHeader
        title={t('sos.title')}
        actions={
          <button
            type="button"
            className="icon-button"
            aria-label={t('sos.infoAria')}
            onClick={() => setInfoOpen(true)}
          >
            <InfoIcon />
          </button>
        }
      />

      <div className="sos-hello">
        <h2>{t('sos.whatsHappening')}</h2>
        <p>{t('sos.helpTap')}</p>
      </div>

      <div className="sos-actions">
        <button
          type="button"
          className="sos-action danger"
          onClick={() => navigate('/services?type=vets&emergency=1')}
        >
          <img src="/photos/husky1.jpg" alt="" />
          <span>
            <strong>{t('sos.petNeedsHelp')}</strong>
            <small>{t('sos.petNeedsHelpSub')}</small>
          </span>
          <span className="sos-go">
            <ArrowRightIcon />
          </span>
        </button>
        <button
          type="button"
          className="sos-action light"
          onClick={() => navigate('/sos/stray')}
        >
          <span className="sos-paw">
            <RescuePawIcon />
          </span>
          <span>
            <strong>{t('sos.foundInjured')}</strong>
            <small>{t('sos.foundInjuredSub')}</small>
          </span>
          <span className="sos-go">
            <ArrowRightIcon />
          </span>
        </button>
      </div>

      <section className="sos-block">
        <div className="block-head">
          <h3>{t('sos.openNear')}</h3>
          <Link to="/services?type=vets" className="text-link">
            {t('common.seeAll')}
          </Link>
        </div>

        {live && locationCaption ? (
          <p className="caption sos-loc-caption" role="status">
            <PinIcon /> {locationCaption}
            {locSource === 'pin' ? (
              <button type="button" className="text-link" onClick={() => setPinOpen(true)}>
                Change
              </button>
            ) : null}
          </p>
        ) : null}

        {live && locStatus === 'none' ? (
          <div className="card sos-loc-prompt" role="status">
            <strong>Turn on location or pick your area</strong>
            <p className="caption">
              We need your real position to list the nearest emergency clinics. GPS was unavailable
              or denied.
            </p>
            <div className="sos-loc-actions">
              <button type="button" className="btn btn-primary" onClick={retryGps}>
                Use my location
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setPinOpen(true)}>
                Pick on map
              </button>
            </div>
          </div>
        ) : null}

        {live && locStatus === 'pending' ? (
          <p className="caption sos-loc-caption">Getting your location…</p>
        ) : null}

        {hasCoords || !live ? (
          <>
            <div className="clinic-list">
              {clinics.map((clinic) => (
                <article className="clinic-row" key={clinic.id}>
                  <Link
                    to={`/services/${clinic.id}`}
                    className="clinic-row-link"
                    aria-label={t('home.openPet', { name: clinic.name })}
                  />
                  <img src={clinic.photo} alt="" />
                  <div className="clinic-copy">
                    <h4>
                      {clinic.name}
                      <span className="verified" aria-label={t('common.verified')}>
                        <VerifiedIcon />
                      </span>
                    </h4>
                    <p>
                      {t(clinic.hours === 'open24' ? 'sos.metaOpen24' : 'sos.metaUntil10', {
                        km: clinic.km,
                      })}
                    </p>
                    <span className="open">{t('common.openNow')}</span>
                  </div>
                  <div className="clinic-actions">
                    <a
                      href={`tel:${clinic.phone}`}
                      className="clinic-btn call"
                      aria-label={t('common.callNamed', { name: clinic.name })}
                      onClick={() => trackProviderEvent(clinic.id, 'call')}
                    >
                      <PhoneIcon />
                    </a>
                    <Link
                      to={`/services/${clinic.id}`}
                      className="clinic-btn map"
                      aria-label={t('home.openProfile', { name: clinic.name })}
                    >
                      <PinIcon />
                    </Link>
                  </div>
                </article>
              ))}
              {live && hasCoords && !sosQuery.isLoading && !clinics.length ? (
                <p className="caption">No emergency clinics found near this location.</p>
              ) : null}
            </div>

            <div className="sos-map">
              <div className="map-art" aria-hidden="true">
                <svg className="map-grid" viewBox="0 0 360 180" preserveAspectRatio="none">
                  <rect width="360" height="180" fill="var(--orange-soft)" />
                  <g stroke="#d8c8b4" strokeWidth="10" fill="none" strokeLinecap="round">
                    <path d="M0 45 H360" />
                    <path d="M0 90 H360" />
                    <path d="M0 135 H360" />
                    <path d="M70 0 V180" />
                    <path d="M150 0 V180" />
                    <path d="M230 0 V180" />
                    <path d="M300 0 V180" />
                  </g>
                  <g stroke="#e8ddd0" strokeWidth="3" fill="none">
                    <path d="M0 45 H360" />
                    <path d="M0 90 H360" />
                    <path d="M0 135 H360" />
                    <path d="M70 0 V180" />
                    <path d="M150 0 V180" />
                    <path d="M230 0 V180" />
                    <path d="M300 0 V180" />
                  </g>
                </svg>
                <span className="dot red a" />
                <span className="dot red b" />
                <span className="dot blue" />
                <span className="dot red c" />
              </div>
              <button
                type="button"
                className="map-btn"
                onClick={() => navigate('/services?type=vets&emergency=1&view=map')}
              >
                <PinIcon />
                {t('common.viewMap')}
              </button>
            </div>
          </>
        ) : null}
      </section>

      <section className="sos-block aid-block">
        <h3>{t('sos.firstAid')}</h3>
        <div className="aid-row">
          {guides.map((guide) => (
            <article
              className={guide.tone === 'navy' ? 'aid-card navy' : 'aid-card'}
              key={guide.id}
            >
              {guide.photo ? <img src={guide.photo} alt="" /> : null}
              <div className="aid-copy">
                <span className="aid-time">{t('sos.minRead', { min: guide.time })}</span>
                <h4>{t(`sos.guide.${guide.id}`)}</h4>
              </div>
            </article>
          ))}
        </div>
      </section>

      <aside className="sos-line">
        <span className="line-icon">
          <PhoneIcon />
        </span>
        <div>
          <strong>{t('sos.line')}</strong>
          <p>{t('sos.lineSub')}</p>
        </div>
        <a className="line-call" href="tel:+201000000000">
          {t('common.call')}
        </a>
      </aside>

      <BottomSheet open={infoOpen} title={t('sos.howTitle')} onClose={() => setInfoOpen(false)}>
        <ol className="sos-info-list">
          <li>
            <strong>{t('sos.step1Title')}</strong> {t('sos.step1Text')}
          </li>
          <li>
            <strong>{t('sos.step2Title')}</strong> {t('sos.step2Text')}
          </li>
          <li>
            <strong>{t('sos.step3Title')}</strong> {t('sos.step3Text')}
          </li>
        </ol>
        <p className="caption sos-info-note">{t('sos.note')}</p>
        <button type="button" className="btn btn-primary" onClick={() => setInfoOpen(false)}>
          {t('common.gotIt')}
        </button>
      </BottomSheet>

      <MapPinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={onPickPin}
        title="Pick your area"
        initialCenter={
          coords
            ? [coords.lat, coords.lng]
            : mapCenterFromCity(getProfile()?.area) || [SOS_MAP_SEED.lat, SOS_MAP_SEED.lng]
        }
      />
    </div>
  )
}

export default Sos
