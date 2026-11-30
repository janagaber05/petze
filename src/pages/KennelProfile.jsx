import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import {
  BackIcon,
  CheckIcon,
  HeartIcon,
  PhoneIcon,
  PinIcon,
  ShareIcon,
  ShieldCheckIcon,
  StarIcon,
  VerifiedIcon,
  WhatsAppIcon,
} from '../components/Icons.jsx'
import {
  fetchKennel,
  fetchKennelPuppies,
  getKennel,
  getKennelParentsRevision,
  getKennelPuppies,
  getKennelReviews,
  kennelQueryKey,
  mapsUrl,
  subscribeKennelParents,
  whatsappUrl,
} from '../data/kennels.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import { shareContent } from '../utils/share.js'
import './KennelProfile.css'
import './Market.css'

function Stars({ value, label }) {
  return (
    <span className="kp-stars" aria-label={label}>
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className={i < Math.round(value) ? 'on' : ''}>
          <StarIcon />
        </span>
      ))}
    </span>
  )
}

function KennelProfile() {
  const { kennelId } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeKennelParents, getKennelParentsRevision, getKennelParentsRevision)
  const kennelQuery = useQuery({
    queryKey: kennelQueryKey(kennelId),
    queryFn: () => fetchKennel(kennelId, locale),
    enabled: live && Boolean(kennelId),
  })
  const puppiesQuery = useQuery({
    queryKey: ['kennel-puppies', kennelId, locale],
    queryFn: () => fetchKennelPuppies(kennelId, locale),
    enabled: live && Boolean(kennelId),
  })
  const kennel = live ? kennelQuery.data : getKennel(kennelId)
  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState(false)
  const [showAllReviews, setShowAllReviews] = useState(false)

  useEffect(() => {
    setShowAllReviews(false)
    if (live) {
      setLoading(kennelQuery.isLoading)
      return undefined
    }
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 300)
    return () => window.clearTimeout(timer)
  }, [kennelId, live, kennelQuery.isLoading])

  if (!kennel && !loading) {
    return <Navigate to="/market" replace state={{ mode: 'kennels' }} />
  }

  if (loading || !kennel) {
    return (
      <div className="kp-page kp-loading" aria-busy="true">
        <div className="kp-cover skeleton" />
        <div className="card kp-info">
          <div className="skeleton kp-skel" />
          <div className="skeleton kp-skel short" />
        </div>
      </div>
    )
  }

  const puppies = live ? puppiesQuery.data || [] : getKennelPuppies(kennel.id)
  const reviews = getKennelReviews(kennel.id)
  const preview = showAllReviews ? reviews : reviews.slice(0, 2)
  const directions = mapsUrl(kennel)
  const checks = [
    { label: t('kennelProfile.verify.licence'), ok: kennel.verification.licenceChecked },
    { label: t('kennelProfile.verify.site'), ok: kennel.verification.siteVisited },
    { label: t('kennelProfile.verify.vet'), ok: kennel.verification.vetPartner },
  ]

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/market', { state: { mode: 'kennels' } })
  }

  async function shareKennel() {
    const result = await shareContent({
      title: kennel.name,
      text: t('kennelProfile.shareText', { name: kennel.name }),
      url: window.location.href,
    })
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  return (
    <div className="kp-page">
      <section className="kp-cover">
        <img src={kennel.cover} alt="" />
        <div className="kp-cover-fade" aria-hidden="true" />
        <div className="kp-cover-top">
          <button
            type="button"
            className="icon-button glass-btn"
            aria-label={t('common.back')}
            onClick={goBack}
          >
            <BackIcon />
          </button>
          <div className="kp-cover-actions">
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label={t('common.share')}
              onClick={shareKennel}
            >
              <ShareIcon />
            </button>
            <button
              type="button"
              className={`icon-button glass-btn${saved ? ' on' : ''}`}
              aria-label={saved ? t('kennelProfile.unsave') : t('kennelProfile.save')}
              onClick={() => setSaved((v) => !v)}
            >
              <HeartIcon filled={saved} />
            </button>
          </div>
        </div>
        <img className="kp-logo" src={kennel.logo} alt="" />
      </section>

      <section className="card kp-info">
        <h1>
          {kennel.name}
          {kennel.verified ? (
            <span className="verified" aria-label={t('common.verified')}>
              <VerifiedIcon />
            </span>
          ) : null}
        </h1>
        <p className="caption">
          {formatArea(kennel.area, locale, tOr)} ·{' '}
          {t('kennelProfile.yearsActive', { years: kennel.yearsActive })}
        </p>
        <p className="kp-meta">
          <StarIcon />{' '}
          {t('kennelProfile.ratingMeta', {
            rating: kennel.rating,
            count: kennel.reviewCount,
          })}
        </p>
      </section>

      {kennel.verified ? (
        <section className="card kp-verify">
          <span className="kp-verify-icon" aria-hidden="true">
            <ShieldCheckIcon />
          </span>
          <div>
            <strong>{t('kennelProfile.verifiedBy')}</strong>
            <p className="caption">
              {t('kennelProfile.checkedAt', { date: kennel.verification.checkedAt })}
            </p>
          </div>
          <ul className="kp-verify-list">
            {checks.map((row) => (
              <li key={row.label} className={row.ok ? 'ok' : 'no'}>
                <span aria-hidden="true">
                  <CheckIcon />
                </span>
                {row.label}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="kp-body">
        <section className="kp-section">
          <h2>{t('kennelProfile.breeds')}</h2>
          <div className="kp-chips">
            {kennel.breeds.map((breed) => (
              <span key={breed} className="chip chip-info">
                {breed}
              </span>
            ))}
          </div>
        </section>

        <section className="kp-section">
          <div className="kp-section-head">
            <h2>{t('kennelProfile.availablePuppies')}</h2>
            <span className="caption">{puppies.length}</span>
          </div>
          {puppies.length ? (
            <div className="market-grid kp-puppy-grid">
              {puppies.map((pet) => (
                <article className="card market-card" key={pet.id}>
                  <Link
                    to={`/marketplace/${pet.id}`}
                    className="market-card-link"
                    aria-label={t('kennelProfile.openPet', { name: pet.name })}
                  />
                  <div className="market-photo">
                    <img src={pet.photo} alt="" />
                    <span className={`chip chip-${pet.tone}`}>{pet.badge}</span>
                  </div>
                  <div className="market-card-body">
                    <h3>{pet.name}</h3>
                    <p className="caption">{pet.detail}</p>
                    <p className="price">{pet.price}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="caption">{t('kennelProfile.noPuppies')}</p>
          )}
        </section>

        <section className="kp-section">
          <h2>{t('market.parents')}</h2>
          <div className="kp-parents">
            {kennel.parents.map((parent) => (
              <article key={parent.id} className="card kp-parent">
                <img src={parent.photo} alt="" />
                <strong>
                  {parent.name}
                  <span className="caption">
                    {' '}
                    ·{' '}
                    {parent.role === 'Sire' || parent.role === 'sire'
                      ? t('market.father')
                      : t('market.mother')}
                  </span>
                </strong>
                <p className="caption">{parent.breed}</p>
                <div className="kp-chips">
                  {(parent.health || []).map((item) => (
                    <span key={item} className="chip chip-neutral">
                      {item}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="kp-section">
          <h2>{t('kennelProfile.visitInfo')}</h2>
          <a
            className="card kp-map"
            href={directions}
            target="_blank"
            rel="noreferrer"
            aria-label={t('kennelProfile.openDirections')}
          >
            <img src={kennel.cover} alt="" />
            <span className="kp-map-pin" aria-hidden="true">
              <PinIcon />
            </span>
          </a>
          <a className="kp-address" href={directions} target="_blank" rel="noreferrer">
            {kennel.address}
          </a>
          <div className="card kp-hours">
            {kennel.visitingHours.map((row) => (
              <div key={row.day} className="kp-hours-row">
                <strong>{row.day}</strong>
                <span>{row.hours}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="kp-section">
          <div className="kp-section-head">
            <h2>{t('kennelProfile.reviews')}</h2>
            <Link to={`/market/kennels/${kennel.id}/reviews`} className="text-link">
              {t('kennelProfile.writeReview')}
            </Link>
          </div>
          <div className="kp-reviews">
            {preview.map((review) => (
              <article key={review.id} className="card kp-review">
                <div className="kp-review-top">
                  <img src={review.avatar} alt="" />
                  <div>
                    <strong>{review.name}</strong>
                    <Stars
                      value={review.rating}
                      label={t('kennelProfile.starsOutOf', { value: review.rating })}
                    />
                  </div>
                  <span className="caption">{review.date}</span>
                </div>
                {review.text ? <p>{review.text}</p> : null}
                {review.reply ? (
                  <div className="kp-review-reply">
                    <strong>
                      {t('kennelProfile.replyFrom', {
                        name: review.replyFrom || kennel.name,
                      })}
                    </strong>
                    <p>{review.reply}</p>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          {reviews.length > 2 && !showAllReviews ? (
            <button
              type="button"
              className="btn btn-secondary kp-see-all"
              onClick={() => setShowAllReviews(true)}
            >
              {t('kennelProfile.seeAllReviews')}
            </button>
          ) : null}
        </section>
      </div>

      <div className="kp-bar">
        <a className="btn kp-call" href={`tel:${kennel.phone}`}>
          <PhoneIcon />
          {t('common.call')}
        </a>
        <a
          className="btn kp-wa"
          href={whatsappUrl(kennel)}
          target="_blank"
          rel="noreferrer"
        >
          <WhatsAppIcon />
          {t('kennelProfile.whatsapp')}
        </a>
      </div>
    </div>
  )
}

export default KennelProfile
