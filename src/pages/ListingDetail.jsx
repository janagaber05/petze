import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  CakeIcon,
  CheckIcon,
  ChipIcon,
  DocIcon,
  GenderIcon,
  HeartIcon,
  ImageIcon,
  MoreIcon,
  PhoneIcon,
  PinIcon,
  ShareIcon,
  ShieldIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  getAdminContentRevision,
  isListingVisibleInApp,
  subscribeAdminContent,
} from '../data/adminContent.js'
import {
  fetchKennel,
  fetchListingParents,
  getKennel,
  getKennelParentsRevision,
  getListingParents,
  kennelQueryKey,
  subscribeKennelParents,
} from '../data/kennels.js'
import {
  fetchListing,
  fetchSimilarListings,
  getListing,
  getSimilarListings,
  listingQueryKey,
  recordListingView,
  saveListingFavorite,
  savedListingIdsQueryKey,
  unsaveListingFavorite,
  fetchSavedListingIds,
} from '../data/marketplace.js'
import { getPetSummaries } from '../data/pets.js'
import { fullName } from '../data/profile.js'
import { submitShelterAdoptionApplication } from '../data/providerPanel.js'
import {
  getVendorKennelRevision,
  hasMyKennelRequestForListing,
  PUBLIC_KENNEL_TO_VENDOR,
  submitKennelAdoptionRequest,
  submitKennelSwapOffer,
  subscribeVendorKennel,
} from '../data/vendorKennel.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { shareContent } from '../utils/share.js'
import {
  formatAge,
  formatAgeGender,
  formatGender,
  formatReplyDuration,
  formatTimeAgo,
  formatUpdatedRecently,
} from '../utils/localeFormat.js'
import { formatArea } from '../utils/areas.js'
import { formatBreed } from '../data/breeds.js'
import { formatMoneyLabel } from '../utils/money.js'
import './ListingDetail.css'

function localizeDistance(distance, t, locale) {
  const raw = String(distance || '').trim()
  if (!raw) return ''
  if (/^nearby$/i.test(raw)) return t('listing.nearby')
  const m = raw.match(/([\d.]+)\s*km/i)
  if (m) {
    const km = locale === 'ar' ? m[1] : m[1]
    return t('listing.kmAway', { km })
  }
  return raw
}

function parseReplyMinutes(seller) {
  if (seller?.replyMinutes != null && seller.replyMinutes !== '') {
    const n = Number(seller.replyMinutes)
    if (Number.isFinite(n)) return n
  }
  const raw = String(seller?.replyTime || '')
  const hour = raw.match(/(\d+)\s*hour/i)
  if (hour) return Number(hour[1]) * 60
  const min = raw.match(/(\d+)\s*min/i)
  if (min) return Number(min[1])
  return null
}

function localizeReply(seller, t, locale) {
  if (!seller) return ''
  const minutes = parseReplyMinutes(seller)
  if (minutes != null) {
    return t('listing.usuallyReplies', {
      time: formatReplyDuration(minutes, locale),
    })
  }
  return seller.replyTime || ''
}

function localizeTrait(trait, tOr, locale) {
  const raw = String(trait || '').trim()
  if (!raw) return ''
  const aliased = raw === 'Indoor cat' ? 'Indoor only' : raw
  const via = tOr(`listing.trait.${aliased}`, tOr(`listing.trait.${raw}`, ''))
  if (via) return via
  const breed = formatBreed(raw, locale)
  if (breed && breed !== raw) return breed
  return raw
}

const HOME_OPTIONS = ['apartment', 'houseYard', 'shared']
const EXPERIENCE_OPTIONS = ['firstTime', 'some', 'very']

function useSwipeGallery(count, onTap) {
  const trackRef = useRef(null)
  const drag = useRef(null)
  const onTapRef = useRef(onTap)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    onTapRef.current = onTap
  }, [onTap])

  function syncIndex() {
    const node = trackRef.current
    if (!node) return
    const width = node.clientWidth || 1
    setIndex(Math.round(node.scrollLeft / width))
  }

  function goTo(next, smooth = true) {
    const node = trackRef.current
    if (!node) return
    const clamped = Math.max(0, Math.min(Math.max(count - 1, 0), next))
    node.scrollTo({
      left: clamped * node.clientWidth,
      behavior: smooth ? 'smooth' : 'auto',
    })
    setIndex(clamped)
  }

  function onPointerDown(event) {
    const node = trackRef.current
    if (!node || event.button === 2) return
    // Touch uses native overflow scrolling + snap; mouse gets drag support.
    if (event.pointerType === 'touch') {
      drag.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        touch: true,
      }
      return
    }
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originScroll: node.scrollLeft,
      moved: false,
      horizontal: null,
      touch: false,
    }
    node.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event) {
    const node = trackRef.current
    const state = drag.current
    if (!node || !state || state.pointerId !== event.pointerId) return

    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) state.moved = true

    if (state.touch) return

    if (state.horizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      state.horizontal = Math.abs(dx) >= Math.abs(dy)
    }
    if (!state.horizontal) return

    node.scrollLeft = state.originScroll - dx
  }

  function onPointerUp(event) {
    const node = trackRef.current
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    drag.current = null

    if (!state.moved) {
      const width = node?.clientWidth || 1
      const current = node ? Math.round(node.scrollLeft / width) : index
      onTapRef.current?.(current)
      return
    }
    if (state.touch || !node) {
      syncIndex()
      return
    }

    const width = node.clientWidth || 1
    const dx = event.clientX - state.startX
    let next = Math.round(node.scrollLeft / width)
    if (dx < -40) next = Math.min(count - 1, Math.floor(state.originScroll / width) + 1)
    if (dx > 40) next = Math.max(0, Math.ceil(state.originScroll / width) - 1)
    goTo(next)
  }

  function onPointerCancel() {
    drag.current = null
    syncIndex()
  }

  return {
    trackRef,
    index,
    goTo,
    handlers: {
      onScroll: syncIndex,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  }
}

function ListingDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const parentsRev = useSyncExternalStore(
    subscribeKennelParents,
    getKennelParentsRevision,
    getKennelParentsRevision,
  )
  const kennelRev = useSyncExternalStore(
    subscribeVendorKennel,
    getVendorKennelRevision,
    getVendorKennelRevision,
  )
  useSyncExternalStore(subscribeAdminContent, getAdminContentRevision, getAdminContentRevision)

  const listingQuery = useQuery({
    queryKey: listingQueryKey(id),
    queryFn: () => fetchListing(id, locale),
    enabled: Boolean(id) && live,
  })
  const listing = live ? listingQuery.data : getListing(id)

  const parentsQuery = useQuery({
    queryKey: ['listing-parents', listing?.id, locale],
    queryFn: () => fetchListingParents(listing, locale),
    enabled: live && Boolean(listing),
  })
  const parents = live
    ? parentsQuery.data || []
    : getListingParents(listing)

  const similarQuery = useQuery({
    queryKey: ['similar-listings', listing?.id, locale],
    queryFn: () => fetchSimilarListings(listing, 6, locale),
    enabled: live && Boolean(listing),
  })
  const kennelQuery = useQuery({
    queryKey: kennelQueryKey(listing?.kennelId),
    queryFn: () => fetchKennel(listing.kennelId, locale),
    enabled: live && Boolean(listing?.kennelId),
  })
  const savedQuery = useQuery({
    queryKey: savedListingIdsQueryKey,
    queryFn: fetchSavedListingIds,
    enabled: live,
  })

  const applicantName = fullName()
  const alreadyRequested = useMemo(
    () => hasMyKennelRequestForListing(id, { applicantName }),
    [id, applicantName, kennelRev],
  )
  const [saved, setSaved] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [previewDoc, setPreviewDoc] = useState(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [adoptSheet, setAdoptSheet] = useState(false)
  const [swapSheet, setSwapSheet] = useState(false)
  const [reportSheet, setReportSheet] = useState(false)
  const [swapPick, setSwapPick] = useState(null)
  const [requestSentLocal, setRequestSentLocal] = useState(false)
  const requestSent = alreadyRequested || requestSentLocal
  const [homeType, setHomeType] = useState('apartment')
  const [otherPets, setOtherPets] = useState('')
  const [experience, setExperience] = useState('some')
  const [adoptMessage, setAdoptMessage] = useState('')

  async function shareListing() {
    const result = await shareContent({
      title: listing?.title,
      text: t('listing.shareText', { title: listing?.title, price: listing?.price }),
      url: window.location.href,
    })
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  const myPets = useMemo(() => getPetSummaries(), [])
  const photoCount = listing?.photos?.length || 0
  const kennelStoreId = listing?.kennelId
    ? PUBLIC_KENNEL_TO_VENDOR[listing.kennelId] || listing.kennelId
    : null

  const gallery = useSwipeGallery(photoCount, () => setFullscreen(true))
  const fullscreenGallery = useSwipeGallery(photoCount)

  useEffect(() => {
    setAboutOpen(false)
    setPreviewDoc(null)
    setFullscreen(false)
    setAdoptSheet(false)
    setSwapSheet(false)
    setReportSheet(false)
    setSwapPick(null)
    setRequestSentLocal(false)
    setHomeType('apartment')
    setOtherPets('')
    setExperience('some')
    setAdoptMessage('')
    const node = gallery.trackRef.current
    if (node) node.scrollTo({ left: 0, behavior: 'auto' })
  }, [id])

  useEffect(() => {
    if (!fullscreen) return undefined
    const index = gallery.index
    const frame = requestAnimationFrame(() => {
      fullscreenGallery.goTo(index, false)
    })
    return () => cancelAnimationFrame(frame)
  }, [fullscreen])

  useEffect(() => {
    if (!live || !listing?.uuid) return
    recordListingView(listing.uuid).catch(() => {})
  }, [live, listing?.uuid])

  useEffect(() => {
    if (!live) return
    setSaved(
      Boolean(
        savedQuery.data?.includes(id) ||
          savedQuery.data?.includes(listing?.id) ||
          savedQuery.data?.includes(listing?.slug),
      ),
    )
  }, [live, savedQuery.data, id, listing?.id, listing?.slug])

  const similar = live
    ? similarQuery.data || []
    : getSimilarListings(listing)
  const kennel = live
    ? kennelQuery.data
    : listing?.kennelId
      ? getKennel(listing.kennelId)
      : null

  if (live && listingQuery.isLoading) {
    return (
      <div className="ld-page" aria-busy="true">
        <p className="muted" style={{ padding: '2rem', textAlign: 'center' }}>
          Loading…
        </p>
      </div>
    )
  }

  if (
    !listing ||
    (!listing.isOwn &&
      (!isListingVisibleInApp(listing.id) || ['hidden', 'removed'].includes(listing.status)))
  ) {
    return <Navigate to="/market" replace />
  }

  const unavailable = listing.status !== 'available'
  const photos = listing.photos
  const photoIndex = fullscreen ? fullscreenGallery.index : gallery.index
  const longAbout = listing.about.length > 160
  const aboutText =
    !aboutOpen && longAbout ? `${listing.about.slice(0, 160).trim()}…` : listing.about

  function goBack() {
    if (fullscreen) {
      setFullscreen(false)
      return
    }
    if (previewDoc) {
      setPreviewDoc(null)
      return
    }
    if (adoptSheet) {
      setAdoptSheet(false)
      return
    }
    if (swapSheet) {
      setSwapSheet(false)
      return
    }
    if (reportSheet) {
      setReportSheet(false)
      return
    }
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/market')
  }

  function onPrimaryAction() {
    if (listing.isOwn) {
      navigate(`/marketplace/${listing.id}/edit`)
      return
    }
    if (unavailable || requestSent) return
    if (listing.type === 'sale') {
      navigate(`/chat/${listing.seller.id}`, {
        state: { listingId: listing.id, name: listing.seller.name },
      })
      return
    }
    if (listing.type === 'adopt') {
      setAdoptSheet(true)
      return
    }
    setSwapSheet(true)
  }

  function ctaLabel() {
    if (unavailable) return t('listing.unavailable')
    if (requestSent) return t('listing.requestSent')
    if (listing.type === 'sale') return t('listing.cta.sale')
    if (listing.type === 'adopt') return t('listing.cta.adopt')
    return t('listing.cta.swap')
  }

  function submitAdoption() {
    const homeLabel = t(`listing.adopt.homeOptions.${homeType}`)
    const expLabel = t(`listing.adopt.experienceOptions.${experience}`)
    const answers = {
      homeType: homeLabel,
      otherPets: otherPets.trim() || t('listing.adopt.otherPetsNone'),
      experience: expLabel,
      message:
        adoptMessage.trim() ||
        t('listing.adopt.defaultMessage', { title: listing.title }),
    }

    const isShelterListing =
      Boolean(listing.shelterId) ||
      String(listing.seller?.id || '').startsWith('shelter-')

    if (isShelterListing) {
      submitShelterAdoptionApplication({
        providerId: listing.shelterId || listing.seller.id,
        petId: listing.shelterPetId,
        listingId: listing.id,
        applicant: applicantName,
        phone: '',
        answers,
      })
      setAdoptSheet(false)
      setRequestSentLocal(true)
      showToast(t('listing.toast.requestSent'))
      return
    }

    if (!kennelStoreId) {
      setAdoptSheet(false)
      navigate(`/chat/${listing.seller.id}`, {
        state: { listingId: listing.id, name: listing.seller.name },
      })
      return
    }
    submitKennelAdoptionRequest({
      storeId: kennelStoreId,
      listingId: listing.id,
      listingTitle: listing.title,
      applicant: applicantName,
      answers,
    })
    setAdoptSheet(false)
    setRequestSentLocal(true)
    showToast(t('listing.toast.requestSent'))
  }

  function submitSwap() {
    if (!swapPick) return
    const pet = myPets.find((p) => p.id === swapPick)
    if (!kennelStoreId) {
      setSwapSheet(false)
      navigate(`/chat/${listing.seller.id}`, {
        state: { listingId: listing.id, name: listing.seller.name, swapPetId: swapPick },
      })
      return
    }
    submitKennelSwapOffer({
      storeId: kennelStoreId,
      listingId: listing.id,
      listingTitle: listing.title,
      applicant: applicantName,
      offeredListing: pet
        ? {
            id: pet.id,
            title: `${pet.name} · ${pet.breed}`,
            photo: pet.photo,
            breed: pet.breed,
            age: pet.age,
          }
        : null,
    })
    setSwapSheet(false)
    setRequestSentLocal(true)
    showToast(t('listing.toast.requestSent'))
  }

  return (
    <div className={`listing-detail${unavailable ? ' unavailable' : ''}`}>
      <section className="ld-gallery">
        <div
          className="ld-gallery-track"
          ref={gallery.trackRef}
          {...gallery.handlers}
        >
          {photos.map((src, index) => (
            <div
              key={src}
              className="ld-gallery-slide"
              aria-label={t('listing.photoOf', { n: index + 1, total: photos.length })}
            >
              <img src={src} alt="" draggable={false} />
            </div>
          ))}
        </div>
        <div className="ld-gallery-fade" aria-hidden="true" />

        <div className="ld-gallery-top">
          <button
            type="button"
            className="icon-button glass-btn"
            aria-label={t('common.back')}
            onClick={goBack}
          >
            <BackIcon />
          </button>
          <div className="ld-gallery-actions">
            {!listing?.isOwn ? (
              <button
                type="button"
                className="icon-button glass-btn"
                aria-label={t('common.options')}
                onClick={() => setReportSheet(true)}
              >
                <MoreIcon />
              </button>
            ) : null}
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label={t('common.share')}
              onClick={shareListing}
            >
              <ShareIcon />
            </button>
            <button
              type="button"
              className={`icon-button glass-btn${saved ? ' on' : ''}`}
              aria-label={saved ? t('listing.unsave') : t('listing.save')}
              onClick={async () => {
                const next = !saved
                setSaved(next)
                try {
                  if (live) {
                    if (next) await saveListingFavorite(listing.id)
                    else await unsaveListingFavorite(listing.id)
                    savedQuery.refetch()
                  }
                } catch {
                  setSaved(!next)
                }
              }}
            >
              <HeartIcon filled={saved} />
            </button>
          </div>
        </div>

        <div className="ld-gallery-meta">
          <span className={`chip chip-${listing.tone}`}>
            {tOr(`badges.${listing.badge}`, listing.badge)}
          </span>
          <span className="ld-counter glass-chip">
            {photoIndex + 1}/{photos.length}
          </span>
        </div>

        <div className="ld-dots" role="tablist" aria-label={t('listing.photos')}>
          {photos.map((src, index) => (
            <button
              key={src}
              type="button"
              role="tab"
              aria-selected={index === photoIndex}
              className={index === photoIndex ? 'on' : ''}
              aria-label={t('listing.goToPhoto', { n: index + 1 })}
              onClick={() => gallery.goTo(index)}
            />
          ))}
        </div>

        {unavailable ? (
          <div className="ld-unavailable-banner">{t('listing.noLongerAvailable')}</div>
        ) : null}
      </section>

      <div className="ld-body">
        <header className="ld-title-block">
          <h1>{listing.title}</h1>
          <p className="caption">
            {formatAgeGender(listing.ageMonths, listing.gender, locale)} ·{' '}
            {formatArea(listing.place, locale, tOr)} ·{' '}
            {listing.updatedRecently
              ? formatUpdatedRecently(locale)
              : formatTimeAgo(listing.postedAtMs, locale)}
          </p>
          <p className="ld-price">{formatMoneyLabel(listing.price, locale)}</p>
          {listing.kennelId && kennel?.verified ? (
            <Link
              to={`/market/kennels/${listing.kennelId}`}
              className="chip chip-info ld-kennel-tag"
            >
              {t('listing.fromVerifiedKennel')}
            </Link>
          ) : listing.kennelId ? (
            <Link
              to={`/market/kennels/${listing.kennelId}`}
              className="chip chip-neutral ld-kennel-tag"
            >
              {t('listing.fromKennel')}
            </Link>
          ) : null}
        </header>

        <section className="ld-facts card">
          <div className="ld-fact">
            <span className="ld-fact-icon" aria-hidden="true">
              <CakeIcon />
            </span>
            <strong>{formatAge(listing.ageMonths, locale)}</strong>
            <span>{t('listing.fact.age')}</span>
          </div>
          <div className="ld-fact">
            <span className="ld-fact-icon" aria-hidden="true">
              <GenderIcon />
            </span>
            <strong>{formatGender(listing.gender, locale)}</strong>
            <span>{t('listing.fact.gender')}</span>
          </div>
          <div className="ld-fact">
            <span className="ld-fact-icon" aria-hidden="true">
              <ShieldIcon />
            </span>
            <strong>{listing.vaccinated ? t('listing.yes') : t('listing.no')}</strong>
            <span>{t('listing.fact.vaccinated')}</span>
          </div>
          <div className="ld-fact">
            <span className="ld-fact-icon" aria-hidden="true">
              <ChipIcon />
            </span>
            <strong>
              {listing.microchipNumber
                ? listing.microchipNumber
                : listing.microchip
                  ? t('listing.yes')
                  : t('listing.no')}
            </strong>
            <span>{t('listing.fact.microchip')}</span>
          </div>
        </section>

        {listing.healthGuarantee || listing.pedigreePapers?.length ? (
          <section className="ld-block">
            <h2>{t('listing.trustTitle')}</h2>
            <ul className="ld-req card">
              {listing.healthGuarantee ? (
                <li>
                  {t('listing.healthGuarantee', {
                    days: listing.healthGuaranteeDays || 14,
                  })}
                </li>
              ) : null}
              {listing.pedigreePapers?.length ? (
                <li>{t('listing.pedigreeLine', { count: listing.pedigreePapers.length })}</li>
              ) : null}
              {listing.microchipNumber ? (
                <li>{t('listing.microchipLine', { number: listing.microchipNumber })}</li>
              ) : null}
            </ul>
            {listing.pedigreePapers?.length ? (
              <div className="ld-photos-row">
                {listing.pedigreePapers.map((src) => (
                  <img key={src} src={src} alt="" />
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="ld-seller card">
          <img src={listing.seller.avatar} alt="" className="ld-seller-avatar" />
          <div className="ld-seller-copy">
            <div className="ld-seller-name">
              <h3>{listing.seller.name}</h3>
              {listing.seller.verified ? (
                <span className="verified" aria-label={t('common.verified')}>
                  <VerifiedIcon />
                </span>
              ) : null}
            </div>
            <p className="caption ld-seller-meta">
              <StarIcon />{' '}
              {t('listing.sellerMeta', {
                rating: listing.seller.rating,
                count: listing.seller.reviews,
                year: listing.seller.memberSince,
              })}
            </p>
            <p className="caption">{localizeReply(listing.seller, t, locale)}</p>
          </div>
          <Link to={`/profile`} className="btn btn-sm btn-ghost">
            {t('listing.viewProfile')}
          </Link>
        </section>

        <aside className="safety ld-safety">
          <span className="safety-icon" aria-hidden="true">
            <ShieldIcon />
          </span>
          <p>{t('listing.safetyTip')}</p>
          <Link to="/profile/safety" className="safety-tag">
            {t('listing.safetyTips')}
          </Link>
        </aside>

        {!unavailable ? (
          <>
            <section className="ld-block">
              <h2>{t('listing.about')}</h2>
              <p className="ld-about">{aboutText}</p>
              {longAbout ? (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setAboutOpen((v) => !v)}
                >
                  {aboutOpen ? t('listing.showLess') : t('listing.readMore')}
                </button>
              ) : null}
              <div className="ld-chips">
                {listing.traits.map((trait) => (
                  <span key={trait} className="chip chip-info">
                    {localizeTrait(trait, tOr, locale)}
                  </span>
                ))}
              </div>
            </section>

            {parents.length ? (
              <section className="ld-block">
                <h2>{t('market.parents')}</h2>
                <div className="ld-parents">
                  {parents.map((parent) => (
                    <article key={parent.id} className="card ld-parent">
                      <img src={parent.photo} alt="" />
                      <div>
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
                        <div className="ld-parent-chips">
                          {(parent.health || []).map((item) => (
                            <span key={item} className="chip chip-neutral">
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="ld-block">
              <div className="ld-block-head">
                <h2>{t('listing.healthDocs')}</h2>
                {listing.vetChecked ? (
                  <span className="chip chip-success">
                    <CheckIcon /> {t('listing.vetChecked')}
                  </span>
                ) : null}
              </div>
              {listing.documents.length ? (
                <div className="list-card card">
                  {listing.documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      className="ld-doc-row"
                      onClick={() => setPreviewDoc(doc)}
                    >
                      <span className="ld-doc-icon" aria-hidden="true">
                        {doc.type === 'image' ? <ImageIcon /> : <DocIcon />}
                      </span>
                      <span className="ld-doc-copy">
                        <strong>{doc.title}</strong>
                        <span className="caption">{doc.date}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="caption">{t('listing.noDocuments')}</p>
              )}
            </section>

            <section className="ld-block">
              <h2>{t('listing.location')}</h2>
              <div className="ld-map card">
                <div className="ld-map-art" aria-hidden="true">
                  <span className="ld-map-circle" />
                </div>
                <p className="caption">
                  <PinIcon /> {formatArea(listing.place, locale, tOr)}
                  {listing.city ? `, ${formatArea(listing.city, locale, tOr)}` : ''} ·{' '}
                  {localizeDistance(listing.distance, t, locale)}
                </p>
              </div>
            </section>

            {listing.type === 'adopt' && listing.adoptionRequirements?.length ? (
              <section className="ld-block">
                <h2>{t('listing.adoptionRequirements')}</h2>
                <ul className="ld-req card">
                  {listing.adoptionRequirements.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {listing.type === 'swap' && listing.lookingFor?.length ? (
              <section className="ld-block">
                <h2>{t('listing.lookingFor')}</h2>
                <div className="ld-chips">
                  {listing.lookingFor.map((item) => (
                    <span key={item} className="chip chip-info">
                      {item}
                    </span>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        {similar.length ? (
          <section className="ld-block">
            <h2>{t('listing.similar')}</h2>
            <div className="ld-similar">
              {similar.map((pet) => (
                <Link
                  key={pet.id}
                  to={`/marketplace/${pet.id}`}
                  className="card ld-similar-card"
                >
                  <div className="ld-similar-photo">
                    <img src={pet.photos[0]} alt="" />
                    <span className={`chip chip-${pet.tone}`}>
                      {tOr(`badges.${pet.badge}`, pet.badge)}
                    </span>
                  </div>
                  <div className="ld-similar-body">
                    <h3>{pet.title}</h3>
                    <p className="caption">
                      {formatAgeGender(pet.ageMonths, pet.gender, locale)}
                    </p>
                    <p className="price">
                      {pet.type === 'swap'
                        ? t('listing.swapBadge')
                        : formatMoneyLabel(pet.price, locale)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <button
          type="button"
          className="ld-report"
          onClick={() => navigate(`/marketplace/${listing.id}/report`)}
        >
          {t('listing.reportListing')}
        </button>
      </div>

      <div className="ld-bar">
        {listing.isOwn ? (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(`/marketplace/${listing.id}/edit`)}
            >
              {t('listing.editListing')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                showToast(
                  listing.type === 'adopt'
                    ? t('listing.markedAdopted')
                    : t('listing.markedSold'),
                )
              }
            >
              {listing.type === 'adopt' ? t('listing.markAdopted') : t('listing.markSold')}
            </button>
          </>
        ) : (
          <>
            <a
              className="icon-button ld-call"
              href={`tel:${listing.seller.phone}`}
              aria-label={t('listing.callSeller')}
            >
              <PhoneIcon />
            </a>
            <button
              type="button"
              className="btn btn-primary ld-cta"
              disabled={unavailable || requestSent}
              onClick={onPrimaryAction}
            >
              {ctaLabel()}
            </button>
          </>
        )}
      </div>

      <BottomSheet
        open={adoptSheet}
        title={t('listing.adopt.title')}
        onClose={() => setAdoptSheet(false)}
      >
        <label className="sheet-field">
          <span className="caption">{t('listing.adopt.living')}</span>
          <select value={homeType} onChange={(e) => setHomeType(e.target.value)}>
            {HOME_OPTIONS.map((id) => (
              <option key={id} value={id}>
                {t(`listing.adopt.homeOptions.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="sheet-field">
          <span className="caption">{t('listing.adopt.otherPets')}</span>
          <input
            type="text"
            value={otherPets}
            onChange={(e) => setOtherPets(e.target.value)}
            placeholder={t('listing.adopt.otherPetsPlaceholder')}
          />
        </label>
        <label className="sheet-field">
          <span className="caption">{t('listing.adopt.experience')}</span>
          <select value={experience} onChange={(e) => setExperience(e.target.value)}>
            {EXPERIENCE_OPTIONS.map((id) => (
              <option key={id} value={id}>
                {t(`listing.adopt.experienceOptions.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="sheet-field">
          <span className="caption">{t('listing.adopt.message')}</span>
          <textarea
            rows={4}
            value={adoptMessage}
            onChange={(e) => setAdoptMessage(e.target.value)}
            placeholder={t('listing.adopt.messagePlaceholder', {
              name: listing.seller.name,
            })}
          />
        </label>
        <button type="button" className="btn btn-primary" onClick={submitAdoption}>
          {t('listing.adopt.submit')}
        </button>
      </BottomSheet>

      <BottomSheet
        open={swapSheet}
        title={t('listing.swap.title')}
        onClose={() => setSwapSheet(false)}
      >
        <p className="caption sheet-copy">{t('listing.swap.copy')}</p>
        <div className="swap-picks">
          {myPets.map((pet) => (
            <button
              key={pet.id}
              type="button"
              className={`swap-pick${swapPick === pet.id ? ' on' : ''}`}
              onClick={() => setSwapPick(pet.id)}
            >
              <img src={pet.photo} alt="" />
              <span>
                <strong>{pet.name}</strong>
                <span className="caption">
                  {pet.breed} · {pet.age}
                </span>
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!swapPick}
          onClick={submitSwap}
        >
          {t('listing.swap.submit')}
        </button>
      </BottomSheet>

      <BottomSheet
        open={reportSheet}
        title={t('listing.more')}
        onClose={() => setReportSheet(false)}
      >
        <button
          type="button"
          className="sheet-action danger"
          onClick={() => {
            setReportSheet(false)
            navigate(`/marketplace/${listing.id}/report`)
          }}
        >
          {t('listing.report')}
        </button>
      </BottomSheet>

      {previewDoc ? (
        <div className="doc-preview" role="dialog" aria-modal="true" aria-label={previewDoc.title}>
          <div className="doc-preview-top">
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label={t('listing.closePreview')}
              onClick={() => setPreviewDoc(null)}
            >
              <BackIcon />
            </button>
            <h2>{previewDoc.title}</h2>
            <span className="doc-preview-spacer" />
          </div>
          <img src={previewDoc.preview} alt={previewDoc.title} />
        </div>
      ) : null}

      {fullscreen ? (
        <div
          className="ld-fullscreen"
          role="dialog"
          aria-modal="true"
          aria-label={t('listing.photoGallery')}
        >
          <div className="ld-fullscreen-top">
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label={t('listing.closeGallery')}
              onClick={() => {
                gallery.goTo(fullscreenGallery.index, false)
                setFullscreen(false)
              }}
            >
              <BackIcon />
            </button>
            <span className="ld-counter glass-chip">
              {fullscreenGallery.index + 1}/{photos.length}
            </span>
          </div>
          <div
            className="ld-fullscreen-track"
            ref={fullscreenGallery.trackRef}
            {...fullscreenGallery.handlers}
          >
            {photos.map((src) => (
              <div key={src} className="ld-fullscreen-slide">
                <img src={src} alt="" draggable={false} />
              </div>
            ))}
          </div>
          <div className="ld-fullscreen-dots" role="tablist" aria-label={t('listing.photos')}>
            {photos.map((src, index) => (
              <button
                key={src}
                type="button"
                role="tab"
                aria-selected={index === fullscreenGallery.index}
                className={index === fullscreenGallery.index ? 'on' : ''}
                aria-label={t('listing.goToPhoto', { n: index + 1 })}
                onClick={() => fullscreenGallery.goTo(index)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}


export default ListingDetail
