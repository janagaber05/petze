import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  CheckIcon,
  HeartIcon,
  MoreIcon,
  PhoneIcon,
  PinIcon,
  ShareIcon,
  ShieldCheckIcon,
  StarIcon,
  VerifiedIcon,
  WhatsAppIcon,
} from '../components/Icons.jsx'
import {
  fetchProviderProfile,
  getProviderProfile,
  providerProfileQueryKey,
} from '../data/providerProfiles.js'
import {
  getProviderPanelRevision,
  subscribeProviderPanel,
  trackProviderEvent,
} from '../data/providerPanel.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { formatArea } from '../utils/areas.js'
import { shareContent } from '../utils/share.js'
import './ProviderProfile.css'

const TABS = [
  { id: 'about', label: 'About' },
  { id: 'services', label: 'Services' },
  { id: 'reviews', label: 'Reviews' },
]

function useSwipeGallery(count) {
  const trackRef = useRef(null)
  const [index, setIndex] = useState(0)

  function syncIndex() {
    const node = trackRef.current
    if (!node) return
    const width = node.clientWidth || 1
    setIndex(Math.round(node.scrollLeft / width))
  }

  return {
    trackRef,
    index,
    handlers: { onScroll: syncIndex },
  }
}

function ProviderSkeleton() {
  return (
    <div className="pp-page pp-loading" aria-busy="true" aria-label="Loading provider">
      <div className="pp-cover skeleton" />
      <div className="pp-info card">
        <div className="pp-logo skeleton" />
        <div className="skeleton pp-skel-title" />
        <div className="skeleton pp-skel-line" />
        <div className="skeleton pp-skel-line short" />
      </div>
      <div className="pp-body">
        <div className="skeleton pp-skel-row" />
        <div className="skeleton pp-skel-tabs" />
        <div className="skeleton pp-skel-block" />
        <div className="skeleton pp-skel-block" />
      </div>
    </div>
  )
}

function Stars({ value, max = 5 }) {
  return (
    <span className="pp-stars" aria-label={`${value} out of ${max} stars`}>
      {Array.from({ length: max }).map((_, i) => (
        <span key={i} className={i < value ? 'on' : ''}>
          <StarIcon />
        </span>
      ))}
    </span>
  )
}

function ListingCard({ listing }) {
  const { locale, tOr } = useLocale()
  const [saved, setSaved] = useState(false)
  return (
    <article className="card market-card pp-listing-card">
      <Link
        to={`/marketplace/${listing.id}`}
        className="market-card-link"
        aria-label={`Open ${listing.name}`}
      />
      <div className="market-photo">
        <img src={listing.photo} alt="" />
        <span className={`chip chip-${listing.tone}`}>{listing.badge}</span>
        <button
          type="button"
          className={saved ? 'heart on' : 'heart'}
          aria-label={`Save ${listing.name}`}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setSaved((v) => !v)
          }}
        >
          <HeartIcon filled={saved} />
        </button>
      </div>
      <div className="market-card-body">
        <h3>{listing.name}</h3>
        <p className="caption">{listing.detail}</p>
        <p className="price">{listing.price}</p>
        <p className="where">
          <PinIcon />
          {formatArea(listing.place, locale, tOr)} · {listing.ago}
        </p>
        <div className="seller">
          <img src={listing.sellerPhoto} alt="" />
          <span>{listing.seller}</span>
          {listing.verified ? (
            <span className="seller-verified" aria-label="Verified">
              <VerifiedIcon />
            </span>
          ) : null}
        </div>
      </div>
    </article>
  )
}

function ProviderProfile() {
  const { providerId } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const profileQuery = useQuery({
    queryKey: providerProfileQueryKey(providerId),
    queryFn: () => fetchProviderProfile(providerId, locale),
    enabled: live && Boolean(providerId),
  })
  const profile = live ? profileQuery.data : getProviderProfile(providerId)

  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState(false)
  const [tab, setTab] = useState('about')
  const [tabsStuck, setTabsStuck] = useState(false)
  const [hoursOpen, setHoursOpen] = useState(false)
  const [descExpanded, setDescExpanded] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reviewFilter, setReviewFilter] = useState('all')

  const tabsSentinel = useRef(null)
  const gallery = useSwipeGallery(profile?.gallery?.length || 0)

  useEffect(() => {
    setLoading(true)
    setTab('about')
    setHoursOpen(false)
    setDescExpanded(false)
    setSaved(false)
    setReviewFilter('all')
    if (providerId) trackProviderEvent(providerId, 'view')
    if (live) {
      setLoading(Boolean(profileQuery.isLoading && !profileQuery.data))
      return undefined
    }
    const timer = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(timer)
  }, [providerId, live, profileQuery.isLoading, profileQuery.data])

  useEffect(() => {
    if (!tabsSentinel.current || loading) return undefined
    const observer = new IntersectionObserver(
      ([entry]) => setTabsStuck(!entry.isIntersecting),
      { threshold: 0 },
    )
    observer.observe(tabsSentinel.current)
    return () => observer.disconnect()
  }, [loading, providerId])

  const filteredReviews = useMemo(() => {
    if (!profile) return []
    let list = profile.reviews
    if (reviewFilter === 'photos') list = list.filter((r) => r.photos.length)
    if (reviewFilter === '5') list = list.filter((r) => r.rating === 5)
    if (reviewFilter === 'recent') list = [...list]
    return list
  }, [profile, reviewFilter])

  if (!profile && !loading) {
    return <Navigate to="/services" replace />
  }

  if (loading || !profile) {
    return <ProviderSkeleton />
  }

  const closed = Boolean(profile.statusPill.closed)
  const descLong = profile.description.length > 160
  const descText =
    descExpanded || !descLong
      ? profile.description
      : `${profile.description.slice(0, 150).trim()}…`

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/services')
  }

  async function shareProvider() {
    const result = await shareContent({ title: profile.name, text: `${profile.name} on Petze`, url: window.location.href })
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(profile.address)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* ignore */
    }
  }

  const totalReviews = Object.values(profile.ratingBreakdown).reduce((a, b) => a + b, 0)

  return (
    <div className="pp-page">
      <section className="pp-cover" aria-label="Photos">
        <div className="pp-gallery-track" ref={gallery.trackRef} {...gallery.handlers}>
          {profile.gallery.map((src, i) => (
            <div className="pp-gallery-slide" key={`${src}-${i}`}>
              <img src={src} alt="" />
            </div>
          ))}
        </div>
        <div className="pp-cover-fade" aria-hidden="true" />
        <div className="pp-cover-top">
          <button type="button" className="icon-button glass-btn" aria-label="Go back" onClick={goBack}>
            <BackIcon />
          </button>
          <div className="pp-cover-actions">
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label="More options"
              onClick={() => setReportOpen(true)}
            >
              <MoreIcon />
            </button>
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label="Share"
              onClick={shareProvider}
            >
              <ShareIcon />
            </button>
            <button
              type="button"
              className={`icon-button glass-btn${saved ? ' on' : ''}`}
              aria-label={saved ? 'Unsave' : 'Save'}
              aria-pressed={saved}
              onClick={() => setSaved((v) => !v)}
            >
              <HeartIcon filled={saved} />
            </button>
          </div>
        </div>
        <span className="glass-chip pp-counter">
          {gallery.index + 1}/{profile.gallery.length}
        </span>
      </section>

      <section className="pp-info card">
        <img src={profile.logo} alt="" className="pp-logo" />
        <div className="pp-info-head">
          <h1>
            {profile.name}
            {profile.verified ? (
              <span className="verified" aria-label="Verified">
                <VerifiedIcon />
              </span>
            ) : null}
          </h1>
          <p className="caption">
            {profile.typeLabel} · {profile.specialty}
          </p>
        </div>

        <p className="pp-meta">
          <span>
            <StarIcon /> {profile.rating} ({profile.reviewCount} reviews)
          </span>
          <span>· {profile.distanceKm} km</span>
          <span>· {formatArea(profile.place, locale, tOr)}</span>
        </p>

        <span className={`chip pp-status ${profile.statusPill.tone}`}>
          {profile.statusPill.label}
        </span>

        {!profile.verified ? (
          <p className="caption pp-unverified">Not yet verified by Petze</p>
        ) : null}

        <div className="pp-tags">
          {profile.tags.map((tag) => (
            <span key={tag} className="chip chip-neutral">
              {tag}
            </span>
          ))}
        </div>
      </section>

      <div className="pp-quick">
        <a
          className="pp-quick-btn call"
          href={`tel:${profile.phone}`}
          onClick={() => trackProviderEvent(profile.id, 'call')}
        >
          <span className="pp-quick-icon">
            <PhoneIcon />
          </span>
          <span>Call</span>
        </a>
        <a
          className="pp-quick-btn wa"
          href={profile.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => trackProviderEvent(profile.id, 'whatsapp')}
        >
          <span className="pp-quick-icon">
            <WhatsAppIcon />
          </span>
          <span>WhatsApp</span>
        </a>
        <a
          className="pp-quick-btn dir"
          href={profile.mapsUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => trackProviderEvent(profile.id, 'directions')}
        >
          <span className="pp-quick-icon">
            <PinIcon />
          </span>
          <span>Directions</span>
        </a>
        <button type="button" className="pp-quick-btn share" onClick={shareProvider}>
          <span className="pp-quick-icon">
            <ShareIcon />
          </span>
          <span>Share</span>
        </button>
      </div>

      <div className="pp-body">
        <div className="pp-tabs-sentinel" ref={tabsSentinel} />
        <div className={`pp-tabs-wrap${tabsStuck ? ' stuck' : ''}`}>
          <div className="segment pp-tabs" role="tablist" aria-label="Provider sections">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={tab === item.id ? 'on' : ''}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'about' ? (
          <AboutTab
            profile={profile}
            descText={descText}
            descLong={descLong}
            descExpanded={descExpanded}
            onToggleDesc={() => setDescExpanded((v) => !v)}
            hoursOpen={hoursOpen}
            onToggleHours={() => setHoursOpen((v) => !v)}
            copied={copied}
            onCopyAddress={copyAddress}
          />
        ) : null}

        {tab === 'services' ? <ServicesTab profile={profile} /> : null}

        {tab === 'reviews' ? (
          <ReviewsTab
            profile={profile}
            totalReviews={totalReviews}
            reviewFilter={reviewFilter}
            setReviewFilter={setReviewFilter}
            filteredReviews={filteredReviews}
            onWrite={() => navigate(`/services/${profile.id}/reviews`)}
          />
        ) : null}
      </div>

      <div className="pp-bar">
        <a
          className="icon-button pp-bar-wa"
          href={profile.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp ${profile.name}`}
          onClick={() => trackProviderEvent(profile.id, 'whatsapp')}
        >
          <WhatsAppIcon />
        </a>
        {closed ? (
          <span className="btn btn-secondary pp-bar-cta">
            Closed · Opens {profile.statusPill.opensLabel || 'soon'}
          </span>
        ) : (
          <a
            className="btn btn-primary pp-bar-cta"
            href={`tel:${profile.phone}`}
            onClick={() => trackProviderEvent(profile.id, 'call')}
          >
            Call now
          </a>
        )}
      </div>

      <BottomSheet open={reportOpen} title="More" onClose={() => setReportOpen(false)}>
        <button
          type="button"
          className="sheet-action danger"
          onClick={() => {
            setReportOpen(false)
            navigate(`/services/${profile.id}/report`)
          }}
        >
          Report
        </button>
      </BottomSheet>
    </div>
  )
}

function AboutTab({
  profile,
  descText,
  descLong,
  descExpanded,
  onToggleDesc,
  hoursOpen,
  onToggleHours,
  copied,
  onCopyAddress,
}) {
  const today = profile.hours.week.find((d) => d.isToday) || profile.hours.week[0]
  const showTeam = profile.team.length > 0

  return (
    <div className="pp-tab-panel">
      <section className="pp-section">
        <h2>About</h2>
        <p className="pp-desc">{descText}</p>
        {descLong ? (
          <button type="button" className="text-link" onClick={onToggleDesc}>
            {descExpanded ? 'Show less' : 'Read more'}
          </button>
        ) : null}
      </section>

      <section className="pp-section">
        <h2>Opening hours</h2>
        <div className="card pp-hours">
          <a
            className="pp-hours-today"
            href={profile.mapsUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackProviderEvent(profile.id, 'directions')}
          >
            <strong>{today.day}</strong>
            <span>{today.hours}</span>
            <span className="chip chip-info">Today</span>
          </a>
          {hoursOpen ? (
            <ul className="pp-hours-week">
              {profile.hours.week.map((row) => (
                <li key={row.day} className={row.isToday ? 'today' : ''}>
                  <span>{row.day}</span>
                  <span>{row.hours}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <button type="button" className="text-link" onClick={onToggleHours}>
            {hoursOpen ? 'Hide week' : 'See full week'}
          </button>
        </div>
      </section>

      <section className="pp-section">
        <h2>Location</h2>
        <a
          className="card pp-map-card"
          href={profile.mapsUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="Open directions"
          onClick={() => trackProviderEvent(profile.id, 'directions')}
        >
          <img src="/photos/clinic1.jpg" alt="" className="pp-map-art" />
          <span className="pp-map-pin" aria-hidden="true">
            <PinIcon />
          </span>
        </a>
        <a
          className="pp-address"
          href={profile.mapsUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => trackProviderEvent(profile.id, 'directions')}
        >
          {profile.address}
        </a>
        <button type="button" className="text-link pp-copy" onClick={onCopyAddress}>
          {copied ? (
            <>
              <CheckIcon /> Copied
            </>
          ) : (
            'Copy address'
          )}
        </button>
      </section>

      {showTeam ? (
        <section className="pp-section">
          <h2>Team</h2>
          <div className="pp-team">
            {profile.team.map((member) => (
              <article key={member.id} className="card pp-team-card">
                <img src={member.photo} alt="" />
                <strong>{member.name}</strong>
                <span className="caption">{member.role}</span>
                <span className="caption">{member.years} yrs exp</span>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {profile.verified ? (
        <section className="pp-verify card">
          <span className="pp-verify-icon" aria-hidden="true">
            <ShieldCheckIcon />
          </span>
          <div>
            <strong>Verified by Petze</strong>
            <p className="caption">License checked · {profile.verifiedAt}</p>
          </div>
        </section>
      ) : null}
    </div>
  )
}

function ServicesTab({ profile }) {
  const category = profile.category

  return (
    <div className="pp-tab-panel">
      {category === 'vets' ? (
        <section className="pp-section">
          <h2>Pets treated</h2>
          <div className="pp-chip-row">
            {profile.petsTreated.map((pet) => (
              <span key={pet} className="chip chip-neutral">
                {pet}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {category === 'shelters' ? (
        <section className="pp-section">
          <h2>Pets for adoption</h2>
          <div className="pp-adopt-grid">
            {profile.adoptionListings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>
      ) : null}

      {profile.serviceGroups.map((group) => (
        <section className="pp-section" key={group.id}>
          <h2>{group.title}</h2>
          <div className="pp-service-list">
            {group.items.map((item) => (
              <article key={item.name} className="card pp-service-row">
                {item.photo ? <img src={item.photo} alt="" className="pp-service-photo" /> : null}
                <div className="pp-service-copy">
                  <strong>{item.name}</strong>
                  <p className="caption">{item.description}</p>
                  {item.duration ? <p className="caption">{item.duration}</p> : null}
                  {item.formats ? (
                    <div className="pp-chip-row tight">
                      {item.formats.map((f) => (
                        <span key={f} className="chip chip-neutral">
                          {f}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {item.contact ? <p className="caption">{item.contact}</p> : null}
                </div>
                {item.fromEgp != null ? (
                  <span className="pp-service-price">From {item.fromEgp} EGP</span>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ))}

      {category === 'groomers' && profile.beforeAfter.length ? (
        <section className="pp-section">
          <h2>Before & after</h2>
          <div className="pp-ba-grid">
            {profile.beforeAfter.map((pair) => (
              <div key={pair.id} className="pp-ba-pair">
                <img src={pair.before} alt="" />
                <img src={pair.after} alt="" />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {category === 'boarding' ? (
        <>
          {profile.included.length ? (
            <section className="pp-section">
              <h2>What&apos;s included</h2>
              <div className="pp-chip-row">
                {profile.included.map((chip) => (
                  <span key={chip} className="chip chip-success">
                    {chip}
                  </span>
                ))}
              </div>
            </section>
          ) : null}
          {profile.requirements.length ? (
            <section className="pp-section">
              <h2>Requirements</h2>
              <ul className="pp-req-list">
                {profile.requirements.map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {category === 'training' && profile.certifications.length ? (
        <section className="pp-section">
          <h2>Certifications</h2>
          <div className="pp-chip-row">
            {profile.certifications.map((badge) => (
              <span key={badge} className="chip chip-info">
                {badge}
              </span>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function ReviewsTab({
  profile,
  totalReviews,
  reviewFilter,
  setReviewFilter,
  filteredReviews,
  onWrite,
}) {
  const { t } = useLocale()
  const filters = [
    { id: 'all', label: 'All' },
    { id: 'photos', label: 'With photos' },
    { id: '5', label: '5★' },
    { id: 'recent', label: 'Recent' },
  ]

  return (
    <div className="pp-tab-panel">
      <section className="card pp-rating-summary">
        <div className="pp-rating-big">
          <strong>{profile.rating}</strong>
          <Stars value={Math.round(profile.rating)} />
          <span className="caption">{totalReviews} reviews</span>
        </div>
        <div className="pp-bars">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = profile.ratingBreakdown[star] || 0
            const pct = totalReviews ? Math.round((count / totalReviews) * 100) : 0
            return (
              <div key={star} className="pp-bar-row">
                <span>{star}</span>
                <span className="pp-bar-track">
                  <span className="pp-bar-fill" style={{ width: `${pct}%` }} />
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <div className="pp-chip-row scroll">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip${reviewFilter === item.id ? ' on' : ''}`}
            onClick={() => setReviewFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="pp-review-list">
        {filteredReviews.map((review) => (
          <article key={review.id} className="card pp-review">
            <header className="pp-review-head">
              <img src={review.avatar} alt="" />
              <div>
                <strong>{review.name}</strong>
                <span className="chip chip-neutral">{review.pet}</span>
              </div>
              <span className="caption">{review.date}</span>
            </header>
            <div className="pp-review-stars">
              <Stars value={review.rating} />
            </div>
            <p>{review.text}</p>
            {review.photos.length ? (
              <div className="pp-review-photos">
                {review.photos.map((src) => (
                  <img key={src} src={src} alt="" />
                ))}
              </div>
            ) : null}
            {review.reply ? (
              <div className="pp-review-reply">
                <strong>
                  {t('provider.reviews.replyFrom', {
                    name: review.replyFrom || profile.name,
                  })}
                </strong>
                <p>{review.reply}</p>
              </div>
            ) : null}
          </article>
        ))}
      </div>

      <button type="button" className="btn btn-ghost pp-write-review" onClick={onWrite}>
        Write a review
      </button>
    </div>
  )
}

export default ProviderProfile
