import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { SearchIcon, StarIcon, VerifiedIcon } from '../components/Icons.jsx'
import { getCardListings } from '../data/marketplace.js'
import { serviceProviders } from '../data/services.js'
import { getOrderNowStores } from '../data/orderNowStores.js'
import '../data/orderBridge.js'
import { places } from '../data/places.js'
import { getLostFoundPosts } from '../data/lostFound.js'
import './Search.css'

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'pets', label: 'Pets' },
  { id: 'services', label: 'Services' },
  { id: 'stores', label: 'Stores' },
  { id: 'places', label: 'Places' },
  { id: 'lost', label: 'Lost pets' },
]

const RECENT_KEY = 'petze.recentSearches'

function readRecent() {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

function writeRecent(list) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)))
  } catch {
    // ignore
  }
}

function Search() {
  const { t } = useLocale()
  const [params] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [tab, setTab] = useState('all')
  const [recent, setRecent] = useState(readRecent)

  const q = query.trim().toLowerCase()

  const results = useMemo(() => {
    if (!q) return []

    const pets = getCardListings()
      .filter(
        (item) =>
          (item.name || item.title || '').toLowerCase().includes(q) ||
          item.place?.toLowerCase().includes(q) ||
          item.seller?.toLowerCase().includes(q),
      )
      .map((item) => ({
        id: `pet-${item.id}`,
        type: 'pets',
        title: item.name || item.title,
        meta: `${item.place} · ${item.price}`,
        to: `/marketplace/${item.id}`,
        photo: item.photo,
        verified: item.verified,
      }))

    const services = serviceProviders
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.category?.toLowerCase().includes(q) ||
          item.area?.toLowerCase().includes(q),
      )
      .map((item) => ({
        id: `svc-${item.id}`,
        type: 'services',
        title: item.name,
        meta: `${item.categoryLabel || item.category} · ${item.area}`,
        to: `/services/${item.id}`,
        photo: item.photo,
        verified: item.verified,
        rating: item.rating,
      }))

    const storeResults = getOrderNowStores()
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.category?.toLowerCase().includes(q) ||
          item.specialty?.toLowerCase().includes(q),
      )
      .map((item) => ({
        id: `store-${item.id}`,
        type: 'stores',
        title: item.name,
        meta: `${item.category} · ${item.eta}`,
        to: `/orders/store/${item.id}`,
        photo: item.logo || item.cover,
        verified: item.verified,
      }))

    const placeResults = (places || [])
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.area?.toLowerCase().includes(q) ||
          item.category?.toLowerCase().includes(q),
      )
      .map((item) => ({
        id: `place-${item.id}`,
        type: 'places',
        title: item.name,
        meta: `${item.categoryLabel || item.category} · ${item.area}`,
        to: `/places/${item.id}`,
        photo: item.photos?.[0] || item.photo,
        verified: item.verified,
      }))

    const lost = getLostFoundPosts()
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.breed?.toLowerCase().includes(q) ||
          item.area?.toLowerCase().includes(q),
      )
      .map((item) => ({
        id: `lost-${item.id}`,
        type: 'lost',
        title: item.name,
        meta: `${t(`lostFound.mode.${item.mode}`)} · ${item.area}`,
        to: `/lost-found/${item.id}`,
        photo: item.photo,
      }))

    const all = [...pets, ...services, ...storeResults, ...placeResults, ...lost]
    if (tab === 'all') return all
    return all.filter((item) => item.type === tab)
  }, [q, tab, t])

  function commitSearch(value) {
    const next = value.trim()
    if (!next) return
    const list = [next, ...recent.filter((item) => item.toLowerCase() !== next.toLowerCase())]
    setRecent(list)
    writeRecent(list)
  }

  function onSubmit(event) {
    event.preventDefault()
    commitSearch(query)
  }

  return (
    <div className="search-page">
      <SubHeader title={t('common.search')} backTo="/" />

      <form className="field search-field" onSubmit={onSubmit}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('search.placeholder')}
          aria-label={t('search.aria')}
          autoFocus
        />
      </form>

      <div className="search-tabs" role="tablist" aria-label={t('search.types')}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            className={`chip${tab === item.id ? ' on' : ''}`}
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {t(`search.tab.${item.id}`)}
          </button>
        ))}
      </div>

      {!q ? (
        <section className="search-recent">
          <h2>{t('search.recent')}</h2>
          {recent.length ? (
            <div className="search-recent-list">
              {recent.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="search-recent-item"
                  onClick={() => {
                    setQuery(item)
                    commitSearch(item)
                  }}
                >
                  <SearchIcon />
                  {item}
                </button>
              ))}
            </div>
          ) : (
            <p className="caption search-empty-copy">{t('search.recentEmpty')}</p>
          )}
        </section>
      ) : results.length ? (
        <section className="search-results">
          {results.map((item) => (
            <Link key={item.id} to={item.to} className="search-result card" onClick={() => commitSearch(query)}>
              {item.photo ? <img src={item.photo} alt="" /> : <span className="search-result-fallback" />}
              <div>
                <strong>
                  {item.title}
                  {item.verified ? (
                    <span className="verified" aria-label={t('common.verified')}>
                      <VerifiedIcon />
                    </span>
                  ) : null}
                </strong>
                <p className="caption">{item.meta}</p>
                {item.rating ? (
                  <p className="caption search-rating">
                    <StarIcon /> {item.rating}
                  </p>
                ) : null}
              </div>
            </Link>
          ))}
        </section>
      ) : (
        <section className="search-empty">
          <h2>{t('search.noResults')}</h2>
          <p className="caption">{t('search.noResultsText')}</p>
        </section>
      )}
    </div>
  )
}

export default Search
