import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import LocationSheet from '../components/LocationSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import MapPinSheet, { mapCenterFromCity } from '../components/MapPinSheet.jsx'
import { getProfile } from '../data/profile.js'
import PhotoPicker from '../components/PhotoPicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { shareContent } from '../utils/share.js'
import { formatBreed, formatColor } from '../data/breeds.js'
import { formatArea } from '../utils/areas.js'
import { formatCount, formatGender, formatTimeAgo } from '../utils/localeFormat.js'
import {
  BellIcon,
  ClockIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  ShareIcon,
  SlidersIcon,
} from '../components/Icons.jsx'
import {
  fetchLostFoundPosts,
  filterLostFoundPosts,
  lostFoundChips,
  lostFoundModes,
  lostFoundPostsQueryKey,
  getLostFoundPosts,
  shareLostFoundPostLive,
  subscribeLostFound,
} from '../data/lostFound.js'
import { getPetSummaries } from '../data/pets.js'
import { getSelectedArea, subscribeLocation } from '../data/location.js'
import './LostFound.css'

const MODE_TAG = {
  lost: { className: 'lf-tag-lost' },
  found: { className: 'lf-tag-found' },
  reunited: { className: 'lf-tag-reunited' },
}

function LostFoundSkeleton() {
  const { t } = useLocale()
  return (
    <div className="lf-page lf-loading" aria-busy="true" aria-label={t('lostFound.loading')}>
      <div className="skeleton lf-skel-bar" />
      <div className="skeleton lf-skel-alert" />
      <div className="skeleton lf-skel-segment" />
      <div className="skeleton lf-skel-search" />
      <div className="skeleton lf-skel-map" />
      {[0, 1].map((i) => (
        <div key={i} className="card lf-card">
          <div className="skeleton lf-skel-photo" />
          <div className="lf-skel-lines">
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton short" />
          </div>
        </div>
      ))}
    </div>
  )
}

function LostFound() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const location = useLocation()
  const userPets = getPetSummaries()
  const mockPosts = useSyncExternalStore(
    subscribeLostFound,
    getLostFoundPosts,
    getLostFoundPosts,
  )
  const postsQuery = useQuery({
    queryKey: lostFoundPostsQueryKey({ locale }),
    queryFn: () => fetchLostFoundPosts({ locale }),
    enabled: live,
  })
  const posts = live ? postsQuery.data || [] : mockPosts

  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState(
    location.state?.mode === 'found' || location.state?.mode === 'reunited'
      ? location.state.mode
      : 'lost',
  )
  const [query, setQuery] = useState('')
  const [chips, setChips] = useState(['all'])
  const area = useSyncExternalStore(subscribeLocation, getSelectedArea, getSelectedArea)
  const [locOpen, setLocOpen] = useState(false)
  const { showToast } = useToast()
  const [pinOpen, setPinOpen] = useState(false)
  const [sightingPin, setSightingPin] = useState(null)
  const [sightingPhotos, setSightingPhotos] = useState([])
  const [alertsOn, setAlertsOn] = useState(true)
  const [locationOn, setLocationOn] = useState(true)
  const [composeOpen, setComposeOpen] = useState(false)
  const [pickPetOpen, setPickPetOpen] = useState(false)
  const [sightingOpen, setSightingOpen] = useState(false)
  const [sightingPost, setSightingPost] = useState(null)
  const [sightingNote, setSightingNote] = useState('')
  const [sightingTime, setSightingTime] = useState('Just now')
  const [sightingSent, setSightingSent] = useState(false)

  useEffect(() => {
    if (live) {
      setLoading(postsQuery.isLoading)
      return undefined
    }
    const id = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(id)
  }, [live, postsQuery.isLoading])

  const results = useMemo(
    () => filterLostFoundPosts({ posts, mode, query, chips }),
    [posts, mode, query, chips],
  )
  const pins = useMemo(
    () =>
      (mode === 'reunited' ? posts.filter((p) => p.mode === 'lost') : posts.filter((p) => p.mode === mode)).slice(
        0,
        5,
      ),
    [posts, mode],
  )
  const stories = useMemo(() => posts.filter((p) => p.mode === 'reunited'), [posts])

  function toggleChip(id) {
    if (id === 'all') {
      setChips(['all'])
      return
    }
    setChips((prev) => {
      const withoutAll = prev.filter((c) => c !== 'all')
      const next = withoutAll.includes(id)
        ? withoutAll.filter((c) => c !== id)
        : [...withoutAll, id]
      return next.length ? next : ['all']
    })
  }

  function openSighting(post, event) {
    event.preventDefault()
    event.stopPropagation()
    setSightingPost(post)
    setSightingNote('')
    setSightingTime('Just now')
    setSightingPin(null)
    setSightingPhotos([])
    setSightingSent(false)
    setSightingOpen(true)
  }

  async function sharePost(post, event) {
    event.preventDefault()
    event.stopPropagation()
    const result = await shareContent({
      title: t('lostFound.shareTitle', { name: post.name }),
      text: t('lostFound.shareText', { name: post.name, area: post.area }),
      url: `${window.location.origin}/lost-found/${post.id}`,
    })
    if (live) shareLostFoundPostLive(post.id).catch(() => {})
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  function startLostFlow() {
    setComposeOpen(false)
    if (userPets.length) {
      setPickPetOpen(true)
      return
    }
    navigate('/lost-found/new?type=lost')
  }

  function pickPet(petId) {
    setPickPetOpen(false)
    navigate(`/lost-found/new?type=lost&pet=${petId}`)
  }

  function submitSighting() {
    setSightingSent(true)
    window.setTimeout(() => {
      setSightingOpen(false)
      setSightingPost(null)
      setSightingSent(false)
    }, 1200)
  }

  if (loading) return <LostFoundSkeleton />

  return (
    <div className="lf-page">
      <MainHeader
        title={t('nav.lostFound')}
        actions={
          <>
            <Link to="/profile/lost-found" className="glass-btn lf-my-posts">
              {t('lostFound.myPosts')}
            </Link>
            <button type="button" className="lf-location" aria-label={t('services.changeLocation')} onClick={() => setLocOpen(true)}>
              <PinIcon />
              {formatArea(area, locale, tOr)}
            </button>
          </>
        }
      />

      <section className="lf-alert">
        <span className="lf-alert-icon" aria-hidden="true">
          <BellIcon />
        </span>
        <p>{t('lostFound.alerts', { km: 3 })}</p>
        <button
          type="button"
          className={`toggle${alertsOn ? ' on' : ''}`}
          aria-pressed={alertsOn}
          aria-label={t('lostFound.toggleAlerts')}
          onClick={() => setAlertsOn((v) => !v)}
        >
          <span className="toggle-knob" />
        </button>
      </section>

      <div className="segment lf-modes" role="tablist" aria-label={t('lostFound.boardMode')}>
        {lostFoundModes.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={mode === item.id ? 'on' : ''}
            onClick={() => setMode(item.id)}
          >
            {t(`lostFound.mode.${item.id}`)}
          </button>
        ))}
      </div>

      <form className="field lf-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('lostFound.searchPlaceholder')}
          aria-label={t('lostFound.searchAria')}
        />
        <button
          type="button"
          className="icon-button lf-filter-btn"
          aria-label={t('services.openFilters')}
          onClick={() => showToast(t('lostFound.useChips'))}
        >
          <SlidersIcon />
        </button>
      </form>

      <div className="lf-chips" role="listbox" aria-label={t('services.quickFilters')}>
        {lostFoundChips.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={chips.includes(item.id)}
            className={`chip${chips.includes(item.id) ? ' on' : ''}`}
            onClick={() => toggleChip(item.id)}
          >
            {t(`lostFound.chip.${item.id}`)}
          </button>
        ))}
      </div>

      {!locationOn ? (
        <section className="lf-location-card card">
          <PinIcon />
          <div>
            <strong>{t('lostFound.locationOff')}</strong>
            <p className="caption">{t('lostFound.locationOffText')}</p>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setLocationOn(true)}>
            {t('common.enable')}
          </button>
        </section>
      ) : null}

      {mode !== 'reunited' ? (
        <section className="card lf-map" aria-label={t('lostFound.mapPreview')}>
          <div className="lf-map-art" aria-hidden="true">
            <span className="lf-user-dot" />
            {pins.map((pin, index) => (
              <span
                key={pin.id}
                className={`lf-map-pin ${pin.mode}`}
                style={{
                  insetBlockStart: `${22 + (index % 3) * 28}%`,
                  insetInlineStart: `${18 + index * 14}%`,
                }}
              >
                <img src={pin.photo} alt="" />
              </span>
            ))}
          </div>
          <Link to="/lost-found/map" className="glass-btn lf-map-open">
            {t('lostFound.openMap')}
          </Link>
        </section>
      ) : null}

      <section className="lf-list" aria-label={t(`lostFound.mode.${mode}`)}>
        {results.length ? (
          results.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onSighting={openSighting}
              onShare={sharePost}
            />
          ))
        ) : (
          <div className="lf-empty">
            <h2>
              {t(`lostFound.empty.${mode}`)}
            </h2>
            <p className="caption">{t('lostFound.emptyHint')}</p>
          </div>
        )}
      </section>

      {mode === 'lost' || mode === 'reunited' ? (
        <section className="lf-stories-block">
          <div className="lf-stories-head">
            <h2>{t('lostFound.stories')}</h2>
          </div>
          <div className="lf-stories">
            {stories.map((story) => {
              const title =
                locale === 'ar' && (story.titleAr || story.storyTitleAr)
                  ? story.titleAr || story.storyTitleAr
                  : story.storyTitle
              const caption =
                locale === 'ar' && (story.subtitleAr || story.storyCaptionAr)
                  ? story.subtitleAr || story.storyCaptionAr
                  : story.storyCaption
              return (
                <Link
                  key={story.id}
                  to={`/lost-found/${story.id}`}
                  className="lf-story"
                  aria-label={title}
                >
                  <img src={story.photo} alt="" />
                  <span className="lf-story-fade" aria-hidden="true" />
                  <span className="lf-story-copy">
                    <strong>{title}</strong>
                    <span>{caption}</span>
                  </span>
                </Link>
              )
            })}
          </div>
        </section>
      ) : null}

      <button
        type="button"
        className="lf-fab"
        aria-label={t('lostFound.createPost')}
        onClick={() => setComposeOpen(true)}
      >
        <PlusIcon />
      </button>

      <BottomSheet open={composeOpen} title={t('lostFound.newPost')} onClose={() => setComposeOpen(false)}>
        <div className="lf-compose">
          <button type="button" className="lf-compose-card lost" onClick={startLostFlow}>
            <strong>{t('lostFound.iLost')}</strong>
            <span className="caption">{t('lostFound.iLostSub')}</span>
          </button>
          <button
            type="button"
            className="lf-compose-card found"
            onClick={() => {
              setComposeOpen(false)
              navigate('/lost-found/new?type=found')
            }}
          >
            <strong>{t('lostFound.iFound')}</strong>
            <span className="caption">{t('lostFound.iFoundSub')}</span>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={pickPetOpen} title={t('lostFound.whichPet')} onClose={() => setPickPetOpen(false)}>
        <div className="lf-pet-picks">
          {userPets.map((pet) => (
            <button
              key={pet.id}
              type="button"
              className="lf-pet-pick"
              onClick={() => pickPet(pet.id)}
            >
              <img src={pet.photo} alt="" />
              <span>
                <strong>{pet.name}</strong>
                <span className="caption">{pet.breed}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setPickPetOpen(false)
              navigate('/lost-found/new?type=lost')
            }}
          >
            {t('lostFound.someoneElse')}
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={sightingOpen}
        title={
          sightingPost?.mode === 'found'
            ? t('lostFound.thisIsMine')
            : t('lostFound.ivSeen', { name: sightingPost?.name || t('lostFound.thisPet') })
        }
        onClose={() => setSightingOpen(false)}
      >
        {sightingSent ? (
          <p className="lf-sighting-done">{t('lostFound.sent')}</p>
        ) : (
          <div className="lf-sighting">
            <label className="lf-sighting-field">
              <span className="label">{t('common.location')}</span>
              <button type="button" className="lf-sighting-map" onClick={() => setPinOpen(true)}>
                <PinIcon />
                {sightingPin
                  ? t('lostFound.pinSet', {
                      lat: sightingPin.lat.toFixed(4),
                      lng: sightingPin.lng.toFixed(4),
                    })
                  : t('lostFound.dropPin', { area: formatArea(area, locale, tOr) })}
              </button>
            </label>
            <label className="lf-sighting-field">
              <span className="label">{t('lostFound.when')}</span>
              <div className="lf-time-chips">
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
            </label>
            <label className="lf-sighting-field">
              <span className="label">{t('lostFound.photoOptional')}</span>
              <PhotoPicker
                photos={sightingPhotos}
                onChange={setSightingPhotos}
                max={3}
                kind="lost_found_photo"
              />
            </label>
            <label className="lf-sighting-field">
              <span className="label">{t('common.note')}</span>
              <textarea
                rows={3}
                value={sightingNote}
                onChange={(event) => setSightingNote(event.target.value)}
                placeholder={t('lostFound.notePlaceholder')}
              />
            </label>
            <button type="button" className="btn btn-primary lf-sighting-send" onClick={submitSighting}>
              {t('lostFound.sendOwner')}
            </button>
          </div>
        )}
      </BottomSheet>
      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
      <MapPinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={setSightingPin}
        title={t('lostFound.whereSeen')}
        initialCenter={mapCenterFromCity(getSelectedArea() || getProfile()?.area) || undefined}
      />
    </div>
  )
}

function PostCard({ post, onSighting, onShare }) {
  const { t, tOr, locale } = useLocale()
  const tag = MODE_TAG[post.mode]
  const cta =
    post.mode === 'found'
      ? t('lostFound.thisIsMine')
      : post.mode === 'lost'
        ? t('lostFound.ivSeenThis')
        : t('lostFound.viewStory')
  const description =
    locale === 'ar' && post.descriptionAr ? post.descriptionAr : post.description

  return (
    <article className="card lf-card">
      <Link to={`/lost-found/${post.id}`} className="lf-card-link" aria-label={t('home.openPet', { name: post.name })} />
      <div className="lf-card-photo">
        <img src={post.photo} alt="" />
        <span className={`chip ${tag.className}`}>{t(`lostFound.mode.${post.mode}`)}</span>
      </div>
      <div className="lf-card-body">
        <h3>{post.name}</h3>
        <p className="caption">
          {formatBreed(post.breed, locale)} · {formatColor(post.color, locale)} ·{' '}
          {formatGender(post.gender, locale)}
        </p>
        <p className="lf-info-row">
          <span>
            <PinIcon /> {formatArea(post.area, locale, tOr)}
          </span>
          <span>
            <ClockIcon />{' '}
            {post.postedAtMs ? formatTimeAgo(post.postedAtMs, locale) : post.ago}
          </span>
          <span>
            {post.distanceKm} {t('common.km')}
          </span>
        </p>
        {post.rewardEgp ? (
          <span className="chip lf-reward">
            {t('lostFound.reward', { amount: formatCount(post.rewardEgp, locale) })}
          </span>
        ) : null}
        <p className="lf-desc">{description}</p>
        <div className="lf-actions">
          {post.mode === 'reunited' ? (
            <Link to={`/lost-found/${post.id}`} className="btn btn-primary lf-cta">
              {cta}
            </Link>
          ) : (
            <button type="button" className="btn btn-primary lf-cta" onClick={(e) => onSighting(post, e)}>
              {cta}
            </button>
          )}
          <button
            type="button"
            className="icon-button lf-share"
            aria-label={t('common.shareNamed', { name: post.name })}
            onClick={(e) => onShare(post, e)}
          >
            <ShareIcon />
          </button>
        </div>
        <p className="caption lf-seen">
          {t('lostFound.seen', { shares: post.shares, sightings: post.sightings })}
        </p>
      </div>
    </article>
  )
}

export default LostFound
