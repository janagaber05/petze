import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  CameraIcon,
  MoreIcon,
  PhoneIcon,
  PinIcon,
  ShareIcon,
  VerifiedIcon,
  WhatsAppIcon,
} from '../components/Icons.jsx'
import {
  addSightingToPost,
  fetchLostFoundDetail,
  getLostFoundDetail,
  getLostFoundPhoneLive,
  getLostFoundPosts,
  lostFoundDetailQueryKey,
  lostFoundPostsQueryKey,
  lostFoundReportReasons,
  markPostReunited,
  myLostFoundQueryKey,
  photoPool,
  shareLostFoundPostLive,
  subscribeLostFound,
} from '../data/lostFound.js'
import { submitReport } from '../data/adminReports.js'
import MapPinSheet, { mapCenterFromCity } from '../components/MapPinSheet.jsx'
import { getProfile } from '../data/profile.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { shareContent } from '../utils/share.js'
import { formatBreed, formatColor } from '../data/breeds.js'
import { formatArea } from '../utils/areas.js'
import { formatGender } from '../utils/localeFormat.js'
import { formatMoney } from '../utils/money.js'
import './LostFoundDetail.css'

const TAG = {
  lost: { label: 'LOST', className: 'lfd-tag-lost' },
  found: { label: 'FOUND', className: 'lfd-tag-found' },
  reunited: { label: 'REUNITED', className: 'lfd-tag-reunited' },
}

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
    reset() {
      trackRef.current?.scrollTo({ left: 0, behavior: 'auto' })
      setIndex(0)
    },
  }
}

function DetailSkeleton() {
  return (
    <div className="lfd-page lfd-loading" aria-busy="true" aria-label="Loading post">
      <div className="skeleton lfd-skel-cover" />
      <div className="lfd-body">
        <div className="skeleton lfd-skel-title" />
        <div className="skeleton lfd-skel-line" />
        <div className="skeleton lfd-skel-card" />
        <div className="skeleton lfd-skel-card" />
      </div>
    </div>
  )
}

function LostFoundDetail() {
  const { postId } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const queryClient = useQueryClient()
  useSyncExternalStore(subscribeLostFound, getLostFoundPosts, getLostFoundPosts)

  const detailQuery = useQuery({
    queryKey: lostFoundDetailQueryKey(postId),
    queryFn: () => fetchLostFoundDetail(postId, { locale }),
    enabled: live && Boolean(postId),
  })

  const [loading, setLoading] = useState(true)
  const [descOpen, setDescOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [sightingOpen, setSightingOpen] = useState(false)
  const [claimOpen, setClaimOpen] = useState(false)
  const [reuniteOpen, setReuniteOpen] = useState(false)
  const [sightingNote, setSightingNote] = useState('')
  const [sightingTime, setSightingTime] = useState('Just now')
  const [sightingPhoto, setSightingPhoto] = useState(null)
  const [sightingSent, setSightingSent] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [sightingPin, setSightingPin] = useState(null)
  const [claimMark, setClaimMark] = useState('')
  const [claimPhoto, setClaimPhoto] = useState(null)
  const [reuniteStory, setReuniteStory] = useState('')
  const [reunitePhoto, setReunitePhoto] = useState(null)
  const [confetti, setConfetti] = useState(false)
  const [contactPhone, setContactPhone] = useState(null)
  const photoCursor = useRef(0)

  const detail = live ? detailQuery.data : getLostFoundDetail(postId)
  const gallery = useSwipeGallery(detail?.photos?.length || 0)

  useEffect(() => {
    setDescOpen(false)
    setSightingSent(false)
    gallery.reset()
    if (live) {
      setLoading(detailQuery.isLoading)
      return undefined
    }
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 400)
    return () => window.clearTimeout(timer)
  }, [postId, live, detailQuery.isLoading])

  useEffect(() => {
    if (!live || !detail || detail.contactViaPetze || detail.isOwn) {
      setContactPhone(null)
      return undefined
    }
    let cancelled = false
    getLostFoundPhoneLive(detail.id)
      .then((phone) => {
        if (!cancelled) setContactPhone(phone)
      })
      .catch(() => {
        if (!cancelled) setContactPhone(null)
      })
    return () => {
      cancelled = true
    }
  }, [live, detail?.id, detail?.contactViaPetze, detail?.isOwn])

  const nearby = useMemo(() => detail?.nearby || [], [detail])

  if (!loading && !detail) {
    return <Navigate to="/lost-found" replace />
  }

  if (loading || !detail) return <DetailSkeleton />

  const tag = TAG[detail.mode] || TAG.lost
  const description =
    locale === 'ar' && detail.descriptionAr ? detail.descriptionAr : detail.description
  const longDesc = description.length > 160
  const descText =
    descOpen || !longDesc ? description : `${description.slice(0, 150).trim()}…`

  function invalidateLostFound() {
    queryClient.invalidateQueries({ queryKey: lostFoundDetailQueryKey(postId) })
    queryClient.invalidateQueries({ queryKey: lostFoundPostsQueryKey({}) })
    queryClient.invalidateQueries({ queryKey: myLostFoundQueryKey })
  }

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/lost-found')
  }

  async function sharePost() {
    const result = await shareContent({ title: `${detail.name} — Petze`, text: `${detail.name} · ${detail.area} · Contact via Petze`, url: window.location.href })
    if (live) shareLostFoundPostLive(detail.id).then(() => invalidateLostFound()).catch(() => {})
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  function openPrimary() {
    if (detail.isOwn) return
    if (detail.mode === 'lost') {
      setSightingNote('')
      setSightingTime('Just now')
      setSightingPhoto(null)
      setSightingPin(null)
      setSightingSent(false)
      setSightingOpen(true)
      return
    }
    if (detail.mode === 'found') {
      setClaimMark('')
      setClaimPhoto(null)
      setClaimOpen(true)
    }
  }

  async function submitSighting() {
    if (live && (!sightingPin || sightingPin.lat == null)) {
      showToast('Drop a pin for the sighting location')
      return
    }
    try {
      await addSightingToPost(detail.id, {
        time: sightingTime,
        note: sightingNote,
        photo: sightingPhoto,
        area: detail.area,
        lat: sightingPin?.lat,
        lng: sightingPin?.lng,
      })
      if (live) invalidateLostFound()
      setSightingSent(true)
      window.setTimeout(() => setSightingOpen(false), 1100)
    } catch (err) {
      showToast(err?.message || 'Could not send sighting')
    }
  }

  function submitClaim() {
    setClaimOpen(false)
    if (!detail.contactViaPetze && contactPhone) {
      window.location.href = `tel:${contactPhone}`
      return
    }
    navigate(`/chat/${detail.owner.id}`, {
      state: { listingId: detail.id, name: detail.owner.name, from: 'lost-found' },
    })
  }

  async function submitReunite() {
    try {
      await markPostReunited(detail.id, { photo: reunitePhoto, story: reuniteStory })
      if (live) invalidateLostFound()
      setReuniteOpen(false)
      setConfetti(true)
      window.setTimeout(() => setConfetti(false), 2200)
    } catch (err) {
      showToast(err?.message || 'Could not mark reunited')
    }
  }

  function addMockPhoto(setter) {
    const src = photoPool[photoCursor.current % photoPool.length]
    photoCursor.current += 1
    setter(src)
  }

  return (
    <div className={`lfd-page mode-${detail.mode}${detail.expired ? ' expired' : ''}`}>
      {confetti ? <div className="lfd-confetti" aria-hidden="true" /> : null}

      <section className="lfd-gallery" aria-label="Photos">
        <div className="lfd-gallery-track" ref={gallery.trackRef} {...gallery.handlers}>
          {detail.photos.map((src, i) => (
            <div className="lfd-gallery-slide" key={`${src}-${i}`}>
              <img src={src} alt="" />
            </div>
          ))}
        </div>
        <div className="lfd-gallery-fade" aria-hidden="true" />
        <div className="lfd-gallery-top">
          <button type="button" className="icon-button glass-btn" aria-label="Go back" onClick={goBack}>
            <BackIcon />
          </button>
          <div className="lfd-gallery-actions">
            <button type="button" className="icon-button glass-btn" aria-label="Share" onClick={sharePost}>
              <ShareIcon />
            </button>
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label="More options"
              onClick={() => setMenuOpen(true)}
            >
              <MoreIcon />
            </button>
          </div>
        </div>
        <div className="lfd-gallery-meta">
          <span className={`chip ${tag.className}`}>{tag.label}</span>
          <span className="glass-chip">{detail.timeBadge}</span>
        </div>
        <span className="glass-chip lfd-counter">
          {gallery.index + 1}/{detail.photos.length}
        </span>
        <div className="lfd-dots" aria-hidden="true">
          {detail.photos.map((src, i) => (
            <span key={`${src}-dot-${i}`} className={i === gallery.index ? 'on' : ''} />
          ))}
        </div>
      </section>

      <div className="lfd-body">
        {detail.expired ? (
          <div className="lfd-expired" role="status">
            <span>This post is older than 30 days</span>
            {detail.isOwn ? (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => navigate(`/lost-found/new?type=${detail.mode === 'found' ? 'found' : 'lost'}`)}
              >
                Repost
              </button>
            ) : null}
          </div>
        ) : null}

        <header className="lfd-title">
          <h1>{detail.name}</h1>
          {detail.verifiedByPetze ? (
            <span className="chip lfd-verified">
              <VerifiedIcon /> Verified by Petze
            </span>
          ) : null}
          <p className="caption">
            {[
              formatBreed(detail.breed, locale),
              formatColor(detail.color, locale),
              formatGender(detail.gender, locale),
              detail.size,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {detail.rewardEgp ? (
            <span className="chip lfd-reward">
              {tOr('lostFound.rewardLabel', 'Reward')} {formatMoney(detail.rewardEgp, locale)}
            </span>
          ) : null}
        </header>

        <section className="card lfd-facts" aria-label="Key facts">
          {[
            { label: 'Age', value: detail.ageRange },
            { label: 'Size', value: detail.size },
            { label: 'Collar', value: detail.collar },
            { label: 'Microchip', value: detail.microchip },
          ].map((fact) => (
            <div key={fact.label} className="lfd-fact">
              <span className="label">{fact.label}</span>
              <strong>{fact.value}</strong>
            </div>
          ))}
        </section>

        <section className="card lfd-location">
          <h2>{detail.mode === 'found' ? 'Found at' : detail.mode === 'reunited' ? 'Last area' : 'Last seen'}</h2>
          <a
            className="lfd-map"
            href={detail.mapsUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Open map"
          >
            <img src="/photos/clinic1.jpg" alt="" />
            <span className={`lfd-radius ${detail.mode}`} aria-hidden="true" />
            <span className="lfd-pin" aria-hidden="true">
              <PinIcon />
            </span>
          </a>
          <p className="lfd-address">{formatArea(detail.area, locale)}</p>
          <p className="caption">{detail.seenDateTime}</p>
          <a className="text-link" href={detail.mapsUrl} target="_blank" rel="noreferrer">
            Get directions
          </a>
        </section>

        <section className="card lfd-marks">
          <span className="label">Distinctive marks</span>
          <p>{detail.marks}</p>
        </section>

        <section className="lfd-section">
          <h2>Description</h2>
          <p className="lfd-desc">{descText}</p>
          {longDesc ? (
            <button type="button" className="text-link" onClick={() => setDescOpen((v) => !v)}>
              {descOpen ? 'Show less' : 'Read more'}
            </button>
          ) : null}
        </section>

        {detail.mode === 'lost' && detail.sightingsList.length ? (
          <section className="lfd-section">
            <h2>Sightings ({detail.sightingCount})</h2>
            <div className="card lfd-mini-map" aria-hidden="true">
              <img src="/photos/clinic2.jpg" alt="" />
              <svg className="lfd-mini-svg" viewBox="0 0 300 120" preserveAspectRatio="none">
                <path
                  d="M40 80 C 90 30, 150 100, 210 45 S 270 70, 280 50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                {detail.sightingsList.map((s, i) => (
                  <circle key={s.id} cx={50 + i * 90} cy={40 + (i % 2) * 30} r="7" fill="currentColor" />
                ))}
              </svg>
            </div>
            <ol className="lfd-timeline">
              {detail.sightingsList.map((item) => (
                <li key={item.id} className={`lfd-sighting${item.latest ? ' latest' : ''}`}>
                  <span className="lfd-timeline-dot" aria-hidden="true" />
                  <div className="card lfd-sighting-card">
                    <div className="lfd-sighting-head">
                      <strong>{item.time}</strong>
                      <span className="caption">{formatArea(item.area, locale)}</span>
                    </div>
                    {item.note ? <p className="caption">{item.note}</p> : null}
                    <div className="lfd-sighting-media">
                      <img src={item.mapThumb} alt="" className="lfd-sighting-map" />
                      {item.photo ? <img src={item.photo} alt="" className="lfd-sighting-photo" /> : null}
                    </div>
                    <div className="lfd-reporter">
                      <img src={item.reporter.avatar} alt="" />
                      <span>{item.reporter.name}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {detail.mode === 'found' && detail.holdingPlace ? (
          <section className="card lfd-holding">
            <h2>Where is the pet now?</h2>
            <div className="lfd-holding-row">
              <div>
                <strong>
                  {detail.holdingPlace.name}
                  {detail.holdingPlace.verified ? (
                    <span className="verified" aria-label="Verified">
                      <VerifiedIcon />
                    </span>
                  ) : null}
                </strong>
                <p className="caption">Safe temporary care</p>
              </div>
              <div className="lfd-holding-actions">
                <a className="icon-button lfd-call" href={`tel:${detail.holdingPlace.phone}`} aria-label="Call clinic">
                  <PhoneIcon />
                </a>
                <a
                  className="icon-button lfd-wa"
                  href={`https://wa.me/${detail.holdingPlace.whatsapp}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp clinic"
                >
                  <WhatsAppIcon />
                </a>
              </div>
            </div>
          </section>
        ) : null}

        <section className="card lfd-person">
          <img src={detail.owner.avatar} alt="" />
          <div>
            <strong>
              {detail.owner.name}
              {detail.owner.verified ? (
                <span className="verified" aria-label="Verified">
                  <VerifiedIcon />
                </span>
              ) : null}
            </strong>
            <p className="caption">
              {detail.owner.role} · Posted {detail.postedAgo}
            </p>
          </div>
          {!detail.isOwn ? (
            detail.contactViaPetze !== false ? (
              <Link
                to={`/chat/${detail.owner.id}`}
                state={{ listingId: detail.id, name: detail.owner.name }}
                className="btn btn-ghost btn-sm"
              >
                Message
              </Link>
            ) : contactPhone ? (
              <a className="btn btn-ghost btn-sm" href={`tel:${contactPhone}`}>
                Call
              </a>
            ) : null
          ) : null}
        </section>

        <section className="lfd-section">
          <h2>Help spread the word</h2>
          <p className="caption lfd-stats">
            {detail.shareCount} shares · {detail.alerted.toLocaleString('en-EG')} alerted ·{' '}
            {detail.sightingCount} sightings
          </p>
          <div className="card lfd-poster">
            <img src={detail.photos[0]} alt="" />
            <div className="lfd-poster-copy">
              <span className={`chip ${tag.className}`}>{tag.label}</span>
              <strong>{detail.name}</strong>
              <span className="caption">{formatArea(detail.area, locale)}</span>
              <span className="caption">Contact via Petze</span>
            </div>
          </div>
          <button type="button" className="btn btn-primary lfd-share-poster" onClick={sharePost}>
            Share poster
          </button>
        </section>

        {nearby.length ? (
          <section className="lfd-section">
            <h2>Nearby posts</h2>
            <div className="lfd-nearby">
              {nearby.map((post) => {
                const nearbyTag = TAG[post.mode] || TAG.lost
                return (
                  <Link key={post.id} to={`/lost-found/${post.id}`} className="card lfd-nearby-card">
                    <img src={post.photo} alt="" />
                    <span className={`chip ${nearbyTag.className}`}>{nearbyTag.label}</span>
                    <strong>{post.name}</strong>
                    <span className="caption">
                      {post.area} · {post.ago}
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>
        ) : null}

        <button
          type="button"
          className="text-link lfd-report"
          onClick={() => {
            setMenuOpen(false)
            setReportOpen(true)
          }}
        >
          Report this post
        </button>
      </div>

      <div className="lfd-bar">
        {detail.isOwn && detail.mode !== 'reunited' ? (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => navigate(`/lost-found/new?type=${detail.mode === 'found' ? 'found' : 'lost'}`)}
            >
              Edit
            </button>
            <button type="button" className="btn btn-primary lfd-reunite-cta" onClick={() => setReuniteOpen(true)}>
              Mark as reunited
            </button>
          </>
        ) : detail.mode === 'reunited' ? (
          <div className="lfd-home-banner">
            <strong>
              {locale === 'ar' && (detail.titleAr || detail.storyTitleAr)
                ? detail.titleAr || detail.storyTitleAr
                : detail.storyTitle || `${detail.name} is back home`}
            </strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDescOpen(true)}>
              Read story
            </button>
          </div>
        ) : (
          <>
            <button type="button" className="icon-button lfd-bar-share" aria-label="Share" onClick={sharePost}>
              <ShareIcon />
            </button>
            <button type="button" className="btn btn-primary lfd-bar-cta" onClick={openPrimary}>
              {detail.mode === 'found' ? 'This is my pet' : "I've seen this pet"}
            </button>
          </>
        )}
      </div>

      <BottomSheet open={menuOpen} title="Options" onClose={() => setMenuOpen(false)}>
        <button
          type="button"
          className="sheet-action"
          onClick={() => {
            setMenuOpen(false)
            sharePost()
          }}
        >
          Share post
        </button>
        <button
          type="button"
          className="sheet-action danger"
          onClick={() => {
            setMenuOpen(false)
            setReportOpen(true)
          }}
        >
          Report this post
        </button>
      </BottomSheet>

      <BottomSheet open={reportOpen} title="Report" onClose={() => setReportOpen(false)}>
        <div className="lfd-report-list">
          {lostFoundReportReasons.map((reason) => (
            <button
              key={reason}
              type="button"
              className="sheet-action"
              onClick={() => {
                submitReport({
                  targetType: 'lostFound',
                  targetId: detail.id,
                  reason,
                  target: {
                    title: detail.name,
                    photo: detail.photo || '',
                    ownerName: detail.owner?.name || '',
                    ownerType:
                      detail.mode === 'found'
                        ? 'Found'
                        : detail.mode === 'reunited'
                          ? 'Reunited'
                          : 'Lost',
                    link: `/admin/lost-found?id=${detail.id}`,
                    area: detail.area || '',
                  },
                })
                setReportOpen(false)
                showToast(tOr('common.reportSent', 'Report sent'))
              }}
            >
              {reason}
            </button>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={sightingOpen}
        title={`I've seen ${detail.name}`}
        onClose={() => setSightingOpen(false)}
      >
        {sightingSent ? (
          <p className="lfd-sheet-done">Sent to the owner via Petze. Thank you!</p>
        ) : (
          <div className="lfd-sheet-form">
            <label className="lfd-field">
              <span className="label">Location</span>
              <button type="button" className="lfd-dashed" onClick={() => setPinOpen(true)}>
                <PinIcon />
                {sightingPin
                  ? `Pin set · ${sightingPin.lat.toFixed(4)}, ${sightingPin.lng.toFixed(4)}`
                  : `Drop a pin near ${detail.area}`}
              </button>
            </label>
            <div className="lfd-field">
              <span className="label">When</span>
              <div className="lfd-chip-row">
                {['Just now', '1h ago', 'Today', 'Yesterday'].map((time) => (
                  <button
                    key={time}
                    type="button"
                    className={`chip${sightingTime === time ? ' on' : ''}`}
                    onClick={() => setSightingTime(time)}
                  >
                    {t(`lostFound.time.${time}`)}
                  </button>
                ))}
              </div>
            </div>
            <label className="lfd-field">
              <span className="label">Photo (optional)</span>
              <button type="button" className="lfd-dashed" onClick={() => addMockPhoto(setSightingPhoto)}>
                {sightingPhoto ? <img src={sightingPhoto} alt="" /> : <><CameraIcon /> Add a photo</>}
              </button>
            </label>
            <label className="lfd-field">
              <span className="label">Note</span>
              <textarea
                rows={3}
                value={sightingNote}
                onChange={(event) => setSightingNote(event.target.value)}
                placeholder="Direction, collar, behavior…"
              />
            </label>
            <button type="button" className="btn btn-primary" onClick={submitSighting}>
              Send to owner
            </button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={claimOpen} title="This is my pet" onClose={() => setClaimOpen(false)}>
        <div className="lfd-sheet-form">
          <p className="caption">Help the finder confirm with a quick proof step.</p>
          <label className="lfd-field">
            <span className="label">Old photo of your pet</span>
            <button type="button" className="lfd-dashed" onClick={() => addMockPhoto(setClaimPhoto)}>
              {claimPhoto ? <img src={claimPhoto} alt="" /> : <><CameraIcon /> Upload photo</>}
            </button>
          </label>
          <label className="lfd-field">
            <span className="label">Hidden mark or detail</span>
            <textarea
              rows={3}
              value={claimMark}
              onChange={(event) => setClaimMark(event.target.value)}
              placeholder="Scar, unique marking, microchip number…"
            />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!claimPhoto || claimMark.trim().length < 4}
            onClick={submitClaim}
          >
            Message finder
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={reuniteOpen} title="Mark as reunited" onClose={() => setReuniteOpen(false)}>
        <div className="lfd-sheet-form">
          <p className="caption">Add a happy moment — optional but lovely for the community.</p>
          <label className="lfd-field">
            <span className="label">Happy photo</span>
            <button type="button" className="lfd-dashed" onClick={() => addMockPhoto(setReunitePhoto)}>
              {reunitePhoto ? <img src={reunitePhoto} alt="" /> : <><CameraIcon /> Add photo</>}
            </button>
          </label>
          <label className="lfd-field">
            <span className="label">Short story</span>
            <textarea
              rows={3}
              value={reuniteStory}
              onChange={(event) => setReuniteStory(event.target.value)}
              placeholder="How did you find each other?"
            />
          </label>
          <button type="button" className="btn btn-primary lfd-reunite-cta" onClick={submitReunite}>
            Share reunion
          </button>
        </div>
      </BottomSheet>
      <MapPinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={setSightingPin}
        title="Where did you see it?"
        initialCenter={mapCenterFromCity(getProfile()?.area) || undefined}
      />
    </div>
  )
}

export default LostFoundDetail
