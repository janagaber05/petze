import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  BackIcon,
  CheckIcon,
  CloseIcon,
  HeartIcon,
  PhoneIcon,
  PinIcon,
  ShareIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  fetchPlace,
  fetchPlaceReviews,
  getPlace,
  getPlaceReviews,
  mapsUrl,
  placeQueryKey,
  placeReviewsQueryKey,
  savePlaceLive,
  unsavePlaceLive,
} from '../data/places.js'
import {
  getSavedIds,
  isSaved,
  saveItem,
  subscribeProfile,
  unsaveItem,
} from '../data/profile.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { formatArea } from '../utils/areas.js'
import { shareContent } from '../utils/share.js'
import { formatHours } from '../utils/i18nLabels.js'
import './PlaceDetail.css'

function getSavedSnapshot() {
  return getSavedIds()
}

function useSwipeGallery() {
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

function Stars({ value }) {
  const { t } = useLocale()
  return (
    <span className="pd-stars" aria-label={t('placeDetail.starsOutOf', { value })}>
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className={i < value ? 'on' : ''}>
          <StarIcon />
        </span>
      ))}
    </span>
  )
}

function PlaceDetail() {
  const { placeId } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const loc = useLocale()
  const { t, tOr, locale } = loc
  const live = useLiveBackend()
  const placeQuery = useQuery({
    queryKey: placeQueryKey(placeId),
    queryFn: () => fetchPlace(placeId, { locale }),
    enabled: live && Boolean(placeId),
  })
  const reviewsQuery = useQuery({
    queryKey: placeReviewsQueryKey(placeId),
    queryFn: () => fetchPlaceReviews(placeId),
    enabled: live && Boolean(placeId),
  })
  const place = live ? placeQuery.data : getPlace(placeId)
  const savedIds = useSyncExternalStore(subscribeProfile, getSavedSnapshot, getSavedSnapshot)
  const [loading, setLoading] = useState(true)
  const [hoursOpen, setHoursOpen] = useState(false)
  const [showAllReviews, setShowAllReviews] = useState(false)
  const [toast, setToast] = useState('')
  const gallery = useSwipeGallery()

  useEffect(() => {
    setHoursOpen(false)
    setShowAllReviews(false)
    if (live) {
      setLoading(placeQuery.isLoading)
      return undefined
    }
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 350)
    return () => window.clearTimeout(timer)
  }, [placeId, live, placeQuery.isLoading])

  if (!place && !loading && !(live && placeQuery.isLoading)) {
    return <Navigate to="/places" replace />
  }

  if (loading || !place) {
    return (
      <div className="pd-page pd-loading" aria-busy="true" aria-label={t('placeDetail.loading')}>
        <div className="pd-cover skeleton" />
        <div className="pd-info card">
          <div className="skeleton pd-skel-title" />
          <div className="skeleton pd-skel-line" />
          <div className="skeleton pd-skel-line short" />
        </div>
      </div>
    )
  }

  const saved = isSaved('places', place.id) || savedIds.places.includes(place.id)
  const reviews = live ? reviewsQuery.data || [] : getPlaceReviews(place.id)
  const preview = showAllReviews ? reviews : reviews.slice(0, 2)
  const today = place.hours.find((row) => row.isToday) || place.hours[0]
  const directions = mapsUrl(place)

  const policyRows = [
    {
      label: place.policy.indoor ? t('places.policy.indoor') : t('places.policy.noIndoor'),
      ok: place.policy.indoor,
    },
    {
      label: place.policy.outdoor ? t('places.policy.outdoor') : t('places.policy.noOutdoor'),
      ok: place.policy.outdoor,
    },
    {
      label: place.policy.cats ? t('places.policy.catsWelcome') : t('places.policy.catsNotAllowed'),
      ok: place.policy.cats,
    },
    {
      label: place.policy.leashRequired
        ? t('places.policy.leashRequired')
        : t('places.policy.leashOptional'),
      ok: place.policy.leashRequired,
    },
  ]

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/places')
  }

  function toggleSave() {
    if (saved) {
      unsaveItem('places', place.id)
      if (live) unsavePlaceLive(place.id).catch(() => {})
      setToast(t('common.removedSaved'))
    } else {
      saveItem('places', place.id)
      if (live) savePlaceLive(place.id).catch(() => {})
      setToast(t('common.saved'))
    }
    window.setTimeout(() => setToast(''), 1800)
  }

  async function sharePlace() {
    const result = await shareContent({ title: place.name, text: t('placeDetail.shareText', { name: place.name }), url: window.location.href })
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  return (
    <div className="pd-page">
      {toast ? (
        <div className="pd-toast" role="status">
          {toast}
        </div>
      ) : null}

      <section className="pd-cover" aria-label={t('placeDetail.photos')}>
        <div className="pd-gallery-track" ref={gallery.trackRef} {...gallery.handlers}>
          {place.photos.map((src, i) => (
            <div className="pd-gallery-slide" key={`${src}-${i}`}>
              <img src={src} alt="" />
            </div>
          ))}
        </div>
        <div className="pd-cover-fade" aria-hidden="true" />
        <div className="pd-cover-top">
          <button type="button" className="icon-button glass-btn" aria-label={t('placeDetail.goBack')} onClick={goBack}>
            <BackIcon />
          </button>
          <div className="pd-cover-actions">
            <button type="button" className="icon-button glass-btn" aria-label={t('common.share')} onClick={sharePlace}>
              <ShareIcon />
            </button>
            <button
              type="button"
              className={`icon-button glass-btn${saved ? ' on' : ''}`}
              aria-label={saved ? t('placeDetail.unsave') : t('placeDetail.save')}
              aria-pressed={saved}
              onClick={toggleSave}
            >
              <HeartIcon filled={saved} />
            </button>
          </div>
        </div>
        <span className="pd-counter">
          {gallery.index + 1}/{place.photos.length}
        </span>
      </section>

      <section className="pd-info card">
        <div className="pd-info-head">
          <h1>
            {place.name}
            {place.verified ? (
              <span className="verified" aria-label={t('places.verifiedBy')}>
                <VerifiedIcon />
              </span>
            ) : null}
          </h1>
          <p className="caption">
            {tOr(`places.cat.${place.categoryLabel}`, place.categoryLabel)} · {formatArea(place.area, locale, tOr)}
          </p>
        </div>
        <p className="pd-meta">
          <span>
            <StarIcon /> {t('placeDetail.reviewsCount', { rating: place.rating, count: place.reviews })}
          </span>
          <span>· {place.distanceKm} {t('common.km')}</span>
          {place.openNow ? <span className="pd-open">· {t('status.openNow')}</span> : null}
        </p>
        {!place.verified ? (
          <p className="caption pd-unverified">{t('placeDetail.notConfirmed')}</p>
        ) : (
          <p className="caption pd-verified-note">{t('placeDetail.confirmed')}</p>
        )}
      </section>

      <div className="pd-quick">
        <a className="pd-quick-btn call" href={`tel:${place.phone}`}>
          <span className="pd-quick-icon">
            <PhoneIcon />
          </span>
          <span>{t('common.call')}</span>
        </a>
        <a className="pd-quick-btn dir" href={directions} target="_blank" rel="noreferrer">
          <span className="pd-quick-icon">
            <PinIcon />
          </span>
          <span>{t('placeDetail.directions')}</span>
        </a>
        <button type="button" className="pd-quick-btn share" onClick={sharePlace}>
          <span className="pd-quick-icon">
            <ShareIcon />
          </span>
          <span>{t('common.share')}</span>
        </button>
        <button type="button" className="pd-quick-btn save" onClick={toggleSave}>
          <span className="pd-quick-icon">
            <HeartIcon filled={saved} />
          </span>
          <span>{saved ? t('common.saved') : t('common.save')}</span>
        </button>
      </div>

      <div className="pd-body">
        <section className="pd-section">
          <h2>{t('placeDetail.petPolicy')}</h2>
          <div className="card pd-policy">
            <ul className="pd-policy-list">
              {policyRows.map((row) => (
                <li key={row.label} className={row.ok ? 'ok' : 'no'}>
                  <span className="pd-policy-icon" aria-hidden="true">
                    {row.ok ? <CheckIcon /> : <CloseIcon />}
                  </span>
                  <span>{row.label}</span>
                </li>
              ))}
            </ul>
            <div className="pd-policy-sizes">
              <span className="label">{t('placeDetail.dogSizes')}</span>
              <div className="pd-chip-row">
                {place.policy.sizes.map((size) => (
                  <span key={size} className="chip chip-neutral">
                    {tOr(`places.size.${size.toLowerCase()}`, size)}
                  </span>
                ))}
              </div>
            </div>
            {place.policy.notes ? <p className="caption pd-policy-notes">{place.policy.notes}</p> : null}
          </div>
        </section>

        <section className="pd-section">
          <h2>{t('placeDetail.amenities')}</h2>
          <div className="pd-chip-row">
            {place.amenities.map((item) => (
              <span key={item} className="chip chip-info">
                {tOr(`amenity.${item}`, item)}
              </span>
            ))}
          </div>
        </section>

        {place.about ? (
          <section className="pd-section">
            <h2>{t('placeDetail.about')}</h2>
            <p className="pd-about">{place.about}</p>
          </section>
        ) : null}

        <section className="pd-section">
          <h2>{t('placeDetail.openingHours')}</h2>
          <div className="card pd-hours">
            <div className="pd-hours-today">
              <strong>{tOr(`placeDetail.day.${today.day}`, today.day)}</strong>
              <span>{formatHours(today.hours, loc)}</span>
              {place.openNow ? <span className="chip chip-success">{t('status.openNow')}</span> : null}
            </div>
            {hoursOpen ? (
              <ul className="pd-hours-week">
                {place.hours.map((row) => (
                  <li key={row.day} className={row.isToday ? 'today' : ''}>
                    <span>{tOr(`placeDetail.day.${row.day}`, row.day)}</span>
                    <span>{formatHours(row.hours, loc)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <button type="button" className="text-link" onClick={() => setHoursOpen((v) => !v)}>
              {hoursOpen ? t('placeDetail.hideWeek') : t('placeDetail.seeWeek')}
            </button>
          </div>
        </section>

        <section className="pd-section">
          <h2>{t('placeDetail.location')}</h2>
          <a
            className="card pd-map-card"
            href={directions}
            target="_blank"
            rel="noreferrer"
            aria-label={t('placeDetail.openMaps')}
          >
            <img src={place.photo} alt="" className="pd-map-art" />
            <span className="pd-map-pin" aria-hidden="true">
              <PinIcon />
            </span>
          </a>
          <a className="pd-address" href={directions} target="_blank" rel="noreferrer">
            {place.address}
          </a>
        </section>

        <section className="pd-section">
          <div className="pd-section-head">
            <h2>{t('placeDetail.reviews')}</h2>
            <Link to={`/places/${place.id}/reviews`} className="text-link">
              {t('placeDetail.writeReview')}
            </Link>
          </div>
          <div className="pd-reviews">
            {preview.map((review) => (
              <article key={review.id} className="card pd-review">
                <div className="pd-review-top">
                  <img src={review.avatar} alt="" />
                  <div>
                    <strong>{review.name}</strong>
                    <Stars value={review.rating} />
                  </div>
                  <span className="caption">{review.date}</span>
                </div>
                {review.text ? <p>{review.text}</p> : null}
                {review.photos?.length ? (
                  <div className="pd-review-photos">
                    {review.photos.map((src) => (
                      <img key={src} src={src} alt="" />
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          {reviews.length > 2 && !showAllReviews ? (
            <button
              type="button"
              className="btn btn-secondary pd-see-all"
              onClick={() => setShowAllReviews(true)}
            >
              {t('placeDetail.seeAllReviews')}
            </button>
          ) : null}
        </section>
      </div>

      <div className="pd-bar">
        <a
          className="icon-button pd-bar-dir"
          href={directions}
          target="_blank"
          rel="noreferrer"
          aria-label={t('placeDetail.directions')}
        >
          <PinIcon />
        </a>
        <a className="btn btn-primary pd-bar-cta" href={`tel:${place.phone}`}>
          {t('common.call')}
        </a>
      </div>
    </div>
  )
}

export default PlaceDetail
