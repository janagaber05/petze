import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Outlet, useNavigate, useOutletContext } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import { PharmacyRxThumb } from '../components/PharmacyThumb.jsx'
import { SearchIcon, StarIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import {
  clearVendorOrderHighlight,
  fetchVendorOrders,
  formatOrderAge,
  getNewOrderUrgency,
  getOrderCustomerName,
  getOrderItemCount,
  getOrderTotal,
  getOrderAutoRejectAt,
  getVendorNewOrdersCount,
  getVendorOrders,
  getVendorRevision,
  getVendorSettings,
  isVendorNewOrder,
  isVendorOrderSoundOn,
  playVendorOrderChime,
  processVendorAutoRejects,
  simulateIncomingVendorOrder,
  subscribeVendor,
  toggleVendorOrderSound,
  vendorKanbanColumns,
  vendorOrdersQueryKey,
  vendorPrepOptions,
  vendorRejectReasons,
} from '../data/vendor.js'
import {
  bridgeAcceptVendorOrder,
  bridgeHandVendorOrderToRider,
  bridgeMarkVendorOrderDelivered,
  bridgeMarkVendorOrderReady,
  bridgeRejectVendorOrder,
} from '../data/orderBridge.js'
import {
  getPendingPrescriptionCount,
  getVendorPrescriptions,
} from '../data/vendorPharmacy.js'
import { resolveVendorType } from '../data/vendorTypes.js'
import { formatMoney } from '../utils/money.js'
import OrderNumber from './OrderNumber.jsx'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import VendorSkeleton from './VendorSkeleton.jsx'
import './VendorOrders.css'

const TABS = ['live', 'scheduled', 'completed', 'cancelled']
const DATES = ['all', 'today', 'yesterday']

function ageLabel(t, placedAtMs, nowMs) {
  const age = formatOrderAge(placedAtMs, nowMs)
  if (age.key === 'justNow') return t('vendor.orders.justNow')
  if (age.key === 'hours') return t('vendor.orders.hoursAgo', { count: age.mins })
  return t('vendor.orders.minsAgo', { count: age.mins })
}

function formatAutoRejectCountdown(untilMs, nowMs) {
  const sec = Math.max(0, Math.ceil((untilMs - nowMs) / 1000))
  const m = Math.floor(sec / 60)
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}

function itemCountLabel(t, count) {
  return t(count === 1 ? 'vendor.dash.itemOne' : 'vendor.dash.itemMany', { count })
}

function PrepPicker({ onPick, onCancel }) {
  const { t } = useLocale()
  return (
    <div className="vo-pop" onClick={(e) => e.stopPropagation()} role="dialog">
      <p>{t('vendor.orders.prepTitle')}</p>
      <div className="vo-pop-opts">
        {vendorPrepOptions.map((min) => (
          <button key={min} type="button" className="btn btn-sm btn-primary" onClick={() => onPick(min)}>
            {t('vendor.orders.prepMin', { min })}
          </button>
        ))}
      </div>
      <button type="button" className="text-link" onClick={onCancel}>
        {t('common.cancel')}
      </button>
    </div>
  )
}

function RejectPicker({ onPick, onCancel }) {
  const { t } = useLocale()
  return (
    <div className="vo-pop" onClick={(e) => e.stopPropagation()} role="dialog">
      <p>{t('vendor.orders.rejectTitle')}</p>
      <div className="vo-pop-list">
        {vendorRejectReasons
          .filter((reason) => reason !== 'timeout')
          .map((reason) => (
          <button key={reason} type="button" className="btn btn-sm btn-ghost" onClick={() => onPick(reason)}>
            {t(`vendor.orders.reject.${reason}`)}
          </button>
        ))}
      </div>
      <button type="button" className="text-link" onClick={onCancel}>
        {t('common.cancel')}
      </button>
    </div>
  )
}

function OrderCard({ order, nowMs, onOpen }) {
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [prepFor, setPrepFor] = useState(null)
  const [rejectFor, setRejectFor] = useState(null)
  const settings = getVendorSettings(order.storeId)
  const selfDelivery = settings?.selfDelivery !== false

  const isNew = isVendorNewOrder(order)
  const urgency = isNew ? getNewOrderUrgency(order.placedAtMs, nowMs) : 'ok'
  const name = getOrderCustomerName(order)
  const areaRaw = order.customer?.area || ''
  const area = areaRaw ? formatArea(areaRaw, locale, tOr) : ''

  useEffect(() => {
    if (!order.highlight) return undefined
    const id = window.setTimeout(() => clearVendorOrderHighlight(order.id), 4000)
    return () => window.clearTimeout(id)
  }, [order.highlight, order.id])

  async function accept(min) {
    if (order.pharmacyStatus === 'awaiting_approval') {
      showToast(t('vendor.pharmacy.awaitingRxToast'))
      return
    }
    const result = await bridgeAcceptVendorOrder(order.id, min)
    if (result?.error === 'awaiting_rx') {
      showToast(t('vendor.pharmacy.awaitingRxToast'))
      return
    }
    setPrepFor(null)
    showToast(t('vendor.orders.toastAccepted', { min }))
  }

  async function reject(reason) {
    await bridgeRejectVendorOrder(order.id, reason)
    setRejectFor(null)
    showToast(t('vendor.orders.toastRejected'))
  }

  async function markReady() {
    await bridgeMarkVendorOrderReady(order.id)
    showToast(t('vendor.orders.toastReady'))
  }

  async function handOff() {
    await bridgeHandVendorOrderToRider(order.id)
    showToast(
      order.fulfillment === 'pickup'
        ? t('vendor.orders.toastPickedUp')
        : t('vendor.orders.toastHanded'),
    )
  }

  async function markDelivered() {
    await bridgeMarkVendorOrderDelivered(order.id)
    showToast(t('vendor.orders.toastDelivered'))
  }

  return (
    <article
      className={`vo-card card${order.highlight ? ' is-new' : ''}${urgency !== 'ok' ? ` urgency-${urgency}` : ''}`}
    >
      <button type="button" className="vo-card-main" onClick={() => onOpen(order.id)}>
        <header className="vo-card-head">
          <strong className="vo-order-no">
            <OrderNumber number={order.number} />
          </strong>
          <span className={`vo-age urgency-${urgency}`}>
            {ageLabel(t, order.placedAtMs, nowMs)}
            {isNew && getOrderAutoRejectAt(order) ? (
              <em className="vo-autoreject">
                {' '}
                · {t('vendor.orders.autoRejectIn', {
                  time: formatAutoRejectCountdown(getOrderAutoRejectAt(order), nowMs),
                })}
              </em>
            ) : null}
          </span>
        </header>
        <p className="vo-customer">
          {name}
          <span className="muted"> · {area}</span>
        </p>
        <div className="vo-meta">
          <span>{itemCountLabel(t, getOrderItemCount(order))}</span>
          <span>{formatMoney(getOrderTotal(order), locale)}</span>
          <span>{t(`vendor.orders.pay.${order.payment}`)}</span>
        </div>
        <div className="vo-chips">
          <span className={`vo-chip ${order.fulfillment}`}>
            {t(`vendor.orders.fulfill.${order.fulfillment}`)}
          </span>
          {order.requiresPrescription || order.pharmacyStatus ? (
            <span className="vo-chip pet">
              {t('vendor.pharmacy.rxTag')}
              {order.pharmacyStatus === 'awaiting_approval'
                ? ` · ${t('vendor.pharmacy.awaitingApproval')}`
                : null}
            </span>
          ) : null}
          {order.petTag ? (
            <span className="vo-chip pet">
              {t('vendor.orders.forPet', { name: order.petTag })} {order.petEmoji || '🐕'}
            </span>
          ) : null}
        </div>
      </button>

      {isNew ? (
        <div className="vo-card-actions">
          {order.pharmacyStatus === 'awaiting_approval' ? (
            <Link to={`/vendor/prescriptions?id=${order.prescriptionId || ''}`} className="btn btn-secondary">
              {t('vendor.pharmacy.reviewRx')}
            </Link>
          ) : prepFor === order.id ? (
            <PrepPicker onPick={accept} onCancel={() => setPrepFor(null)} />
          ) : rejectFor === order.id ? (
            <RejectPicker onPick={reject} onCancel={() => setRejectFor(null)} />
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary vo-accept"
                onClick={() => setPrepFor(order.id)}
              >
                {t('vendor.dash.accept')}
              </button>
              <button
                type="button"
                className="btn btn-secondary vo-reject"
                onClick={() => setRejectFor(order.id)}
              >
                {t('vendor.dash.reject')}
              </button>
            </>
          )}
        </div>
      ) : null}

      {order.status === 'preparing' ? (
        <div className="vo-card-actions">
          <button type="button" className="btn btn-primary" onClick={markReady}>
            {t('vendor.orders.markReady')}
          </button>
        </div>
      ) : null}

      {order.status === 'ready' ? (
        <div className="vo-card-actions">
          <button type="button" className="btn btn-primary" onClick={handOff}>
            {order.fulfillment === 'pickup'
              ? t('vendor.orders.markPickedUp')
              : t('vendor.orders.handedToRider')}
          </button>
        </div>
      ) : null}

      {order.status === 'out' && selfDelivery ? (
        <div className="vo-card-actions">
          <button type="button" className="btn btn-primary" onClick={markDelivered}>
            {t('vendor.orders.markDelivered')}
          </button>
        </div>
      ) : null}
    </article>
  )
}

function OrdersTable({ orders }) {
  const { t, locale } = useLocale()
  return (
    <div className="vo-table-wrap card">
      <table className="vo-table">
        <thead>
          <tr>
            <th>{t('vendor.orders.col.order')}</th>
            <th>{t('vendor.orders.col.date')}</th>
            <th>{t('vendor.orders.col.customer')}</th>
            <th>{t('vendor.orders.col.items')}</th>
            <th>{t('vendor.orders.col.total')}</th>
            <th>{t('vendor.orders.col.status')}</th>
            <th>{t('vendor.orders.col.rating')}</th>
          </tr>
        </thead>
        <tbody>
          {orders.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                {t('vendor.orders.empty')}
              </td>
            </tr>
          ) : (
            orders.map((order) => (
              <tr key={order.id}>
                <td>
                  <Link to={`/vendor/orders/${order.id}`}>
                    <OrderNumber number={order.number} />
                  </Link>
                </td>
                <td>
                  {new Date(order.placedAtMs).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </td>
                <td>{getOrderCustomerName(order)}</td>
                <td>{getOrderItemCount(order)}</td>
                <td>{formatMoney(getOrderTotal(order), locale)}</td>
                <td>
                  <span className={`vendor-order-chip tone-${order.status === 'cancelled' ? 'muted' : 'green'}`}>
                    {t(`vendor.status.${order.status === 'cancelled' ? 'cancelled' : order.status}`)}
                  </span>
                </td>
                <td>
                  {order.rating ? (
                    <span className="vo-rating">
                      <StarIcon /> {order.rating}
                    </span>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function VendorOrders() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const soundOn = useSyncExternalStore(subscribeVendor, isVendorOrderSoundOn, isVendorOrderSoundOn)
  const vendorType = resolveVendorType(store)
  const prescriptions =
    vendorType === 'pharmacy' && store ? getVendorPrescriptions(store.id, { status: 'pending' }) : []

  const [tab, setTab] = useState('live')
  const [kanbanCol, setKanbanCol] = useState('new')
  const [phoneBoard, setPhoneBoard] = useState(false)
  const [query, setQuery] = useState('')
  const [date, setDate] = useState('all')
  const [nowMs, setNowMs] = useState(Date.now())
  const [booting, setBooting] = useState(true)

  const ordersQuery = useQuery({
    queryKey: vendorOrdersQueryKey(store?.id, { tab, query, date }),
    queryFn: () => fetchVendorOrders(store.id, { tab, query, date }),
    enabled: live && Boolean(store?.id),
    refetchInterval: live ? 60_000 : false,
  })

  const seenOrderIdsRef = useRef(new Set())
  useEffect(() => {
    if (!live || !store?.id) return undefined
    return subscribeChannel(`vendor-orders:${store.id}`, {
      changes: [
        { event: 'INSERT', table: 'orders', filter: `store_id=eq.${store.id}` },
        { event: 'UPDATE', table: 'orders', filter: `store_id=eq.${store.id}` },
      ],
      invalidateKeys: [['vendor-orders', store.id]],
      onChange: (payload) => {
        if (payload?.eventType !== 'INSERT') return
        const id = payload.new?.id
        if (!id || seenOrderIdsRef.current.has(id)) return
        seenOrderIdsRef.current.add(id)
        if (soundOn) playVendorOrderChime()
        showToast(t('vendor.orders.toastNewOrder') || 'New order')
      },
    })
  }, [live, store?.id, soundOn, showToast, t])

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const sync = () => setPhoneBoard(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    setBooting(true)
    const id = window.setTimeout(() => setBooting(false), 280)
    return () => window.clearTimeout(id)
  }, [store?.id])

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!store?.id) return undefined
    const id = window.setInterval(() => {
      const created = simulateIncomingVendorOrder(store.id)
      if (created) playVendorOrderChime()
    }, 45000)
    return () => window.clearInterval(id)
  }, [store?.id])

  // Auto-reject when timer hits 0:00 (paused for awaiting Rx only if pharmacist on shift)
  useEffect(() => {
    if (!store?.id) return
    processVendorAutoRejects(store.id, nowMs)
  }, [store?.id, nowMs, revision])

  const orders = useMemo(() => {
    if (!store) return []
    if (live) return ordersQuery.data || []
    return getVendorOrders(store.id, { tab, query, date })
  }, [store, tab, query, date, revision, live, ordersQuery.data])

  const newOrdersCount = store ? getVendorNewOrdersCount(store.id) : 0

  const board = useMemo(() => {
    const map = Object.fromEntries(vendorKanbanColumns.map((c) => [c, []]))
    orders.forEach((o) => {
      if (map[o.status]) map[o.status].push(o)
    })
    return map
  }, [orders])

  if (!store) return null
  if (booting) return <VendorSkeleton cards={3} rows={8} />

  return (
    <div className="vo-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.orders') }]} />
      {prescriptions.length > 0 ? (
        <section className="card vo-rx">
          <header>
            <h3>
              {t('vendor.orders.rxTitle')} ({getPendingPrescriptionCount(store.id)})
            </h3>
          </header>
          <ul className="vo-rx-list">
            {prescriptions.map((rx) => (
              <li key={rx.id}>
                <PharmacyRxThumb image={rx.images?.[0] || rx.image} />
                <div>
                  <strong>
                    {rx.orderNumber} · {rx.customer}
                  </strong>
                  <p className="muted">
                    {rx.petName} · {rx.notes}
                  </p>
                </div>
                <div className="vo-rx-actions">
                  <Link to={`/vendor/prescriptions?id=${rx.id}`} className="btn btn-sm btn-primary">
                    {t('vendor.orders.rxReview')}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="vo-toolbar">
        <div className="vo-tabs" role="tablist">
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'on' : undefined}
              onClick={() => setTab(id)}
            >
              {t(`vendor.orders.tab.${id}`)}
            </button>
          ))}
        </div>

        <form className="vo-search" onSubmit={(e) => e.preventDefault()}>
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('vendor.orders.search')}
            aria-label={t('vendor.orders.search')}
          />
        </form>

        <label className="vo-date">
          <span className="visually-hidden">{t('vendor.orders.dateFilter')}</span>
          <select value={date} onChange={(e) => setDate(e.target.value)}>
            {DATES.map((d) => (
              <option key={d} value={d}>
                {t(`vendor.orders.date.${d}`)}
              </option>
            ))}
          </select>
        </label>

        {tab === 'completed' || tab === 'cancelled' ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              const header = ['order_no', 'date', 'customer', 'items', 'total', 'status']
              const lines = [header.join(',')]
              orders.forEach((order) => {
                const date = new Date(order.placedAtMs).toISOString()
                lines.push(
                  [
                    order.number,
                    date,
                    `"${String(getOrderCustomerName(order)).replace(/"/g, '""')}"`,
                    getOrderItemCount(order),
                    getOrderTotal(order),
                    order.status,
                  ].join(','),
                )
              })
              const blob = new Blob([`${lines.join('\n')}\n`], { type: 'text/csv;charset=utf-8' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `petze-orders-${store.id}-${tab}.csv`
              a.click()
              URL.revokeObjectURL(url)
            }}
          >
            {t('vendor.orders.exportCsv')}
          </button>
        ) : null}

        <button
          type="button"
          className={`vo-sound${soundOn ? ' on' : ''}`}
          aria-pressed={soundOn}
          onClick={() => toggleVendorOrderSound()}
          title={t('vendor.orders.sound')}
        >
          {soundOn ? t('vendor.orders.soundOn') : t('vendor.orders.soundOff')}
        </button>
      </div>

      {tab === 'live' ? (
        phoneBoard ? (
          <>
            <div className="vo-status-tabs" role="tablist" aria-label={t('vendor.nav.orders')}>
              {vendorKanbanColumns.map((col) => {
                const count = col === 'new' ? newOrdersCount : board[col].length
                return (
                  <button
                    key={col}
                    type="button"
                    role="tab"
                    aria-selected={kanbanCol === col}
                    className={kanbanCol === col ? 'on' : undefined}
                    onClick={() => setKanbanCol(col)}
                  >
                    {t(`vendor.status.${col}`)}
                    <em>{count}</em>
                  </button>
                )
              })}
            </div>
            <div className="vo-board vo-board-single">
              <section className="vo-column">
                <header>
                  <h3>{t(`vendor.orders.colStatus.${kanbanCol}`)}</h3>
                  <em>{kanbanCol === 'new' ? newOrdersCount : board[kanbanCol].length}</em>
                </header>
                <div className="vo-column-body">
                  {board[kanbanCol].length === 0 ? (
                    <p className="muted vo-empty">{t('vendor.orders.emptyCol')}</p>
                  ) : (
                    board[kanbanCol].map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        nowMs={nowMs}
                        onOpen={(id) => navigate(`/vendor/orders/${id}`)}
                      />
                    ))
                  )}
                </div>
              </section>
            </div>
          </>
        ) : (
          <div className="vo-board">
            {vendorKanbanColumns.map((col) => (
              <section key={col} className="vo-column">
                <header>
                  <h3>{t(`vendor.orders.colStatus.${col}`)}</h3>
                  <em>{col === 'new' ? newOrdersCount : board[col].length}</em>
                </header>
                <div className="vo-column-body">
                  {board[col].length === 0 ? (
                    <p className="muted vo-empty">{t('vendor.orders.emptyCol')}</p>
                  ) : (
                    board[col].map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        nowMs={nowMs}
                        onOpen={(id) => navigate(`/vendor/orders/${id}`)}
                      />
                    ))
                  )}
                </div>
              </section>
            ))}
          </div>
        )
      ) : tab === 'scheduled' ? (
        <div className="vo-board vo-board-single">
          <section className="vo-column">
            <header>
              <h3>{t('vendor.orders.tab.scheduled')}</h3>
              <em>{orders.length}</em>
            </header>
            <div className="vo-column-body vo-scheduled-grid">
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  onOpen={(id) => navigate(`/vendor/orders/${id}`)}
                />
              ))}
              {orders.length === 0 ? <p className="muted">{t('vendor.orders.empty')}</p> : null}
            </div>
          </section>
        </div>
      ) : (
        <OrdersTable orders={orders} />
      )}

      <Outlet />
    </div>
  )
}

export default VendorOrders
