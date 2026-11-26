import { useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  adminCancelOrder,
  adminRefundOrder,
  getAdminOrder,
  getAdminOrders,
  getAdminOrdersRevision,
  subscribeAdminOrders,
} from '../data/adminOrders.js'
import { listAdminVendorStoreIds } from '../data/adminDashboard.js'
import { storeDetails } from '../data/stores.js'
import { getVendorSettings } from '../data/vendor.js'
import { formatMoney } from '../utils/money.js'
import { formatDateTime } from '../utils/localeFormat.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import AdminVendorName from './AdminVendorName.jsx'
import './AdminPanel.css'

const PAYMENTS = ['cash', 'card', 'wallet']
const CLOSED = ['cancelled', 'delivered', 'refunded', 'rejected']

function toneOf(status) {
  const s = String(status).toLowerCase()
  if (/cancel|reject/.test(s)) return 'danger'
  if (/deliver|refund/.test(s)) return 'ok'
  return 'warn'
}

function line(v) {
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number') return String(v)
  const known = [v.label || v.title || v.name || v.status, v.line || v.detail || v.note, v.at || v.time]
  const parts = known.filter(Boolean)
  if (parts.length) return parts.join(' · ')
  return Object.values(v)
    .filter((x) => typeof x === 'string' || typeof x === 'number')
    .join(' · ')
}

/** Customer-app orders use a string; vendor orders use an object. */
function customerName(o) {
  const c = o.customer
  return c && typeof c === 'object' ? c.firstName || c.name || '—' : c
}

function placedOf(o, locale) {
  if (o.placedAtMs) return formatDateTime(o.placedAtMs, locale)
  const v = line(o.placedAt)
  return v && v !== '—' ? v : '—'
}

function paymentLabel(o, L) {
  const key = o.paymentKey || String(o.payment || '').toLowerCase()
  if (key === 'cash' || key === 'card' || key === 'wallet') return L(`pay.${key}`, key)
  return o.payment || '—'
}

function statusLabel(o, L) {
  const key = o.statusKey || String(o.status || '')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/-/g, '_')
  return L(`status.${key}`, line(o.statusLabel) || o.status)
}

function storeLabel(id) {
  return storeDetails[id]?.name || getVendorSettings(id)?.name || id
}

function timelineOf(o) {
  const t = o.timeline
  if (Array.isArray(t)) return t
  if (t && typeof t === 'object') return Object.entries(t).map(([k, v]) => `${k} · ${line(v)}`)
  return []
}

function AdminOrders() {
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminOrders, getAdminOrdersRevision, getAdminOrdersRevision)
  const [store, setStore] = useState('all')
  const [status, setStatus] = useState('')
  const [payment, setPayment] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [query, setQuery] = useState('')
  const [act, setAct] = useState(null)
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')

  const L = (k, f) => tOr(`admin.orders.${k}`, f)
  const customerLabel = () => L('customer', L('col.customer', t('admin.orders.customer')))
  const stores = useMemo(() => listAdminVendorStoreIds(), [])
  const rows = useMemo(
    () =>
      getAdminOrders({
        store,
        status: status.trim() || 'all',
        payment,
        from: from || null,
        to: to || null,
        query,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, status, payment, from, to, query, rev],
  )
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id ? getAdminOrder(id) : null), [id, rev])

  const money = (v) => formatMoney(v, locale)
  const closeAct = () => {
    setAct(null)
    setReason('')
    setAmount('')
  }
  const amountNum = Number(amount)
  const amountOk = amountNum > 0 && (!sel || amountNum <= sel.total)
  const canConfirm =
    reason.trim() && (act !== 'partial' || amountOk)

  function confirmAct() {
    if (!canConfirm) return
    let res
    if (act === 'cancel') res = adminCancelOrder(sel.id, reason)
    else if (act === 'refund') res = adminRefundOrder(sel.id, { reason })
    else res = adminRefundOrder(sel.id, { reason, amount: amountNum, partial: true })
    closeAct()
    showToast(res ? tOr('admin.common.saved', 'Saved') : tOr('admin.common.error', 'Something went wrong'))
  }

  const events = sel ? timelineOf(sel) : []
  const timeline = sel
    ? events.length
      ? events
      : [`${L('placed', 'Placed')} · ${placedOf(sel, locale)}`, line(sel.statusLabel)]
    : []
  const address = sel ? sel.address || sel.customer?.address : null
  const rx =
    sel?.prescription ||
    (sel?.raw?.requiresPrescription
      ? `${L('rxRequired', 'Prescription required')} · ${sel.raw.prescriptionId || ''}`
      : null)
  const closed = sel ? CLOSED.includes(String(sel.status).toLowerCase()) : false

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <label className="admin-field">
            <span>{tOr('admin.common.search', 'Search')}</span>
            <input
              type="search"
              value={query}
              placeholder={L('searchPh', 'Order #, store, customer…')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <AdminFilterSelect
            label={L('col.store', 'Store')}
            value={store}
            onChange={setStore}
            options={stores.map((s) => [s, storeLabel(s)])}
            allLabel={tOr('admin.filters.allStores', 'All stores')}
          />
          <label className="admin-field">
            <span>{tOr('admin.common.status', 'Status')}</span>
            <input
              value={status}
              placeholder={L('statusPh', 'e.g. preparing')}
              onChange={(e) => setStatus(e.target.value)}
            />
          </label>
          <AdminFilterSelect
            label={L('col.payment', 'Payment')}
            value={payment}
            onChange={setPayment}
            options={PAYMENTS.map((k) => [k, L(`pay.${k}`, k)])}
            allLabel={tOr('admin.filters.allPayments', 'All payments')}
          />
          <label className="admin-field">
            <span>{L('from', 'From')}</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="admin-field">
            <span>{L('to', 'To')}</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['number', 'store', 'customer', 'items', 'total', 'payment', 'status', 'placed'].map((c) => (
                  <th key={c}>
                    {c === 'customer'
                      ? customerLabel()
                      : L(`col.${c}`, c[0].toUpperCase() + c.slice(1))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => setParams({ id: r.id })}>
                  <td className="admin-nowrap">
                    <button type="button" className="text-link" onClick={() => setParams({ id: r.id })}>
                      {r.number}
                    </button>
                  </td>
                  <td className="admin-wrap">
                    <AdminVendorName storeId={r.storeId} name={r.storeName} />
                  </td>
                  <td className="admin-wrap">{customerName(r)}</td>
                  <td>{r.itemCount}</td>
                  <td className="admin-nowrap">{money(r.total)}</td>
                  <td>
                    <span className="admin-chip">{paymentLabel(r, L)}</span>
                  </td>
                  <td>
                    <span className={`admin-chip ${toneOf(r.status)}`}>{statusLabel(r, L)}</span>
                  </td>
                  <td className="admin-nowrap">{placedOf(r, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No orders match')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={sel.number}
          subtitle={<span className={`admin-chip ${toneOf(sel.status)}`}>{statusLabel(sel, L)}</span>}
          onClose={() => setParams({})}
          actions={
            <>
              {!closed ? (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('cancel')}>
                  {L('cancel', 'Cancel order')}
                </button>
              ) : null}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('refund')}>
                {L('refund', 'Refund full')}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('partial')}>
                {L('partial', 'Refund partial')}
              </button>
            </>
          }
        >
          <ul className="admin-top-list">
            {[
              ['store', sel.storeName],
              ['customer', customerName(sel)],
              ['payment', paymentLabel(sel, L)],
              ['total', money(sel.total)],
              ['placed', placedOf(sel, locale)],
            ].map(([k, v]) => (
              <li key={k}>
                <span>
                  {k === 'customer'
                    ? customerLabel()
                    : L(`col.${k}`, k[0].toUpperCase() + k.slice(1))}
                </span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          {sel.cancelReason ? (
            <p className="admin-note">
              {L('cancelReason', 'Cancel reason')}: {sel.cancelReason}
            </p>
          ) : null}

          <section className="admin-drawer-section">
            <h3>{L('timeline', 'Timeline')}</h3>
            <ol className="admin-timeline">
              {timeline.map((e, i) => (
                <li key={i}>{line(e)}</li>
              ))}
            </ol>
          </section>

          <section className="admin-drawer-section">
            <h3>{L('items', 'Items')}</h3>
            <ul className="admin-top-list">
              {sel.items.length ? (
                sel.items.map((it, i) => (
                  <li key={it.id || i}>
                    <span>
                      {it.qty || 1}× {it.name}
                    </span>
                    <strong>{it.price != null ? money((it.price || 0) * (it.qty || 1)) : ''}</strong>
                  </li>
                ))
              ) : (
                <li className="admin-muted">{L('noItems', 'No items')}</li>
              )}
            </ul>
          </section>

          <section className="admin-drawer-section">
            <h3>{L('address', 'Address')}</h3>
            <p>{address ? line(address) : '—'}</p>
          </section>

          <section className="admin-drawer-section">
            <h3>{L('rider', 'Rider')}</h3>
            <p>{sel.rider ? [sel.rider.name, sel.rider.vehicle, sel.rider.plate].filter(Boolean).join(' · ') : '—'}</p>
          </section>

          {rx ? (
            <section className="admin-drawer-section">
              <h3>{L('prescription', 'Prescription')}</h3>
              <p>{line(rx)}</p>
            </section>
          ) : null}

          <section className="admin-drawer-section">
            <h3>
              {L('issues', 'Issues')} ({sel.issues.length})
            </h3>
            {sel.issues.length ? (
              <ul className="admin-top-list">
                {sel.issues.map((i) => (
                  <li key={i.id}>
                    <span>{i.note || i.type}</span>
                    <span className="admin-chip">{i.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="admin-muted">—</p>
            )}
          </section>

          <section className="admin-drawer-section">
            <h3>
              {L('refunds', 'Refunds')} ({sel.refunds.length})
            </h3>
            {sel.refunds.length ? (
              <ul className="admin-top-list">
                {sel.refunds.map((r) => (
                  <li key={r.id}>
                    <span>
                      {r.label}
                      <br />
                      <span className="admin-muted">{r.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="admin-muted">—</p>
            )}
          </section>
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(act) && Boolean(sel)}
        title={L(`${act}Title`, act === 'cancel' ? 'Cancel order' : 'Refund order')}
        confirmLabel={act ? L(act, act) : undefined}
        danger={act === 'cancel'}
        disabled={!canConfirm}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {act === 'partial' ? (
          <input
            type="number"
            min="1"
            max={sel?.total || undefined}
            value={amount}
            placeholder={L('amountPh', 'Amount (EGP)')}
            onChange={(e) => setAmount(e.target.value)}
          />
        ) : null}
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={tOr('admin.common.reasonRequired', 'Reason (required)')}
        />
      </AdminConfirm>
    </div>
  )
}

export default AdminOrders
