import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import LocationSheet from '../components/LocationSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import {
  BagIcon,
  BowlIcon,
  BrushIcon,
  ChevronIcon,
  HeartIcon,
  PillIcon,
  PinIcon,
  ReceiptIcon,
  ScooterIcon,
  SearchIcon,
  StarIcon,
  StoreIcon,
  ToyIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  categories,
  filterChips,
  promos,
  reorderItems,
} from '../data/orders.js'
import { fetchOrderNowStores, getOrderNowStores } from '../data/orderNowStores.js'
import { storesQueryKey } from '../data/stores.js'
import {
  fetchMyOrders,
  getActiveOrders,
  myOrdersQueryKey,
  subscribeMyOrders,
} from '../data/myOrders.js'
import {
  cartTotals,
  getStoreCart,
  subscribeStoreCart,
} from '../data/storeCart.js'
import { getSelectedArea, subscribeLocation } from '../data/location.js'
import '../data/orderBridge.js'
import './Orders.css'

const categoryIcons = {
  bowl: BowlIcon,
  store: StoreIcon,
  pill: PillIcon,
  toy: ToyIcon,
  brush: BrushIcon,
}

function Orders() {
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const cart = useSyncExternalStore(subscribeStoreCart, getStoreCart, getStoreCart)
  useSyncExternalStore(subscribeMyOrders, () => getActiveOrders().length, () => getActiveOrders().length)
  const { itemCount, subtotal } = useMemo(() => cartTotals(cart), [cart])
  const area = useSyncExternalStore(subscribeLocation, getSelectedArea, getSelectedArea)
  const storesQuery = useQuery({
    queryKey: storesQueryKey({ locale, area: area?.name || area }),
    queryFn: () => fetchOrderNowStores({ area: area?.name || area, locale }),
    enabled: live,
  })
  const ordersQuery = useQuery({
    queryKey: myOrdersQueryKey,
    queryFn: () => fetchMyOrders(locale),
    enabled: live,
  })
  const stores = live
    ? storesQuery.data || []
    : getOrderNowStores({ area: area?.name || area })
  const activeOrder = live
    ? (ordersQuery.data || []).find((o) => o.tab === 'active') || null
    : getActiveOrders()[0] || null
  const [locOpen, setLocOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(null)
  const [chip, setChip] = useState('sort')
  const [promoIndex, setPromoIndex] = useState(0)
  const [saved, setSaved] = useState({})
  const [loading, setLoading] = useState(true)
  const promoRef = useRef(null)
  const promoLock = useRef(false)

  useEffect(() => {
    if (live) {
      setLoading(Boolean(storesQuery.isLoading && !storesQuery.data))
      return undefined
    }
    const timer = window.setTimeout(() => setLoading(false), 700)
    return () => window.clearTimeout(timer)
  }, [live, storesQuery.isLoading, storesQuery.data])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPromoIndex((current) => (current + 1) % promos.length)
    }, 4500)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const track = promoRef.current
    if (!track) return
    const card = track.children[promoIndex]
    if (!card) return

    promoLock.current = true
    const left =
      card.getBoundingClientRect().left -
      track.getBoundingClientRect().left +
      track.scrollLeft
    track.scrollTo({ left, behavior: 'smooth' })
    const unlock = window.setTimeout(() => {
      promoLock.current = false
    }, 450)
    return () => window.clearTimeout(unlock)
  }, [promoIndex])

  const visibleStores = useMemo(() => {
    let list = stores

    if (category) {
      list = list.filter((store) => store.categoryId === category)
    }

    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter(
        (store) =>
          store.name.toLowerCase().includes(q) ||
          store.category.toLowerCase().includes(q) ||
          store.specialty.toLowerCase().includes(q),
      )
    }

    if (chip === 'free') {
      list = list.filter((store) => store.tag === 'Free delivery')
    }
    if (chip === 'fast') {
      list = list.filter((store) => store.open && !store.eta.startsWith('35'))
    }
    if (chip === 'rated') {
      list = [...list].sort((a, b) => b.rating - a.rating)
    }
    if (chip === 'offers') {
      list = list.filter((store) => Boolean(store.tag))
    }
    if (chip === 'verified') {
      list = list.filter((store) => store.verified)
    }

    return list
  }, [category, chip, query])

  function toggleSaved(id) {
    setSaved((current) => ({ ...current, [id]: !current[id] }))
  }

  return (
    <div className="orders">
      <MainHeader
        title={t('orders.title')}
        subtitle={t('orders.subtitle')}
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
            <Link to="/orders" className="icon-button" aria-label={t('profile.rows.orders')}>
              <ReceiptIcon />
            </Link>
            <Link to="/orders/cart" className="icon-button cart-btn" aria-label={t('orders.cart')}>
              <BagIcon />
              {itemCount ? <span className="cart-badge">{itemCount}</span> : null}
            </Link>
          </>
        }
      />

      <form className="field orders-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('orders.searchPlaceholder')}
          aria-label={t('orders.searchAria')}
        />
      </form>

      <div className="cat-row" role="listbox" aria-label={t('orders.categories')}>
        {categories.map((item) => {
          const Icon = categoryIcons[item.icon]
          const selected = category === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={selected}
              className={selected ? 'cat on' : 'cat'}
              onClick={() => setCategory(selected ? null : item.id)}
            >
              <span className="cat-circle">
                <Icon />
              </span>
              <span>{tOr(`orders.cat.${item.id}`, item.label)}</span>
            </button>
          )
        })}
      </div>

      {activeOrder ? (
        <article className="active-order">
          <span className="active-icon">
            <ScooterIcon />
          </span>
          <div className="active-copy">
            <strong>{activeOrder.statusLabel || t('orders.activeTitle')}</strong>
            <p>{activeOrder.eta || t('orders.activeEta', { min: 12 })}</p>
            <div className="active-bar" aria-hidden="true">
              <span style={{ width: `${(activeOrder.progress || 0.2) * 100}%` }} />
            </div>
          </div>
          <Link to={`/orders/track/${activeOrder.id}`} className="active-track">
            {t('orders.track')}
          </Link>
        </article>
      ) : null}

      <section className="orders-block">
        <div
          className="promo-track"
          ref={promoRef}
          onScroll={(event) => {
            if (promoLock.current) return
            const width = event.currentTarget.clientWidth
            const index = Math.round(event.currentTarget.scrollLeft / Math.max(width, 1))
            if (index !== promoIndex && index >= 0 && index < promos.length) {
              setPromoIndex(index)
            }
          }}
        >
          {promos.map((promo) => (
            <article className="promo-card" key={promo.id}>
              <img src={promo.photo} alt="" />
              <div className="promo-shade" />
              <div className="promo-copy">
                <h2>{tOr(`orders.promo.${promo.id}.title`, promo.title)}</h2>
                <p>{tOr(`orders.promo.${promo.id}.text`, promo.text)}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="promo-dots" aria-hidden="true">
          {promos.map((promo, index) => (
            <button
              key={promo.id}
              type="button"
              className={index === promoIndex ? 'on' : undefined}
              aria-label={t('orders.showPromo', { n: index + 1 })}
              onClick={() => setPromoIndex(index)}
            />
          ))}
        </div>
      </section>

      <div className="filter-sticky">
        <div className="filter-row">
          {filterChips.map((item) => (
            <button
              key={item.id}
              type="button"
              className={chip === item.id ? 'filter-chip on' : 'filter-chip'}
              onClick={() => setChip(item.id)}
            >
              {tOr(`orders.chip.${item.id}`, item.label)}
            </button>
          ))}
        </div>
      </div>

      <section className="orders-block">
        <div className="block-head">
          <h2>{t('orders.orderAgain')}</h2>
        </div>
        <div className="reorder-row">
          {reorderItems.map((item) => (
            <article className="card reorder-card" key={item.id}>
              <img src={item.logo} alt="" />
              <div>
                <h3>{item.store}</h3>
                <p className="caption">{item.lastItem}</p>
              </div>
              <Link to={`/orders/store/${item.storeId}`} className="btn btn-sm btn-primary">
                {t('orders.reorder')}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="orders-block popular">
        <div className="block-head">
          <h2>{t('orders.popular')}</h2>
        </div>

        {loading ? (
          <div className="store-list">
            {[1, 2, 3].map((item) => (
              <div className="store-card skeleton" key={item} aria-hidden="true">
                <div className="sk-cover" />
                <div className="sk-body">
                  <div className="sk-line" />
                  <div className="sk-line short" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleStores.length === 0 ? (
          <div className="empty-state">
            {query.trim() ? (
              <>
                <h3>{t('common.noMatches')}</h3>
                <p className="caption">{t('common.tryAnother')}</p>
              </>
            ) : (
              <>
                <h3>{t('orders.noStores')}</h3>
                <p className="caption">{t('orders.noStoresText')}</p>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setLocOpen(true)}>
                  {t('orders.changeAddress')}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="store-list">
            {visibleStores.map((store) => (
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
                  {!store.open && store.opensAt ? (
                    <span className="chip chip-neutral opens">{store.opensAt}</span>
                  ) : null}
                  <button
                    type="button"
                    className={saved[store.id] ? 'heart on' : 'heart'}
                    aria-label={t('common.saveNamed', { name: store.name })}
                    onClick={(event) => {
                      event.preventDefault()
                      toggleSaved(store.id)
                    }}
                  >
                    <HeartIcon filled={Boolean(saved[store.id])} />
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
                    <span>·</span>
                    <span>{store.deliveryFee}</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {itemCount > 0
        ? createPortal(
            <Link
              to="/orders/cart"
              className="cart-bar"
              aria-label={t('orders.viewCartAria', { count: itemCount, total: subtotal })}
            >
              <span className="cart-bar-icon">
                <BagIcon />
                <span className="cart-bar-count">{itemCount}</span>
              </span>
              <span className="cart-bar-label">
                {t('orders.viewCartBar', { count: itemCount, total: subtotal })}
              </span>
            </Link>,
            document.body,
          )
        : null}
      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  )
}

export default Orders
