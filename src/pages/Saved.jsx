import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import {
  HeartIcon,
  PinIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  fetchMarketCards,
  fetchSavedListingIds,
  getCardListings,
  marketListingsQueryKey,
  saveListingFavorite,
  savedListingIdsQueryKey,
  unsaveListingFavorite,
} from '../data/marketplace.js'
import { stores } from '../data/orders.js'
import { getPlace } from '../data/places.js'
import {
  getSavedIds,
  saveItem,
  subscribeProfile,
  unsaveItem,
} from '../data/profile.js'
import { serviceProviders, statusMeta } from '../data/services.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import './Saved.css'
import './Market.css'
import './Orders.css'
import './Services.css'

const TABS = [
  { id: 'listings', label: 'Listings' },
  { id: 'stores', label: 'Stores' },
  { id: 'services', label: 'Services' },
  { id: 'places', label: 'Places' },
]

function getSnapshot() {
  return getSavedIds()
}

function Saved() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const saved = useSyncExternalStore(subscribeProfile, getSnapshot, getSnapshot)
  const savedIdsQuery = useQuery({
    queryKey: savedListingIdsQueryKey,
    queryFn: fetchSavedListingIds,
    enabled: live,
  })
  const cardsQuery = useQuery({
    queryKey: marketListingsQueryKey({ limit: 100, locale }),
    queryFn: () => fetchMarketCards({ limit: 100, locale }),
    enabled: live,
  })
  const [tab, setTab] = useState('listings')
  const [toast, setToast] = useState('')
  const [undo, setUndo] = useState(null)

  const savedListingIds = live ? savedIdsQuery.data || [] : saved.listings
  const listings = useMemo(() => {
    if (!live) {
      return getCardListings().filter((item) => saved.listings.includes(item.id))
    }
    const cards = cardsQuery.data?.items || []
    return cards.filter((item) => savedListingIds.includes(item.id))
  }, [live, cardsQuery.data, savedListingIds, saved.listings])
  const storeList = useMemo(
    () => stores.filter((item) => saved.stores.includes(item.id)),
    [saved.stores],
  )
  const serviceList = useMemo(
    () => serviceProviders.filter((item) => saved.services.includes(item.id)),
    [saved.services],
  )
  const places = useMemo(
    () => saved.places.map((id) => getPlace(id)).filter(Boolean),
    [saved.places],
  )

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function showUndo(kind, payload, label) {
    setUndo({ kind, payload })
    setToast(t('saved.removed', { name: label }))
    window.setTimeout(() => {
      setToast('')
      setUndo(null)
    }, 3500)
  }

  async function handleUnsave(kind, id, label) {
    if (kind === 'listings' && live) {
      const removed = await unsaveListingFavorite(id)
      if (removed) {
        showUndo(kind, removed, label)
        savedIdsQuery.refetch()
      }
      return
    }
    const removed =
      kind === 'places' ? unsaveItem('places', id) : unsaveItem(kind, id)
    if (removed) showUndo(kind, removed, label)
  }

  async function handleUndo() {
    if (!undo) return
    if (undo.kind === 'listings' && live) {
      await saveListingFavorite(undo.payload)
      savedIdsQuery.refetch()
    } else if (undo.kind === 'places') {
      saveItem('places', undo.payload)
    } else {
      saveItem(undo.kind, undo.payload)
    }
    setToast('')
    setUndo(null)
  }

  const emptyMeta = {
    listings: { text: t('saved.emptyListings'), to: '/market', cta: t('saved.browseMarket') },
    stores: { text: t('saved.emptyStores'), to: '/order-now', cta: t('saved.browseOrders') },
    services: { text: t('saved.emptyServices'), to: '/services', cta: t('saved.browseServices') },
    places: { text: t('saved.emptyPlaces'), to: '/places', cta: t('saved.explorePlaces') },
  }

  let content = null
  if (tab === 'listings') {
    content = listings.length ? (
      <div className="market-grid saved-grid">
        {listings.map((pet) => (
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
                className="heart on"
                aria-label={t('saved.unsaveNamed', { name: pet.name })}
                onClick={(event) => {
                  event.preventDefault()
                  handleUnsave('listings', pet.id, pet.name)
                }}
              >
                <HeartIcon filled />
              </button>
            </div>
            <div className="market-card-body">
              <h3>{pet.name}</h3>
              <p className="caption">{pet.detail}</p>
              <p className="price">{pet.price}</p>
              <p className="where">
                <PinIcon />
                {formatArea(pet.place, locale, tOr)} · {pet.ago}
              </p>
              <div className="seller">
                <img src={pet.sellerPhoto} alt="" />
                <span>{pet.seller}</span>
                {pet.verified ? (
                  <span className="seller-verified" aria-label={t('common.verified')}>
                    <VerifiedIcon />
                  </span>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    ) : null
  } else if (tab === 'stores') {
    content = storeList.length ? (
      <div className="store-list">
        {storeList.map((store) => (
          <Link
            to={`/orders/store/${store.id}`}
            className={store.open ? 'store-card card' : 'store-card card closed'}
            key={store.id}
          >
            <div className="od-store-cover">
              <img src={store.cover} alt="" />
              {store.tag ? (
                <span className={`chip chip-${store.tagTone === 'success' ? 'success' : 'info'}`}>
                  {tOr(`orders.tag.${store.tag}`, store.tag)}
                </span>
              ) : null}
              <button
                type="button"
                className="heart on"
                aria-label={t('saved.unsaveNamed', { name: store.name })}
                onClick={(event) => {
                  event.preventDefault()
                  handleUnsave('stores', store.id, store.name)
                }}
              >
                <HeartIcon filled />
              </button>
              <img className="od-store-logo" src={store.logo} alt="" />
            </div>
            <div className="od-store-body">
              <h3>
                {store.name}
                {store.verified ? (
                  <span className="verified" aria-label={t('common.verified')}>
                    <VerifiedIcon />
                  </span>
                ) : null}
              </h3>
              <p className="caption">
                {tOr(`orders.storeCat.${store.category}`, store.category)} · {store.specialty}
              </p>
              <p className="store-meta">
                <span>
                  <StarIcon /> {store.rating} ({store.reviews})
                </span>
                <span>·</span>
                <span>{store.eta}</span>
              </p>
            </div>
          </Link>
        ))}
      </div>
    ) : null
  } else if (tab === 'services') {
    content = serviceList.length ? (
      <div className="saved-services">
        {serviceList.map((provider) => {
          const status = statusMeta(provider.status)
          return (
            <article className="svc-card card" key={provider.id}>
              <Link to={`/services/${provider.id}`} className="svc-card-main">
                <img src={provider.photo} alt="" className="svc-card-photo" />
                <div className="svc-card-body">
                  <h3>
                    {provider.name}
                    {provider.verified ? (
                      <span className="verified" aria-label={t('common.verified')}>
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </h3>
                  <p className="caption">
                    {tOr(`services.type.${provider.typeLabel}`, provider.typeLabel)} · {provider.specialty}
                  </p>
                  <p className="svc-card-meta">
                    <span>
                      <StarIcon /> {provider.rating} ({provider.reviews})
                    </span>
                    <span>· {provider.distanceKm} {t('common.km')}</span>
                    <span>· {provider.place}</span>
                  </p>
                  <span className={`chip svc-status ${status.tone}`}>{tOr(`services.status.${provider.status}`, status.label)}</span>
                </div>
              </Link>
              <button
                type="button"
                className="icon-button saved-unsave"
                aria-label={t('saved.unsaveNamed', { name: provider.name })}
                onClick={() => handleUnsave('services', provider.id, provider.name)}
              >
                <HeartIcon filled />
              </button>
            </article>
          )
        })}
      </div>
    ) : null
  } else {
    content = places.length ? (
      <div className="saved-places">
        {places.map((place) => (
          <article key={place.id} className="card saved-place">
            <Link to={`/places/${place.id}`} className="saved-place-link" aria-label={t('home.openPet', { name: place.name })}>
              <img src={place.photo} alt="" />
              <div>
                <strong>
                  {place.name}
                  {place.verified ? (
                    <span className="verified" aria-label={t('common.verified')}>
                      <VerifiedIcon />
                    </span>
                  ) : null}
                </strong>
                <p className="caption">
                  <PinIcon /> {tOr(`places.cat.${place.categoryLabel}`, place.categoryLabel)} · {formatArea(place.area, locale, tOr)}
                </p>
                <p className="caption">
                  <StarIcon /> {place.rating} · {place.distanceKm} {t('common.km')}
                </p>
              </div>
            </Link>
            <button
              type="button"
              className="icon-button saved-unsave"
              aria-label={t('saved.unsaveNamed', { name: place.name })}
              onClick={() => handleUnsave('places', place.id, place.name)}
            >
              <HeartIcon filled />
            </button>
          </article>
        ))}
      </div>
    ) : null
  }

  const empty = emptyMeta[tab]
  const isEmpty = !content

  return (
    <div className="saved-page">
      {toast ? (
        <div className="saved-toast" role="status">
          <span>{toast}</span>
          {undo ? (
            <button type="button" onClick={handleUndo}>
              {t('common.undo')}
            </button>
          ) : null}
        </div>
      ) : null}

      <SubHeader
        title={t('saved.title')}
        onBack={goBack}
      />

      <div className="segment saved-tabs" role="tablist" aria-label={t('saved.categories')}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'on' : undefined}
            onClick={() => setTab(item.id)}
          >
            {t(`saved.tab.${item.id}`)}
          </button>
        ))}
      </div>

      <div className="saved-body">
        {isEmpty ? (
          <div className="saved-empty card">
            <p>{empty.text}</p>
            <Link to={empty.to} className="btn btn-sm btn-primary">
              {empty.cta}
            </Link>
          </div>
        ) : (
          content
        )}
      </div>
    </div>
  )
}

export default Saved
