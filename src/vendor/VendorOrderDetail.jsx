import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { CheckIcon, CloseIcon, PhoneIcon, StarIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import {
  fetchVendorOrder,
  formatOrderAge,
  getVendorOrder,
  getVendorRevision,
  getVendorSettings,
  subscribeVendor,
  vendorOrderQueryKey,
  vendorPrepOptions,
  vendorRejectReasons,
} from '../data/vendor.js'
import {
  bridgeAcceptVendorOrder,
  bridgeHandVendorOrderToRider,
  bridgeMarkVendorItemUnavailable,
  bridgeMarkVendorOrderDelivered,
  bridgeMarkVendorOrderReady,
  bridgeRejectVendorOrder,
} from '../data/orderBridge.js'
import { getVendorPrescription } from '../data/vendorPharmacy.js'
import { formatMoney } from '../utils/money.js'
import OrderNumber from './OrderNumber.jsx'
import VendorMiniMap from './VendorMiniMap.jsx'
import './VendorOrderDetail.css'

const TIMELINE = ['placed', 'accepted', 'preparing', 'ready', 'out', 'delivered']

function statusTone(status) {
  if (status === 'new') return 'sky'
  if (status === 'preparing') return 'orange'
  if (status === 'ready') return 'green'
  if (status === 'out') return 'navy'
  if (status === 'delivered') return 'muted'
  return 'muted'
}

function countdownLabel(t, promisedAtMs, nowMs) {
  if (!promisedAtMs) return t('vendor.orders.detail.noPromise')
  const diff = Math.round((promisedAtMs - nowMs) / 60000)
  if (diff >= 0) return t('vendor.orders.detail.etaIn', { min: diff })
  return t('vendor.orders.detail.etaLate', { min: Math.abs(diff) })
}

function PrepPicker({ onPick, onCancel }) {
  const { t } = useLocale()
  return (
    <div className="vod-pop" role="dialog">
      <p>{t('vendor.orders.prepTitle')}</p>
      <div className="vod-pop-opts">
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
    <div className="vod-pop" role="dialog">
      <p>{t('vendor.orders.rejectTitle')}</p>
      <div className="vod-pop-list">
        {vendorRejectReasons.map((reason) => (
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

function UnavailablePicker({ onPick, onCancel }) {
  const { t } = useLocale()
  return (
    <div className="vod-pop" role="dialog">
      <p>{t('vendor.orders.detail.unavailableTitle')}</p>
      <div className="vod-pop-list">
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => onPick('refund')}>
          {t('vendor.orders.detail.refundItem')}
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => onPick('replace')}>
          {t('vendor.orders.detail.suggestReplace')}
        </button>
      </div>
      <button type="button" className="text-link" onClick={onCancel}>
        {t('common.cancel')}
      </button>
    </div>
  )
}

function printReceipt(order, store, t, locale) {
  const w = window.open('', '_blank', 'width=420,height=720')
  if (!w) return
  const items = order.items
    .map((item) => {
      const name = locale === 'ar' && item.nameAr ? item.nameAr : item.name
      const opts = item.options?.length ? ` (${item.options.join(', ')})` : ''
      const strike = item.unavailable ? ' text-decoration:line-through;opacity:.6' : ''
      return `<tr style="${strike}"><td>${item.qty}× ${name}${opts}</td><td style="text-align:end">${formatMoney(item.price * item.qty, locale)}</td></tr>`
    })
    .join('')
  w.document.write(`<!doctype html><html><head><title>${order.number}</title>
    <style>
      body{font-family:system-ui,sans-serif;padding:24px;color:#0b2545}
      h1{font-size:18px;margin:0 0 4px}
      .muted{color:#64748b;font-size:12px}
      table{width:100%;border-collapse:collapse;margin:16px 0}
      td{padding:6px 0;font-size:13px;vertical-align:top}
      .tot td{border-top:1px solid #e2e8f0;padding-top:10px;font-weight:700}
      @media print{body{padding:0}}
    </style></head><body>
    <h1>Petze · ${store?.name || ''}</h1>
    <p class="muted">#${order.number}</p>
    <p class="muted">${new Date(order.placedAtMs).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}</p>
    <p><strong>${order.customer.firstName}</strong> · ${formatArea(order.customer.area, locale)}</p>
    <p class="muted">${order.fulfillment === 'delivery' ? order.customer.address : t('vendor.orders.fulfill.pickup')}</p>
    <table>${items}
      <tr class="tot"><td>${t('vendor.orders.detail.total')}</td><td style="text-align:end">${formatMoney(order.totals.total, locale)}</td></tr>
    </table>
    <p class="muted">${t(`vendor.orders.pay.${order.payment}`)} · ${order.paid ? t('vendor.orders.detail.paid') : t('vendor.orders.detail.unpaid')}</p>
    <script>window.onload=()=>{window.print();}</script>
    </body></html>`)
  w.document.close()
}

function VendorOrderDetail() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const orderQuery = useQuery({
    queryKey: vendorOrderQueryKey(orderId),
    queryFn: () => fetchVendorOrder(orderId),
    enabled: live && Boolean(orderId),
  })
  const order = live ? orderQuery.data || getVendorOrder(orderId) : getVendorOrder(orderId)
  const [nowMs, setNowMs] = useState(Date.now())
  const [showPrep, setShowPrep] = useState(false)
  const [showReject, setShowReject] = useState(false)
  const [unavailableFor, setUnavailableFor] = useState(null)
  const [reportOpen, setReportOpen] = useState(false)

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') navigate('/vendor/orders')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const store = useMemo(() => {
    try {
      // optional display name only
      return { name: order?.storeId === 'pet-mart' ? 'Pet Mart Maadi' : 'Paws Kitchen' }
    } catch {
      return null
    }
  }, [order?.storeId])

  if (!order) {
    return (
      <div className="vod-overlay" role="dialog" aria-modal="true">
        <button type="button" className="vod-backdrop" aria-label={t('common.close')} onClick={() => navigate('/vendor/orders')} />
        <aside className="vod-drawer card">
          <header className="vod-head">
            <h2>{t('vendor.orders.detail.notFound')}</h2>
            <button type="button" className="vod-close" onClick={() => navigate('/vendor/orders')} aria-label={t('common.close')}>
              <CloseIcon />
            </button>
          </header>
          <p className="muted">{t('vendor.orders.detail.notFoundText')}</p>
          <Link to="/vendor/orders" className="btn btn-primary">
            {t('vendor.orders.detail.back')}
          </Link>
        </aside>
      </div>
    )
  }

  const age = formatOrderAge(order.placedAtMs, nowMs)
  const placedLabel =
    age.key === 'justNow'
      ? t('vendor.orders.justNow')
      : age.key === 'hours'
        ? t('vendor.orders.hoursAgo', { count: age.mins })
        : t('vendor.orders.minsAgo', { count: age.mins })
  const selfDelivery = getVendorSettings(order.storeId)?.selfDelivery !== false

  const activeStep =
    order.status === 'cancelled' || order.status === 'scheduled' || order.status === 'new'
      ? 'placed'
      : order.status === 'preparing'
        ? 'preparing'
        : order.status === 'ready'
          ? 'ready'
          : order.status === 'out'
            ? 'out'
            : 'delivered'
  const activeIdx = TIMELINE.indexOf(activeStep)
  const allDone = order.status === 'delivered'

  function close() {
    navigate('/vendor/orders')
  }

  const rx = order.prescriptionId ? getVendorPrescription(order.prescriptionId) : null

  async function onAccept(min) {
    if (order.pharmacyStatus === 'awaiting_approval') {
      showToast(t('vendor.pharmacy.awaitingRxToast'))
      return
    }
    const result = await bridgeAcceptVendorOrder(order.id, min)
    if (result?.error === 'awaiting_rx') {
      showToast(t('vendor.pharmacy.awaitingRxToast'))
      return
    }
    setShowPrep(false)
    showToast(t('vendor.orders.toastAccepted', { min }))
  }

  async function onReject(reason) {
    await bridgeRejectVendorOrder(order.id, reason)
    setShowReject(false)
    showToast(t('vendor.orders.toastRejected'))
    navigate('/vendor/orders')
  }

  async function onReady() {
    await bridgeMarkVendorOrderReady(order.id)
    showToast(t('vendor.orders.toastReady'))
  }

  async function onHand() {
    await bridgeHandVendorOrderToRider(order.id)
    showToast(
      order.fulfillment === 'pickup' ? t('vendor.orders.toastPickedUp') : t('vendor.orders.toastHanded'),
    )
  }

  async function onDelivered() {
    await bridgeMarkVendorOrderDelivered(order.id)
    showToast(t('vendor.orders.toastDelivered'))
  }

  function onUnavailable(action) {
    bridgeMarkVendorItemUnavailable(order.id, unavailableFor, action)
    setUnavailableFor(null)
    showToast(
      action === 'refund'
        ? t('vendor.orders.detail.toastRefund')
        : t('vendor.orders.detail.toastReplace'),
    )
  }

  return (
    <div className="vod-overlay" role="dialog" aria-modal="true" aria-labelledby="vod-title">
      <button type="button" className="vod-backdrop" aria-label={t('common.close')} onClick={close} />
      <aside className="vod-drawer">
        <header className="vod-head">
          <div>
            <h2 id="vod-title">
              <OrderNumber number={order.number} />
            </h2>
            <div className="vod-head-meta">
              <span className={`vendor-order-chip tone-${statusTone(order.status)}`}>
                {t(`vendor.status.${order.status}`)}
              </span>
              <span className="muted">{placedLabel}</span>
              <span className="vod-countdown">{countdownLabel(t, order.promisedAtMs, nowMs)}</span>
            </div>
          </div>
          <button type="button" className="vod-close" onClick={close} aria-label={t('common.close')}>
            <CloseIcon />
          </button>
        </header>

        <div className="vod-body">
          {rx ? (
            <section className="vod-section">
              <h3>{t('vendor.pharmacy.rxTag')}</h3>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <img
                  src={rx.images?.[0]}
                  alt=""
                  width={72}
                  height={72}
                  style={{ borderRadius: 8, objectFit: 'cover' }}
                />
                <div>
                  <p>
                    <strong>{t(`vendor.pharmacy.rxStatus.${rx.status}`)}</strong>
                    {order.pharmacyStatus === 'awaiting_approval'
                      ? ` · ${t('vendor.pharmacy.awaitingApproval')}`
                      : null}
                  </p>
                  <Link to={`/vendor/prescriptions?id=${rx.id}`} className="text-link">
                    {t('vendor.pharmacy.reviewRx')}
                  </Link>
                  {(rx.log || []).length > 0 ? (
                    <ul className="muted" style={{ margin: '8px 0 0', paddingInlineStart: 16 }}>
                      {rx.log.map((entry, i) => (
                        <li key={`${entry.at}-${i}`}>
                          {entry.pharmacistName} · {entry.action}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          <section className="vod-section">
            <h3>{t('vendor.orders.detail.timeline')}</h3>
            <ol className="vod-timeline">
              {TIMELINE.map((step, idx) => {
                const done = allDone || idx < activeIdx
                const current = !allDone && idx === activeIdx
                const cls = done ? 'done' : current ? 'current' : 'upcoming'
                return (
                  <li key={step} className={cls}>
                    <span className="vod-step-dot" aria-hidden="true">
                      {done ? <CheckIcon /> : null}
                    </span>
                    {t(`vendor.orders.timeline.${step}`)}
                  </li>
                )
              })}
            </ol>
          </section>

          <section className="vod-section">
            <h3>{t('vendor.orders.detail.customer')}</h3>
            <div className="vod-customer card-lite">
              <strong>
                {order.customer.firstName}
                <span className="muted">
                  {' '}
                  · {formatArea(order.customer.area, locale, tOr)}
                </span>
              </strong>
              <div className="vod-phone-row">
                <span>{order.customer.phone}</span>
                <a className="btn btn-sm btn-secondary" href={`tel:${order.customer.phoneFull}`}>
                  <PhoneIcon /> {t('common.call')}
                </a>
              </div>
              {order.fulfillment === 'delivery' ? (
                <>
                  <p>{order.customer.address}</p>
                  {order.contactless ? (
                    <span className="vod-tag">{t('vendor.orders.detail.contactless')}</span>
                  ) : null}
                  <VendorMiniMap
                    key={order.id}
                    order={order}
                    label={t('common.viewMap')}
                  />
                  {order.riderNote ? (
                    <p className="vod-notes">
                      <strong>{t('vendor.orders.detail.riderNote')}</strong> {order.riderNote}
                    </p>
                  ) : null}
                  {order.customer.notes ? (
                    <p className="vod-notes">
                      <strong>{t('vendor.orders.detail.deliveryNotes')}</strong> {order.customer.notes}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="muted">{t('vendor.orders.fulfill.pickup')}</p>
              )}
            </div>
          </section>

          <section className="vod-section">
            <h3>{t('vendor.orders.detail.items')}</h3>
            <ul className="vod-items">
              {order.items.map((item) => {
                const name = locale === 'ar' && item.nameAr ? item.nameAr : item.name
                return (
                  <li key={`${item.id}-${item.note}`} className={item.unavailable ? 'unavailable' : ''}>
                    <img src={item.image} alt="" />
                    <div>
                      <strong>
                        {item.qty}× {name}
                      </strong>
                      {item.options?.length ? (
                        <span className="muted">{item.options.join(' · ')}</span>
                      ) : null}
                      {item.note ? <em className="vod-item-note">{item.note}</em> : null}
                      {!item.unavailable && ['new', 'preparing'].includes(order.status) ? (
                        <button
                          type="button"
                          className="vod-unavail-btn"
                          onClick={() => setUnavailableFor(item.id)}
                        >
                          {t('vendor.orders.detail.markUnavailable')}
                        </button>
                      ) : null}
                      {item.unavailable ? (
                        <span className="vod-unavail-tag">
                          {t(`vendor.orders.detail.${item.unavailableAction === 'replace' ? 'replaceTagged' : 'refundTagged'}`)}
                        </span>
                      ) : null}
                    </div>
                    <span>{formatMoney(item.price * item.qty, locale)}</span>
                  </li>
                )
              })}
            </ul>
            {order.customerNote ? (
              <p className="vod-customer-note">
                <strong>{t('vendor.orders.detail.customerNote')}</strong> {order.customerNote}
              </p>
            ) : null}
            {unavailableFor ? (
              <UnavailablePicker onPick={onUnavailable} onCancel={() => setUnavailableFor(null)} />
            ) : null}
          </section>

          <section className="vod-section">
            <h3>{t('vendor.orders.detail.payment')}</h3>
            <dl className="vod-pay">
              <div>
                <dt>{t('vendor.orders.detail.subtotal')}</dt>
                <dd>{formatMoney(order.totals.subtotal, locale)}</dd>
              </div>
              <div>
                <dt>{t('vendor.orders.detail.deliveryFee')}</dt>
                <dd>{formatMoney(order.totals.delivery, locale)}</dd>
              </div>
              {order.totals.discount > 0 ? (
                <div>
                  <dt>
                    {t('vendor.orders.detail.discount')}
                    {order.promo ? ` (${order.promo})` : ''}
                  </dt>
                  <dd>−{formatMoney(order.totals.discount, locale)}</dd>
                </div>
              ) : null}
              <div>
                <dt>{t('vendor.orders.detail.serviceFee')}</dt>
                <dd>{formatMoney(order.totals.serviceFee, locale)}</dd>
              </div>
              <div className="total">
                <dt>{t('vendor.orders.detail.total')}</dt>
                <dd>{formatMoney(order.totals.total, locale)}</dd>
              </div>
              <div>
                <dt>{t('vendor.orders.detail.method')}</dt>
                <dd>
                  {t(`vendor.orders.pay.${order.payment}`)} ·{' '}
                  {order.paid ? t('vendor.orders.detail.paid') : t('vendor.orders.detail.unpaid')}
                </dd>
              </div>
            </dl>
          </section>

          {order.rider ? (
            <section className="vod-section">
              <h3>{t('vendor.orders.detail.rider')}</h3>
              <div className="vod-rider card-lite">
                <strong>{order.rider.name}</strong>
                <span className="muted">{order.rider.vehicle}</span>
                <div className="vod-phone-row">
                  <span>{order.rider.phone}</span>
                  <a className="btn btn-sm btn-secondary" href={`tel:${order.rider.phone}`}>
                    <PhoneIcon /> {t('common.call')}
                  </a>
                </div>
                <span className="vod-countdown">{t('vendor.orders.detail.riderEta', { min: order.rider.etaMin })}</span>
              </div>
            </section>
          ) : null}

          {order.rating ? (
            <p className="vo-rating">
              <StarIcon /> {order.rating}
            </p>
          ) : null}
        </div>

        <footer className="vod-actions">
          {showPrep ? <PrepPicker onPick={onAccept} onCancel={() => setShowPrep(false)} /> : null}
          {showReject ? <RejectPicker onPick={onReject} onCancel={() => setShowReject(false)} /> : null}
          {reportOpen ? (
            <div className="vod-pop" role="dialog">
              <p>{t('vendor.orders.detail.reportText')}</p>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setReportOpen(false)
                  showToast(t('vendor.orders.detail.reportSent'))
                }}
              >
                {t('common.gotIt')}
              </button>
            </div>
          ) : null}

          {order.status === 'new' && !showPrep && !showReject ? (
            <>
              <button type="button" className="btn btn-primary" onClick={() => setShowPrep(true)}>
                {t('vendor.dash.accept')}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowReject(true)}>
                {t('vendor.dash.reject')}
              </button>
            </>
          ) : null}
          {order.status === 'preparing' ? (
            <button type="button" className="btn btn-primary" onClick={onReady}>
              {t('vendor.orders.markReady')}
            </button>
          ) : null}
          {order.status === 'ready' ? (
            <button type="button" className="btn btn-primary" onClick={onHand}>
              {order.fulfillment === 'pickup'
                ? t('vendor.orders.markPickedUp')
                : t('vendor.orders.handedToRider')}
            </button>
          ) : null}
          {order.status === 'out' && selfDelivery ? (
            <button type="button" className="btn btn-primary" onClick={onDelivered}>
              {t('vendor.orders.markDelivered')}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => printReceipt(order, store, t, locale)}
          >
            {t('vendor.orders.detail.print')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setReportOpen(true)}>
            {t('vendor.orders.detail.report')}
          </button>
        </footer>
      </aside>
    </div>
  )
}

export default VendorOrderDetail
