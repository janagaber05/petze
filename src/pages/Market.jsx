import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { MarketFilterSheet, MarketSortSheet } from '../components/MarketSheets.jsx'
import { formatMoneyLabel } from '../utils/money.js'
import { formatAgeGender, formatTimeAgo } from '../utils/localeFormat.js'
import { formatArea } from '../utils/areas.js'
import { useLiveBackend } from '../lib/env.js'
import {
  BirdIcon,
  CatIcon,
  ChatIcon,
  ChevronDownIcon,
  DogIcon,
  FishIcon,
  GridIcon,
  HeartIcon,
  KennelIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  SlidersIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import { getAdminCmsRevision, getBanners, subscribeAdminCms } from '../data/adminCms.js'
import {
  getAdminContentRevision,
  isListingVisibleInApp,
  subscribeAdminContent,
} from '../data/adminContent.js'
import { marketplaceHasUnread } from '../data/chat.js'
import {
  fetchKennels,
  getKennel,
  getKennels,
  kennelsQueryKey,
} from '../data/kennels.js'
import {
  applyMarketFilters,
  countMarketFilters,
  defaultMarketFilters,
  sortMarketListings,
} from '../data/marketFilters.js'
import {
  fetchMarketCards,
  fetchSavedListingIds,
  fetchVerifiedSellers,
  getVerifiedSellers,
  marketListingsQueryKey,
  saveListingFavorite,
  savedListingIdsQueryKey,
  unsaveListingFavorite,
  verifiedSellersQueryKey,
} from '../data/marketplace.js'
import {
  getAllShelterAdoptionCards,
  getProviderPanelRevision,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import { getSavedIds, saveItem, subscribeProfile, unsaveItem } from '../data/profile.js'
import './Market.css'

const mockSellers = getVerifiedSellers(5, getKennel)

const listings = [
  {
    id: 'golden',
    name: 'Golden Retriever',
    ageMonths: 3,
    gender: 'Male',
    price: '3,500 EGP',
    place: 'Nasr City',
    postedAtMs: Date.now() - 7200000,
    photo: '/photos/buddy.jpg',
    seller: 'Nour A.',
    sellerPhoto: '/photos/seller2.jpg',
    verified: true,
    category: 'dogs',
    mode: 'buy',
    badge: 'For sale',
    tone: 'sale',
  },
  {
    id: 'husky',
    name: 'Siberian Husky',
    ageMonths: 8,
    gender: 'Female',
    price: '5,000 EGP',
    place: 'Heliopolis',
    postedAtMs: Date.now() - 18000000,
    photo: '/photos/husky1.jpg',
    seller: 'Omar K.',
    sellerPhoto: '/photos/seller3.jpg',
    verified: true,
    category: 'dogs',
    mode: 'buy',
    badge: 'For sale',
    tone: 'sale',
  },
  {
    id: 'shorthair',
    name: 'British Shorthair',
    ageMonths: 12,
    gender: 'Female',
    price: '4,200 EGP',
    place: 'Zamalek',
    postedAtMs: Date.now() - 86400000,
    photo: '/photos/kitten.jpg',
    seller: 'Layla M.',
    sellerPhoto: '/photos/seller1.jpg',
    verified: true,
    category: 'cats',
    mode: 'buy',
    badge: 'For sale',
    tone: 'sale',
  },
  {
    id: 'bird',
    name: 'Cockatiel',
    ageMonths: 6,
    gender: 'Male',
    price: '800 EGP',
    place: 'Maadi',
    postedAtMs: Date.now() - 10800000,
    photo: '/photos/parrot.jpg',
    seller: 'Sara T.',
    sellerPhoto: '/photos/seller4.jpg',
    verified: false,
    category: 'birds',
    mode: 'buy',
    badge: 'For sale',
    tone: 'sale',
  },
  {
    id: 'lab',
    name: 'Labrador Puppy',
    ageMonths: 2,
    gender: 'Male',
    price: '4,000 EGP',
    place: 'New Cairo',
    postedAtMs: Date.now() - 21600000,
    photo: '/photos/lab.jpg',
    seller: 'Karim H.',
    sellerPhoto: '/photos/seller5.jpg',
    verified: true,
    category: 'dogs',
    mode: 'buy',
    badge: 'For sale',
    tone: 'sale',
  },
  {
    id: 'persian',
    name: 'Persian Mix Cat',
    ageMonths: 24,
    gender: 'Female',
    price: '1,200 EGP',
    place: 'Dokki',
    postedAtMs: Date.now() - 43200000,
    photo: '/photos/persian.jpg',
    seller: 'Reem H.',
    sellerPhoto: '/photos/seller4.jpg',
    verified: false,
    category: 'cats',
    mode: 'buy',
    badge: 'For sale',
    tone: 'sale',
  },
  {
    id: 'scottish',
    name: 'Scottish Fold',
    ageMonths: 5,
    gender: 'Neutered',
    price: 'Free',
    place: 'Zamalek',
    postedAtMs: Date.now() - 14400000,
    photo: '/photos/mia.jpg',
    seller: 'Mona S.',
    sellerPhoto: '/photos/seller1.jpg',
    verified: true,
    category: 'cats',
    mode: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
  },
  {
    id: 'adopt-golden',
    name: 'Golden Retriever',
    ageMonths: 24,
    gender: 'Male',
    price: 'Free',
    place: 'Maadi',
    postedAtMs: Date.now() - 86400000,
    photo: '/photos/buddy.jpg',
    seller: 'Hassan R.',
    sellerPhoto: '/photos/seller3.jpg',
    verified: true,
    category: 'dogs',
    mode: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
  },
  {
    id: 'macaw',
    name: 'Scarlet Macaw',
    ageMonths: 36,
    gender: 'Female',
    price: 'Free',
    place: 'New Cairo',
    postedAtMs: Date.now() - 172800000,
    photo: '/photos/parrot.jpg',
    seller: 'Yara N.',
    sellerPhoto: '/photos/seller4.jpg',
    verified: false,
    category: 'birds',
    mode: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
  },
  {
    id: 'adopt-max',
    name: 'Mixed Breed Dog',
    ageMonths: 12,
    gender: 'Male',
    price: 'Free',
    place: 'Nasr City',
    postedAtMs: Date.now() - 21600000,
    photo: '/photos/max.jpg',
    seller: 'Nour A.',
    sellerPhoto: '/photos/seller2.jpg',
    verified: true,
    category: 'dogs',
    mode: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
  },
  {
    id: 'swap-lab',
    name: 'Labrador Puppy',
    ageMonths: 3,
    gender: 'Male',
    price: 'Swap',
    place: 'Nasr City',
    postedAtMs: Date.now() - 7200000,
    photo: '/photos/lab.jpg',
    seller: 'Nour A.',
    sellerPhoto: '/photos/seller2.jpg',
    verified: true,
    category: 'dogs',
    mode: 'swap',
    badge: 'Swap',
    tone: 'swap',
  },
  {
    id: 'swap-persian',
    name: 'Persian Cat',
    ageMonths: 12,
    gender: 'Female',
    price: 'Swap',
    place: 'Zamalek',
    postedAtMs: Date.now() - 18000000,
    photo: '/photos/persian.jpg',
    seller: 'Omar K.',
    sellerPhoto: '/photos/seller3.jpg',
    verified: false,
    category: 'cats',
    mode: 'swap',
    badge: 'Swap',
    tone: 'swap',
  },
  {
    id: 'swap-mix',
    name: 'Border Collie',
    ageMonths: 12,
    gender: 'Male',
    price: 'Swap',
    place: 'New Cairo',
    postedAtMs: Date.now() - 86400000,
    photo: '/photos/mix.jpg',
    seller: 'Reem H.',
    sellerPhoto: '/photos/seller5.jpg',
    verified: true,
    category: 'dogs',
    mode: 'swap',
    badge: 'Swap',
    tone: 'swap',
  },
  {
    id: 'swap-kitten',
    name: 'Ginger Kitten',
    ageMonths: 4,
    gender: 'Female',
    price: 'Swap',
    place: 'Dokki',
    postedAtMs: Date.now() - 28800000,
    photo: '/photos/kitten.jpg',
    seller: 'Layla M.',
    sellerPhoto: '/photos/seller1.jpg',
    verified: true,
    category: 'cats',
    mode: 'swap',
    badge: 'Swap',
    tone: 'swap',
  },
]

const modes = [
  { id: 'buy', label: 'Buy' },
  { id: 'adopt', label: 'Adopt' },
  { id: 'swap', label: 'Swap' },
  { id: 'kennels', label: 'Kennels' },
]

const categories = [
  { id: 'all', label: 'All', icon: <GridIcon /> },
  { id: 'dogs', label: 'Dogs', icon: <DogIcon /> },
  { id: 'cats', label: 'Cats', icon: <CatIcon /> },
  { id: 'birds', label: 'Birds', icon: <BirdIcon /> },
  { id: 'fish', label: 'Fish', icon: <FishIcon /> },
]

const fallbackSlides = [
  { id: 'adopt', mode: 'adopt', photo: '/photos/feature-pup.jpg' },
  { id: 'buy', mode: 'buy', photo: '/photos/husky1.jpg' },
  { id: 'swap', mode: 'swap', photo: '/photos/kitten.jpg' },
]

function Market() {
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const location = useLocation()
  const navigate = useNavigate()
  const queryMode = new URLSearchParams(location.search).get('mode')
  const initialMode =
    location.state?.mode === 'adopt' ||
    location.state?.mode === 'swap' ||
    location.state?.mode === 'buy' ||
    location.state?.mode === 'kennels'
      ? location.state.mode
      : queryMode === 'adopt' ||
          queryMode === 'swap' ||
          queryMode === 'buy' ||
          queryMode === 'kennels'
        ? queryMode
        : 'buy'
  const [mode, setMode] = useState(initialMode)
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const mockSavedIds = useSyncExternalStore(subscribeProfile, getSavedIds, getSavedIds)
  const [filters, setFilters] = useState(defaultMarketFilters)
  const [draftFilters, setDraftFilters] = useState(defaultMarketFilters)
  const [filterOpen, setFilterOpen] = useState(false)
  const [sort, setSort] = useState('newest')
  const [sortOpen, setSortOpen] = useState(false)
  const [featureIndex, setFeatureIndex] = useState(0)
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const contentRev = useSyncExternalStore(
    subscribeAdminContent,
    getAdminContentRevision,
    getAdminContentRevision,
  )
  const cmsRev = useSyncExternalStore(subscribeAdminCms, getAdminCmsRevision, getAdminCmsRevision)
  const shelterCards = getAllShelterAdoptionCards()

  const browseParams = useMemo(
    () => ({
      mode: mode === 'kennels' ? undefined : mode,
      type:
        mode === 'buy' ? 'sale' : mode === 'adopt' ? 'adoption' : mode === 'swap' ? 'swap' : undefined,
      species: category,
      q: search,
      priceMin: filters.priceMin,
      priceMax: filters.priceMax,
      age: filters.age,
      gender: filters.gender !== 'any' ? filters.gender : undefined,
      city: filters.area !== 'any' ? filters.area : undefined,
      sort,
      locale,
      limit: 60,
    }),
    [mode, category, search, filters, sort, locale],
  )

  const listingsQuery = useQuery({
    queryKey: marketListingsQueryKey(browseParams),
    queryFn: () => fetchMarketCards(browseParams),
    enabled: live && mode !== 'kennels',
  })
  const kennelsQuery = useQuery({
    queryKey: [...kennelsQueryKey, locale],
    queryFn: () => fetchKennels(locale),
    enabled: live,
  })
  const sellersQuery = useQuery({
    queryKey: verifiedSellersQueryKey(5),
    queryFn: () => fetchVerifiedSellers(5, locale),
    enabled: live,
  })
  const savedQuery = useQuery({
    queryKey: savedListingIdsQueryKey,
    queryFn: fetchSavedListingIds,
    enabled: live,
  })

  const kennels = live ? kennelsQuery.data || [] : getKennels()
  const sellers = live ? sellersQuery.data || [] : mockSellers
  const savedListingIds = live ? savedQuery.data || [] : mockSavedIds?.listings || []

  const featuredSlides = useMemo(() => {
    const banners = getBanners('market')
    if (!banners.length) return fallbackSlides
    const ar = locale === 'ar'
    return banners.map((b) => ({
      id: b.id,
      mode: b.linkMode || 'buy',
      photo: b.image,
      title: (ar ? b.titleAr : b.titleEn) || b.titleEn,
      text: (ar ? b.subtitleAr : b.subtitleEn) || '',
      action: (ar ? b.ctaAr : b.ctaEn) || '',
      link: b.link || '',
      custom: true,
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmsRev, locale])

  useEffect(() => {
    if (location.state?.mode) setMode(location.state.mode)
    const q = new URLSearchParams(location.search).get('mode')
    if (q === 'adopt' || q === 'swap' || q === 'buy' || q === 'kennels') setMode(q)
  }, [location.state, location.search])

  const mergedListings = useMemo(() => {
    const byId = new Map()
    if (live) {
      ;(listingsQuery.data?.items || []).forEach((pet) => byId.set(pet.id, pet))
    } else {
      listings.forEach((pet) => byId.set(pet.id, pet))
      shelterCards.forEach((pet) => byId.set(pet.id, pet))
    }
    return [...byId.values()].filter((pet) => isListingVisibleInApp(pet.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelterCards, contentRev, live, listingsQuery.data])

  const baseListings = useMemo(
    () =>
      mode === 'kennels'
        ? []
        : live
          ? mergedListings.filter(
              (pet) => category === 'all' || pet.category === category,
            )
          : mergedListings.filter(
              (pet) =>
                pet.mode === mode && (category === 'all' || pet.category === category),
            ),
    [mode, category, mergedListings, live],
  )
  const visible = useMemo(() => {
    if (live) {
      // Server already applied type/species/price/age/city/q/sort; keep client filter for verifiedOnly
      let list = baseListings
      if (filters.verifiedOnly) list = list.filter((pet) => pet.verified)
      if (filters.gender !== 'any') {
        list = list.filter((pet) => pet.gender === filters.gender)
      }
      return list
    }
    return sortMarketListings(applyMarketFilters(baseListings, filters), sort)
  }, [baseListings, filters, sort, live])
  const draftCount = useMemo(
    () =>
      live
        ? applyMarketFilters(baseListings, draftFilters).length
        : applyMarketFilters(baseListings, draftFilters).length,
    [baseListings, draftFilters, live],
  )
  const areaOptions = useMemo(
    () => [...new Set(mergedListings.map((pet) => pet.place).filter(Boolean))].sort(),
    [mergedListings],
  )
  const activeFilters = countMarketFilters(filters)
  const sortLabel = tOr(`marketOpt.${sort}`, 'Newest')
  const showKennels = mode === 'kennels'

  const feature = featuredSlides[featureIndex % featuredSlides.length]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFeatureIndex((current) => (current + 1) % featuredSlides.length)
    }, 5000)

    return () => window.clearInterval(timer)
  }, [featureIndex, featuredSlides.length])

  function isListingSaved(id) {
    return savedListingIds.includes(id)
  }

  async function toggleSaved(id) {
    if (isListingSaved(id)) {
      if (live) await unsaveListingFavorite(id)
      else unsaveItem('listings', id)
    } else if (live) {
      await saveListingFavorite(id)
    } else {
      saveItem('listings', id)
    }
    if (live) savedQuery.refetch()
  }

  function openFilters() {
    setDraftFilters(filters)
    setFilterOpen(true)
  }

  function applyFilters() {
    setFilters(draftFilters)
    setFilterOpen(false)
  }

  return (
    <div className="market">
      <MainHeader
        title={t('market.title')}
        actions={
          <>
            <Link to="/chat" className="icon-button chat-btn" aria-label={t('messages.title')}>
              <ChatIcon />
              {marketplaceHasUnread() ? <span className="chat-dot" /> : null}
            </Link>
            <Link to="/profile/saved" className="icon-button" aria-label={t('market.savedListings')}>
              <HeartIcon />
            </Link>
          </>
        }
      />

      <form className="field market-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('market.searchPlaceholder')}
          aria-label={t('market.searchAria')}
        />
        <button
          type="button"
          className={`search-filter${activeFilters ? ' on' : ''}`}
          aria-label={t('market.searchFilters')}
          onClick={openFilters}
        >
          <SlidersIcon />
        </button>
      </form>

      <div className="mode-tabs" role="tablist" aria-label={t('market.listingType')}>
        {modes.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={mode === item.id ? 'on' : undefined}
            onClick={() => setMode(item.id)}
          >
            {t(`market.mode.${item.id}`)}
          </button>
        ))}
      </div>

      {!showKennels ? (
        <div className="kind-row" role="tablist" aria-label={t('market.petType')}>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={category === item.id}
              className={category === item.id ? 'on' : undefined}
              onClick={() => setCategory(item.id)}
            >
              {item.icon}
              {t(`market.cat.${item.id}`)}
            </button>
          ))}
        </div>
      ) : null}

      {!showKennels ? (
        <>
          <article className="feature">
            <div className="feature-copy" key={`${feature.id}-copy`}>
              <p className="label">{t('market.featured')}</p>
              <h2>{feature.custom ? feature.title : t(`market.feature.${feature.id}.title`)}</h2>
              <p>{feature.custom ? feature.text : t(`market.feature.${feature.id}.text`)}</p>
              <button
                type="button"
                className="feature-btn"
                onClick={() => {
                  if (feature.custom && feature.link) {
                    if (feature.link.startsWith('/market')) {
                      const modeMatch = feature.link.match(/mode=(\w+)/)
                      if (modeMatch) setMode(modeMatch[1])
                      else if (feature.mode) setMode(feature.mode)
                      return
                    }
                    navigate(feature.link)
                    return
                  }
                  setMode(feature.mode)
                }}
              >
                {feature.custom
                  ? feature.action || t(`market.mode.${feature.mode}`)
                  : t(`market.feature.${feature.id}.action`)}
              </button>
            </div>
            <img
              key={`${feature.id}-photo`}
              className="feature-photo"
              src={feature.photo}
              alt={feature.custom ? feature.title : t(`market.feature.${feature.id}.alt`)}
            />
            <div className="feature-dots">
              {featuredSlides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  className={index === featureIndex % featuredSlides.length ? 'on' : undefined}
                  aria-label={t('market.showSlide', { n: index + 1 })}
                  onClick={() => setFeatureIndex(index)}
                />
              ))}
            </div>
          </article>

          <aside className="safety">
            <span className="safety-icon">
              <ShieldIcon />
            </span>
            <p>{t('market.safetyTip')}</p>
            <span className="safety-tag">{t('market.safetyTag')}</span>
          </aside>

          <section className="market-block">
            <div className="block-head">
              <h2>{t('market.verifiedSellers')}</h2>
              <Link to="/market/sellers" className="text-link">
                {t('common.seeAll')}
              </Link>
            </div>
            <div className="seller-row">
              {sellers.map((seller) => (
                <Link
                  key={seller.id}
                  to={seller.kennelId ? `/market/kennels/${seller.kennelId}` : `/marketplace/${seller.listingId}`}
                  className="seller-card"
                >
                  <div className="seller-avatar">
                    <img src={seller.photo} alt="" />
                    <span className="seller-check" aria-label={t('common.verified')}>
                      <VerifiedIcon />
                    </span>
                  </div>
                  <h3>{seller.name}</h3>
                  <p>
                    <StarIcon />
                    {seller.rating}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}

      <section className="market-block near-block">
        <div className="block-head near-head">
          <div>
            <h2>{showKennels ? t('market.kennelsNear') : t('market.nearYou')}</h2>
            <p className="near-loc">
              <PinIcon />
              {showKennels
                ? t('location.cairoGiza')
                : formatArea('Nasr City', locale, tOr)}
            </p>
          </div>
          {!showKennels ? (
            <button type="button" className="sort-btn" onClick={() => setSortOpen(true)}>
              {sortLabel}
              <ChevronDownIcon />
            </button>
          ) : null}
        </div>

        {showKennels ? (
          kennels.length ? (
            <div className="kennel-list">
              {kennels.map((kennel) => (
                <Link
                  key={kennel.id}
                  to={`/market/kennels/${kennel.id}`}
                  className="card kennel-card"
                >
                  <div className="kennel-cover">
                    <img src={kennel.cover} alt="" />
                    <img className="kennel-logo" src={kennel.logo} alt="" />
                  </div>
                  <div className="kennel-body">
                    <h3>
                      {kennel.name}
                      {kennel.verified ? (
                        <span className="verified" aria-label={t('common.verified')}>
                          <VerifiedIcon />
                        </span>
                      ) : null}
                    </h3>
                    <p className="caption">
                      <PinIcon /> {formatArea(kennel.area, locale, tOr)}
                    </p>
                    <div className="kennel-breeds">
                      {kennel.breeds.slice(0, 3).map((breed) => (
                        <span key={breed} className="chip chip-neutral">
                          {breed}
                        </span>
                      ))}
                    </div>
                    <p className="kennel-meta">
                      <span>
                        <KennelIcon />{' '}
                        {t(kennel.puppiesAvailable === 1 ? 'market.puppyAvail' : 'market.puppiesAvail', {
                          count: kennel.puppiesAvailable,
                        })}
                      </span>
                      <span>
                        <StarIcon /> {kennel.rating}
                      </span>
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="empty caption">{t('market.noKennels')}</p>
          )
        ) : visible.length ? (
          <div className="market-grid">
            {visible.map((pet) => (
              <article className="card market-card" key={pet.id}>
                <Link
                  to={`/marketplace/${pet.id}`}
                  className="market-card-link"
                  aria-label={t('home.openPet', { name: pet.name })}
                />
                <div className="market-photo">
                  <img src={pet.photo} alt="" />
                  <span className={`chip chip-${pet.tone}`}>{tOr(`badges.${pet.badge}`, pet.badge)}</span>
                  <button
                    type="button"
                    className={isListingSaved(pet.id) ? 'heart on' : 'heart'}
                    aria-label={t('common.saveNamed', { name: pet.name })}
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      toggleSaved(pet.id)
                    }}
                  >
                    <HeartIcon filled={isListingSaved(pet.id)} />
                  </button>
                </div>
                <div className="market-card-body">
                  <h3>{pet.name}</h3>
                  <p className="caption">{formatAgeGender(pet.ageMonths, pet.gender, locale)}</p>
                  <p className="price">{formatMoneyLabel(pet.price, locale)}</p>
                  <p className="where">
                    <PinIcon />
                    {formatArea(pet.place, locale, tOr)} · {formatTimeAgo(pet.postedAtMs, locale)}
                  </p>
                  <div className="seller">
                    {pet.shelterId || String(pet.sellerId || '').startsWith('shelter-') ? (
                      <Link
                        to={`/services/${pet.shelterId || pet.sellerId}`}
                        className="seller-link"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <img src={pet.sellerPhoto} alt="" />
                        <span>{pet.seller}</span>
                        {pet.verified ? (
                          <span className="seller-verified" aria-label={t('common.verified')}>
                            <VerifiedIcon />
                          </span>
                        ) : null}
                      </Link>
                    ) : (
                      <>
                        <img src={pet.sellerPhoto} alt="" />
                        <span>{pet.seller}</span>
                        {pet.verified ? (
                          <span className="seller-verified" aria-label={t('common.verified')}>
                            <VerifiedIcon />
                          </span>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty caption">{t('market.noListings')}</p>
        )}
      </section>

      <MarketFilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        draft={draftFilters}
        setDraft={setDraftFilters}
        areas={areaOptions}
        onApply={applyFilters}
        resultCount={draftCount}
      />
      <MarketSortSheet
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        value={sort}
        onSelect={(id) => {
          setSort(id)
          setSortOpen(false)
        }}
      />

      {!showKennels ? (
        <Link to="/marketplace/new" className="market-fab" aria-label={t('market.addListing')}>
          <PlusIcon />
        </Link>
      ) : null}
    </div>
  )
}

export default Market
