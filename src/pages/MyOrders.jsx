import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ScooterIcon,
  SearchIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  fetchMyOrders,
  getActiveOrders,
  getMyOrders,
  getPastOrders,
  buildReorderCart,
  myOrdersQueryKey,
  subscribeMyOrders,
} from '../data/myOrders.js'
import { setStoreCart } from '../data/storeCart.js'
import { formatMoney } from '../utils/money.js'
import { formatCount, formatDateTime } from '../utils/localeFormat.js'
import SubHeader from '../components/SubHeader.jsx'
import './MyOrders.css'

function getSnapshot() {
  return getMyOrders()
}

function statusTone(status) {
  if (status === 'delivered') return 'success'
  if (status === 'cancelled') return 'neutral'
  if (status === 'refunded') return 'amber'
  return 'info'
}

function statusKey(status) {
  return String(status || '')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/-/g, '_')
}

function MyOrdersSkeleton() {
  return (
    <div className="myo-list" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="myo-skel card">
          <span className="skeleton myo-skel-line" />
          <span className="skeleton myo-skel-line short" />
          <span className="skeleton myo-skel-thumbs" />
        </div>
      ))}
    </div>
  )
}

function MyOrders() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeMyOrders, getSnapshot, getSnapshot)
  const ordersQuery = useQuery({
    queryKey: myOrdersQueryKey,
    queryFn: () => fetchMyOrders(locale),
    enabled: live,
  })
  const [tab, setTab] = useState('active')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [toast, setToast] = useState('')
  const [pull, setPull] = useState(0)
  const scrollRef = useRef(null)
  const pullRef = useRef(null)

  useEffect(() => {
    if (live) {
      setLoading(Boolean(ordersQuery.isLoading && !ordersQuery.data))
      return undefined
    }
    const timer = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(timer)
  }, [live, ordersQuery.isLoading, ordersQuery.data])

  const liveOrders = ordersQuery.data || []
  const active = live
    ? liveOrders.filter((o) => o.tab === 'active')
    : getActiveOrders()
  const past = useMemo(() => {
    const list = live
      ? liveOrders.filter((o) => o.tab === 'past')
      : getPastOrders()
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (order) =>
        order.storeName.toLowerCase().includes(q) ||
        order.items.some((item) => item.name.toLowerCase().includes(q)),
    )
  }, [query, live, liveOrders])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  function refresh() {
    setRefreshing(true)
    if (live) {
      ordersQuery.refetch().finally(() => setRefreshing(false))
      return
    }
    window.setTimeout(() => setRefreshing(false), 650)
  }

  function onPullStart(event) {
    const node = scrollRef.current
    if (!node || node.scrollTop > 0) return
    pullRef.current = { startY: event.touches[0].clientY, active: true }
  }

  function onPullMove(event) {
    const state = pullRef.current
    const node = scrollRef.current
    if (!state?.active || !node || node.scrollTop > 0) {
      setPull(0)
      return
    }
    const dy = event.touches[0].clientY - state.startY
    if (dy > 0) setPull(Math.min(64, dy * 0.4))
  }

  function onPullEnd() {
    const should = pull > 42
    pullRef.current = null
    setPull(0)
    if (should) refresh()
  }

  function localizeStatus(order) {
    const key = statusKey(order.status)
    return tOr(`myOrders.status.${key}`, order.statusLabel || order.status)
  }

  function localizeEta(order) {
    const min = order.etaMinutes
    if (min == null) return order.eta || ''
    const kind = order.etaKind || (statusKey(order.status) === 'preparing' ? 'ready' : 'arriving')
    return kind === 'ready'
      ? t('myOrders.readyIn', { min: formatCount(min, locale) })
      : t('myOrders.arrivingIn', { min: formatCount(min, locale) })
  }

  function itemsLabel(count) {
    if (count === 1) return t('myOrders.itemsOne')
    return t('myOrders.items', { count: formatCount(count, locale) })
  }

  function reorder(order) {
    const next = buildReorderCart(order)
    if (!next.items.length) {
      setToast(
        next.unavailable.length
          ? t('myOrders.unavailable', { names: next.unavailable.map((item) => item.name).join(', ') })
          : t('myOrders.nothingReorder'),
      )
      return
    }
    setStoreCart({
      storeId: next.storeId,
      promoCode: null,
      items: next.items,
    })
    if (next.unavailable.length) {
      setToast(
        t('myOrders.skipped', { names: next.unavailable.map((item) => item.name).join(', ') }),
      )
    }
    navigate('/orders/cart')
  }

  const list = tab === 'active' ? active : past
  const empty = !loading && !refreshing && list.length === 0

  return (
    <div className="myo-page">
      {toast ? (
        <div className="myo-toast" role="status">
          {toast}
          <button type="button" onClick={() => setToast('')}>
            {t('myOrders.ok')}
          </button>
        </div>
      ) : null}

      <SubHeader title={t('myOrders.title')} onBack={goBack} />

      <div className="segment myo-tabs" role="tablist" aria-label={t('myOrders.tabsAria')}>
        {[
          { id: 'active', label: t('myOrders.active') },
          { id: 'past', label: t('myOrders.past') },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'on' : ''}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'past' ? (
        <form className="field myo-search" onSubmit={(event) => event.preventDefault()}>
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('myOrders.searchPlaceholder')}
            aria-label={t('myOrders.searchAria')}
          />
        </form>
      ) : null}

      <div
        className="myo-scroll"
        ref={scrollRef}
        onTouchStart={onPullStart}
        onTouchMove={onPullMove}
        onTouchEnd={onPullEnd}
      >
        <div
          className={`myo-refresh${pull > 8 || refreshing ? ' show' : ''}`}
          style={{ height: pull || (refreshing ? 32 : 0) }}
        >
          <span className="caption">{refreshing ? t('myOrders.refreshing') : t('myOrders.pull')}</span>
        </div>

        {loading || refreshing ? (
          <MyOrdersSkeleton />
        ) : empty ? (
          <div className="myo-empty">
            <span className="myo-empty-icon" aria-hidden="true">
              <ScooterIcon />
            </span>
            <h2>{tab === 'active' ? t('myOrders.emptyActive') : t('myOrders.emptyPast')}</h2>
            <p className="caption">{t('myOrders.emptyText')}</p>
            <Link to="/order-now" className="btn btn-primary">
              {t('myOrders.orderNow')}
            </Link>
          </div>
        ) : tab === 'active' ? (
          <div className="myo-active-list">
            {active.map((order) => (
              <article key={order.id} className="myo-active card">
                <div className="myo-active-head">
                  <img src={order.storeLogo} alt="" />
                  <div>
                    <strong>{order.storeName}</strong>
                    <span className="caption">{localizeStatus(order)}</span>
                  </div>
                </div>
                <p className="myo-eta">{localizeEta(order)}</p>
                <div className="myo-progress" aria-hidden="true">
                  <span style={{ width: `${Math.round(order.progress * 100)}%` }} />
                </div>
                <Link to={`/order/track/${order.id}`} className="btn btn-sm glass-btn myo-track">
                  {t('myOrders.track')}
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="myo-past-list">
            {past.map((order) => {
              const thumbs = order.items.slice(0, 4)
              const extra = order.items.length - thumbs.length
              return (
                <article key={order.id} className="myo-past card">
                  <div className="myo-past-head">
                    <img src={order.storeLogo} alt="" />
                    <div className="myo-past-copy">
                      <strong>
                        {order.storeName}
                        {order.storeVerified ? (
                          <span className="verified" aria-label={t('myOrders.verified')}>
                            <VerifiedIcon />
                          </span>
                        ) : null}
                      </strong>
                      <span className="caption">
                        {itemsLabel(order.itemCount)} · {formatMoney(order.totalEgp, locale)} ·{' '}
                        {order.placedAtMs
                          ? formatDateTime(order.placedAtMs, locale)
                          : order.placedAt}
                      </span>
                    </div>
                    <span className={`chip myo-status ${statusTone(order.status)}`}>
                      {localizeStatus(order)}
                    </span>
                  </div>

                  <div className="myo-thumbs">
                    {thumbs.map((item) => (
                      <img key={item.id} src={item.image} alt="" />
                    ))}
                    {extra > 0 ? (
                      <span className="myo-thumb-more">+{formatCount(extra, locale)}</span>
                    ) : null}
                  </div>

                  <div className="myo-past-actions">
                    {order.status !== 'cancelled' ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => reorder(order)}
                      >
                        {t('myOrders.reorder')}
                      </button>
                    ) : null}
                    {order.status === 'delivered' && !order.rated ? (
                      <Link to={`/orders/${order.id}`} className="btn btn-sm btn-ghost">
                        <StarIcon /> {t('myOrders.rate')}
                      </Link>
                    ) : null}
                    <Link to={`/orders/${order.id}`} className="btn btn-sm btn-ghost">
                      {t('myOrders.details')}
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default MyOrders
