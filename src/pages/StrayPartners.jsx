import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import ServiceMap from '../components/ServiceMap.jsx'
import {
  CatIcon,
  DogIcon,
  PhoneIcon,
  VerifiedIcon,
  WhatsAppIcon,
} from '../components/Icons.jsx'
import {
  fetchNearestPartners,
  getSortedPartners,
  loadStrayReport,
  nearestPartnersQueryKey,
  summarizeReport,
  toMapItem,
  whatsappUrl,
} from '../data/strayPartners.js'
import { useLiveBackend } from '../lib/env.js'
import SubHeader from '../components/SubHeader.jsx'
import './StrayPartners.css'
import './Services.css'

function StrayPartners() {
  const navigate = useNavigate()
  const location = useLocation()
  const live = useLiveBackend()
  const report = location.state?.report || loadStrayReport()
  const summary = summarizeReport(report)

  const [view, setView] = useState('list')
  const [selectedId, setSelectedId] = useState(null)
  const carouselRef = useRef(null)

  const partnersQuery = useQuery({
    queryKey: nearestPartnersQueryKey({
      animal: report.animal,
      lat: report.lat,
      lng: report.lng,
    }),
    queryFn: () =>
      fetchNearestPartners({
        animal: report.animal || 'other',
        lat: report.lat,
        lng: report.lng,
      }),
    enabled: live,
  })

  const partners = useMemo(
    () => (live ? partnersQuery.data || getSortedPartners({ animal: report.animal }) : getSortedPartners({ animal: report.animal })),
    [report.animal, live, partnersQuery.data],
  )
  const mapItems = useMemo(() => partners.map(toMapItem), [partners])

  useEffect(() => {
    if (!partners.length) {
      setSelectedId(null)
      return
    }
    if (!partners.some((p) => p.id === selectedId)) {
      setSelectedId(partners[0].id)
    }
  }, [partners, selectedId])

  useEffect(() => {
    if (view !== 'map' || !selectedId || !carouselRef.current) return
    const card = carouselRef.current.querySelector(`[data-id="${selectedId}"]`)
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [selectedId, view])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/sos/stray')
  }

  function finish() {
    navigate('/sos/stray/sent', { replace: true, state: { report } })
  }

  return (
    <div className="sp-page">
      <SubHeader
        title="Nearby partners"
        onBack={goBack}
      />

      <article className="card sp-summary">
        <img src={summary.photo} alt="" />
        <div>
          <strong>
            {summary.animalLabel}
            {summary.consciousness ? ` · ${summary.consciousness}` : ''}
          </strong>
          <p className="caption">{summary.condition}</p>
          <p className="caption">{summary.address}</p>
          {summary.canStay ? <span className="chip chip-success">Someone can stay</span> : null}
        </div>
      </article>

      <div className="segment sp-view" role="tablist" aria-label="View mode">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'list'}
          className={view === 'list' ? 'on' : ''}
          onClick={() => setView('list')}
        >
          List
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'map'}
          className={view === 'map' ? 'on' : ''}
          onClick={() => setView('map')}
        >
          Map
        </button>
      </div>

      <p className="sp-hint caption">Open now first · sorted by distance</p>

      {view === 'list' ? (
        <section className="sp-list" aria-label="Rescue partners">
          {partners.map((partner) => (
            <PartnerCard key={partner.id} partner={partner} />
          ))}
        </section>
      ) : (
        <section className="sp-map-wrap" aria-label="Map of partners">
          <ServiceMap
            providers={mapItems}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          <div className="sp-map-carousel" ref={carouselRef}>
            {partners.map((partner) => (
              <div
                key={partner.id}
                data-id={partner.id}
                className={`card sp-map-card${selectedId === partner.id ? ' on' : ''}`}
                onClick={() => setSelectedId(partner.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setSelectedId(partner.id)
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <img src={partner.photo} alt="" />
                <div>
                  <strong>
                    {partner.name}
                    {partner.verified ? (
                      <span className="verified" aria-label="Verified">
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </strong>
                  <p className="caption">
                    {partner.distanceKm} km · {partner.openNow ? 'Open now' : 'Closed'}
                  </p>
                  <div className="sp-map-actions">
                    <a href={`tel:${partner.phone}`} aria-label={`Call ${partner.name}`}>
                      <PhoneIcon />
                    </a>
                    <a
                      href={whatsappUrl(partner)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`WhatsApp ${partner.name}`}
                    >
                      <WhatsAppIcon />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="sp-dock">
        <button type="button" className="btn btn-primary" onClick={finish}>
          Done — I contacted help
        </button>
        <Link to="/sos/stray/sent" state={{ report }} className="text-link sp-skip">
          Continue to tips
        </Link>
      </div>
    </div>
  )
}

function PartnerCard({ partner }) {
  return (
    <article className="card sp-card">
      <div className="sp-card-main">
        <img src={partner.photo} alt="" />
        <div className="sp-card-body">
          <h2>
            {partner.name}
            {partner.verified ? (
              <span className="verified" aria-label="Verified">
                <VerifiedIcon />
              </span>
            ) : null}
          </h2>
          <p className="caption">
            {partner.area} · {partner.distanceKm} km
          </p>
          <div className="sp-meta">
            <span className={`chip ${partner.openNow ? 'chip-success' : 'chip-neutral'}`}>
              {partner.openNow ? 'Open now' : 'Closed'}
            </span>
            {partner.freeIntake ? <span className="chip chip-info">Free intake</span> : null}
            <span className="sp-species" aria-label="Accepts">
              {partner.acceptsDogs ? <DogIcon /> : null}
              {partner.acceptsCats ? <CatIcon /> : null}
            </span>
          </div>
        </div>
      </div>
      <div className="sp-card-actions">
        <a className="sp-act call" href={`tel:${partner.phone}`}>
          <PhoneIcon />
          Call
        </a>
        <a
          className="sp-act wa"
          href={whatsappUrl(partner)}
          target="_blank"
          rel="noreferrer"
        >
          <WhatsAppIcon />
          WhatsApp
        </a>
      </div>
    </article>
  )
}

export default StrayPartners
