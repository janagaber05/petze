import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LocationSheet from '../components/LocationSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getSelectedArea, subscribeLocation } from '../data/location.js'
import { formatMoneyLabel } from '../utils/money.js'
import { formatAge, formatAgeGender, formatCount, formatDayMonth } from '../utils/localeFormat.js'
import { formatArea } from '../utils/areas.js'
import { formatBreed } from '../data/breeds.js'
import {
  BagIcon,
  BellIcon,
  CalendarIcon,
  ChevronIcon,
  PawIcon,
  PhoneIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  StethoscopeIcon,
  StarIcon,
  HeartIcon,
  StoreIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import CustomerModerationBanner from '../components/CustomerModerationBanner.jsx'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import { getAuthState } from '../services/auth.service.js'
import * as NotificationsService from '../services/notifications.service.js'
import {
  getUnreadCount,
  notifications,
  subscribeNotifications,
} from '../data/notifications.js'
import {
  getNearbyVets,
  getProviderPanelRevision,
  subscribeProviderPanel,
  trackProviderEvent,
} from '../data/providerPanel.js'
import { getPet, getPetSummaries } from '../data/pets.js'
import {
  getFeaturedStoreIds,
  isVendorBadgeVerified,
  isVendorSuspended,
  subscribeAdminModeration,
  getAdminModerationRevision,
} from '../data/adminModeration.js'
import { getAdminCmsRevision, getBanners, subscribeAdminCms } from '../data/adminCms.js'
import { getHomeStores } from '../data/stores.js'
import { getVendorRevision, subscribeVendor } from '../data/vendor.js'
import '../data/orderBridge.js'
import './Home.css'

function getHomeUnread() {
  return getUnreadCount(notifications)
}

const homePets = getPetSummaries()
const featuredPet = homePets[0]
const featuredPetFull = getPet(featuredPet?.id)

const listings = [
  {
    id: 'rex-home',
    name: 'Rex',
    ageMonths: 24,
    gender: 'Male',
    price: '2,500 EGP',
    place: 'Maadi',
    badge: 'For sale',
    tone: 'sale',
    photo: '/photos/max.jpg',
    seller: 'Hassan M.',
    sellerPhoto: '/photos/seller2.jpg',
  },
  {
    id: 'mia-home',
    name: 'Mia',
    ageMonths: 12,
    gender: 'Female',
    price: 'Free',
    place: 'Zamalek',
    badge: 'Adoption',
    tone: 'adopt',
    photo: '/photos/mia.jpg',
    seller: 'Layla K.',
    sellerPhoto: '/photos/seller1.jpg',
  },
  {
    id: 'buddy-home',
    name: 'Buddy',
    ageMonths: 8,
    gender: 'Male',
    price: '3,200 EGP',
    place: 'Nasr City',
    badge: 'For sale',
    tone: 'sale',
    photo: '/photos/buddy.jpg',
    seller: 'Omar H.',
    sellerPhoto: '/photos/seller3.jpg',
  },
]

function Tile({ label, icon, to, href, tone }) {
  const className = tone ? `tile ${tone}` : 'tile'
  const content = (
    <>
      <span className="tile-icon">{icon}</span>
      <span>{label}</span>
    </>
  )
  if (to) {
    return (
      <Link to={to} className={className}>
        {content}
      </Link>
    )
  }
  if (href) {
    return (
      <a href={href} className={className}>
        {content}
      </a>
    )
  }
  return (
    <button type="button" className={className}>
      {content}
    </button>
  )
}

function Home() {
  const live = useLiveBackend()
  const mockUnread = useSyncExternalStore(subscribeNotifications, getHomeUnread, getHomeUnread)
  const unreadQuery = useQuery({
    queryKey: ['home-unread'],
    queryFn: () => NotificationsService.getUnreadCount(),
    enabled: live,
    refetchOnWindowFocus: true,
  })
  const unreadCount = live ? unreadQuery.data || 0 : mockUnread

  useEffect(() => {
    if (!live) return undefined
    const uid = getAuthState()?.user?.id
    if (!uid) return undefined
    return subscribeChannel(`home-bell:${uid}`, {
      changes: [
        { event: '*', table: 'notifications', filter: `profile_id=eq.${uid}` },
      ],
      invalidateKeys: [['home-unread'], ['notifications']],
    })
  }, [live])

  const area = useSyncExternalStore(subscribeLocation, getSelectedArea, getSelectedArea)
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  useSyncExternalStore(subscribeAdminModeration, getAdminModerationRevision, getAdminModerationRevision)
  const cmsRev = useSyncExternalStore(subscribeAdminCms, getAdminCmsRevision, getAdminCmsRevision)
  const homeBanners = useMemo(() => getBanners('home'), [cmsRev])
  const [bannerIndex, setBannerIndex] = useState(0)
  const banner = homeBanners[bannerIndex % Math.max(homeBanners.length, 1)] || null

  useEffect(() => {
    if (homeBanners.length < 2) return undefined
    const timer = window.setInterval(() => {
      setBannerIndex((i) => (i + 1) % homeBanners.length)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [homeBanners.length])

  const featured = new Set(getFeaturedStoreIds())
  const homeStores = getHomeStores()
    .filter((store) => !isVendorSuspended(store.id))
    .filter((store) => {
      if (!area || !store.deliveryAreas?.length) return true
      const hay = String(area.name || area).toLowerCase()
      return store.deliveryAreas.some(
        (a) => hay.includes(String(a).toLowerCase()) || String(a).toLowerCase().includes(hay),
      )
    })
    .map((store) => ({
      ...store,
      verified: isVendorBadgeVerified(store.id, Boolean(store.verified)),
      featured: featured.has(store.id),
    }))
    .sort((a, b) => Number(b.featured) - Number(a.featured))
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const [searchText, setSearchText] = useState('')
  const [locOpen, setLocOpen] = useState(false)
  const vets = getNearbyVets(6)

  return (
    <div className="home">
      <CustomerModerationBanner />
      <MainHeader
        title={t('home.greeting', { name: 'Jana' })}
        subtitle={t('home.petToday', { pet: 'Luna' })}
        leading={
          <button type="button" className="pill loc" onClick={() => setLocOpen(true)}>
            <span className="pin">
              <PinIcon />
            </span>
            {formatArea(area, locale, tOr)}
            <span className="chev">
              <ChevronIcon />
            </span>
          </button>
        }
        actions={
          <>
            <Link to="/notifications" className="icon-button bell" aria-label={t('notifications.title')}>
              <BellIcon />
              {unreadCount > 0 ? <span className="bell-dot" /> : null}
            </Link>
            <Link to="/profile" className="avatar" aria-label={t('nav.profile')}>
              <img src="/photos/rex.jpg" alt="" />
            </Link>
          </>
        }
      />

      <form
        className="field search"
        onSubmit={(event) => {
          event.preventDefault()
          const q = searchText.trim()
          navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search')
        }}
      >
        <SearchIcon />
        <input
          type="search"
          placeholder={t('home.searchPlaceholder')}
          aria-label={t('home.searchAria')}
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          onFocus={() => {
            if (!searchText.trim()) navigate('/search')
          }}
        />
      </form>

      <article className="pet-card">
        <Link
          to={`/pets/${featuredPet.id}`}
          state={{ from: '/' }}
          className="pet-card-hit"
          aria-label={t('home.openProfile', { name: featuredPet.name })}
        />
        <img
          className="pet-bg"
          src="/photos/husky1.jpg"
          alt={`${featuredPet.name}, a ${featuredPet.breed}`}
        />
        <div className="pet-fade" />
        <div className="pet-copy">
          <div className="pet-copy-head">
            <p className="label">{t('home.myPet')}</p>
            <div className="pet-switcher">
              {homePets.map((pet) => (
                <Link
                  key={pet.id}
                  to={`/pets/${pet.id}`}
                  state={{ from: '/' }}
                  aria-label={t('home.openPet', { name: pet.name })}
                >
                  <img src={pet.photo} alt="" />
                </Link>
              ))}
              <Link to="/pets/new" state={{ from: '/' }} aria-label={t('home.addPetAria')}>
                <PlusIcon />
              </Link>
            </div>
          </div>
          <h2>{featuredPet.name}</h2>
          <p className="caption breed">
            {formatBreed(featuredPet.breed, locale)} · {formatAge(featuredPet.ageMonths, locale)}
          </p>
          <div className="chips">
            <span className="chip pet-chip">
              <ShieldIcon />
              {t('home.upToDate')}
            </span>
            <span className="chip pet-chip">
              <CalendarIcon />
              {featuredPetFull?.nextUp?.dateMs
                ? formatDayMonth(featuredPetFull.nextUp.dateMs, locale)
                : ''}
            </span>
          </div>
          <div className="pet-actions">
            <Link
              to={`/pets/${featuredPet.id}`}
              state={{ from: '/' }}
              className="btn btn-sm pet-btn-ghost"
            >
              {t('home.viewProfile')}
            </Link>
            <Link
              to={`/pets/${featuredPet.id}`}
              state={{ from: '/', tab: 'health' }}
              className="btn btn-sm pet-btn-light"
            >
              <PlusIcon />
              {t('home.addRecord')}
            </Link>
          </div>
        </div>
      </article>

      <section className="block">
        <div className="block-head">
          <h2>{t('home.explore')}</h2>
        </div>
        <div className="tiles">
          <Tile label={t('home.tileMarket')} icon={<StoreIcon />} to="/market" />
          <Tile label={t('home.tileOrderNow')} icon={<BagIcon />} to="/order-now" />
          <Tile label={t('nav.services')} icon={<StethoscopeIcon />} to="/services" />
          <Tile label={t('nav.sos')} icon={<PhoneIcon />} to="/sos" tone="sos-tile" />
          <Tile label={t('home.tilePlaces')} icon={<PinIcon />} to="/places" />
          <Tile label={t('nav.lostFound')} icon={<PawIcon />} to="/lost-found" />
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>{t('home.nearbyVets')}</h2>
          <Link to="/services?type=vets" className="text-link">
            {t('common.seeAll')}
          </Link>
        </div>
        <div className="scroller">
          {vets.map((vet) => (
            <Link
              to={`/services/${vet.id}`}
              className="card vet-card"
              key={vet.id}
              onClick={() => trackProviderEvent(vet.id, 'view')}
            >
              <img src={vet.photo} alt="" />
              <div className="vet-body">
                <h3>
                  {vet.name}
                  <span className="verified" aria-label={t('common.verified')}>
                    <VerifiedIcon />
                  </span>
                </h3>
                <p className="caption">{formatArea(vet.place, locale, tOr)}</p>
                <div className="rating">
                  <span className="score">
                    <StarIcon />
                    {vet.rating}
                  </span>
                  <span className="open">{t('common.openNow')}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="block" id="lost">
        <div className="block-head">
          <h2>{t('home.lostNear')}</h2>
          <Link to="/lost-found" className="text-link">
            {t('common.seeAll')}
          </Link>
        </div>
        <Link to="/lost-found/lost-rocky" className="card lost-card">
          <img src="/photos/max.jpg" alt="" />
          <div className="lost-copy">
            <span className="chip chip-danger">{t('home.lostChip')}</span>
            <h3>{t('home.maxMissing', { name: 'Rocky' })}</h3>
            <p className="caption">{t('home.lostMeta', { time: '2', dist: '1.2' })}</p>
          </div>
          <span className="btn btn-sm btn-primary help">{t('home.help')}</span>
        </Link>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>{t('home.latestMarket')}</h2>
          <Link to="/market" className="text-link">
            {t('common.seeAll')}
          </Link>
        </div>
        <div className="scroller">
          {listings.map((pet) => (
            <article className="card listing" key={pet.id}>
              <Link
                to={`/marketplace/${pet.id}`}
                className="listing-link"
                aria-label={t('home.openPet', { name: pet.name })}
              />
              <div className="listing-photo">
                <img src={pet.photo} alt="" />
                <span className={`chip chip-${pet.tone}`}>{tOr(`badges.${pet.badge}`, pet.badge)}</span>
                <button
                  type="button"
                  className="heart"
                  aria-label={t('common.saveNamed', { name: pet.name })}
                  onClick={(event) => event.stopPropagation()}
                >
                  <HeartIcon />
                </button>
              </div>
              <div className="listing-body">
                <h3>{pet.name}</h3>
                <p className="caption">{formatAgeGender(pet.ageMonths, pet.gender, locale)}</p>
                <p className="price">{formatMoneyLabel(pet.price, locale)}</p>
                <p className="where">
                  <PinIcon />
                  {formatArea(pet.place, locale, tOr)}
                </p>
                <div className="seller">
                  <img src={pet.sellerPhoto} alt="" />
                  <span>{pet.seller}</span>
                  <span className="verified" aria-label={t('common.verified')}>
                    <VerifiedIcon />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>{t('home.orderNearby')}</h2>
          <Link to="/order-now" className="text-link">
            {t('common.seeAll')}
          </Link>
        </div>
        <div className="scroller">
          {homeStores.map((store) => (
            <Link
              key={store.id}
              to={`/orders/store/${store.id}`}
              className={`card home-store-card${store.open ? '' : ' closed'}`}
            >
              <div className="home-store-cover">
                <img src={store.cover} alt="" />
                <img className="home-store-logo" src={store.logo} alt="" />
              </div>
              <div className="home-store-body">
                <h3>
                  {store.name}
                  {store.verified ? (
                    <span className="verified" aria-label={t('common.verified')}>
                      <VerifiedIcon />
                    </span>
                  ) : null}
                </h3>
                <p className="caption">
                  {tOr(`orders.storeCat.${store.category}`, store.category)} ·{' '}
                  {tOr(`store.specialty.${store.specialty}`, store.specialty)}
                </p>
                <p className="home-store-meta">
                  <StarIcon />
                  {store.rating}
                  <span>
                    ·{' '}
                    {(() => {
                      const m = String(store.eta || '').match(/(\d+)\s*[–-]\s*(\d+)/)
                      return m
                        ? t('home.etaRange', {
                            from: formatCount(m[1], locale),
                            to: formatCount(m[2], locale),
                          })
                        : store.eta
                    })()}
                  </span>
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {banner ? (
        <section className="promo" id="home-banner">
          <img key={banner.id} src={banner.image} alt="" />
          <div className="shade" />
          <div className="copy">
            <h2>{locale === 'ar' ? banner.titleAr || banner.titleEn : banner.titleEn}</h2>
            {(locale === 'ar' ? banner.subtitleAr : banner.subtitleEn) ? (
              <p className="promo-sub">{locale === 'ar' ? banner.subtitleAr : banner.subtitleEn}</p>
            ) : null}
            {banner.link ? (
              <Link to={banner.link} className="promo-btn">
                {(locale === 'ar' ? banner.ctaAr : banner.ctaEn) || t('common.seeAll')}
              </Link>
            ) : null}
          </div>
          {homeBanners.length > 1 ? (
            <div className="promo-dots" role="tablist" aria-label="Banners">
              {homeBanners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  className={i === bannerIndex % homeBanners.length ? 'on' : undefined}
                  aria-label={`Banner ${i + 1}`}
                  onClick={() => setBannerIndex(i)}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="promo" id="refill">
          <img src="/photos/food.jpg" alt="" />
          <div className="shade" />
          <div className="copy">
            <h2>{t('home.lowFood')}</h2>
            <Link to="/order-now" className="promo-btn">
              {t('home.orderIn30')}
            </Link>
          </div>
        </section>
      )}

      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  )
}

export default Home
