import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { adminRefundOrder, getAdminOrder } from '../data/adminOrders.js'
import {
  adminResolveIssue,
  escalateIssueToSuper,
  getAdminOrderIssues,
  getOrderIssue,
  getOrderIssuesRevision,
  isIssueEscalated,
  messageIssueParty,
  subscribeOrderIssues,
} from '../data/orderIssues.js'
import { formatMoney } from '../utils/money.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import './AdminPanel.css'

const TABS = ['open', 'escalated', 'resolved']
const TONE = { new: 'warn', in_review: 'warn', resolved: 'ok', refunded: 'ok' }

function AdminIssues() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeOrderIssues, getOrderIssuesRevision, getOrderIssuesRevision)
  const [act, setAct] = useState(null)
  const [text, setText] = useState('')
  const [amount, setAmount] = useState('')

  const L = (k, f) => tOr(`admin.issues.${k}`, f)
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'open'
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => getAdminOrderIssues(tab), [tab, rev])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id ? getOrderIssue(id) : null), [id, rev])
  const order = sel?.orderId ? getAdminOrder(sel.orderId) : null

  const go = (next) => setParams({ tab, ...next })
  const typeLabel = (k) => L(`type.${k}`, k)
  const statusChip = (s) => (
    <span className={`admin-chip ${TONE[s] || ''}`}>{L(`status.${s}`, s.replace('_', ' '))}</span>
  )
  const closeAct = () => {
    setAct(null)
    setText('')
    setAmount('')
  }
  const amountNum = Number(amount)
  const canConfirm =
    text.trim() && (act !== 'partial' || (amountNum > 0 && (!order || amountNum <= order.total)))
  const needsText = ['msgCustomer', 'msgVendor', 'refund', 'partial'].includes(act)
  const open = sel && (sel.status === 'new' || sel.status === 'in_review')
  const messages = sel?.messages || []

  function confirmAct() {
    if (needsText && !canConfirm) return
    let ok = true
    if (act === 'msgCustomer') ok = Boolean(messageIssueParty(sel.id, { to: 'customer', text }))
    else if (act === 'msgVendor') ok = Boolean(messageIssueParty(sel.id, { to: 'vendor', text }))
    else if (act === 'resolve') adminResolveIssue(sel.id)
    else if (act === 'escalate') escalateIssueToSuper(sel.id)
    else {
      const res = adminRefundOrder(
        sel.orderId,
        act === 'partial' ? { reason: text, amount: amountNum, partial: true } : { reason: text },
      )
      ok = Boolean(res)
      if (ok) adminResolveIssue(sel.id, { refund: true })
    }
    closeAct()
    showToast(ok ? tOr('admin.common.saved', 'Saved') : tOr('admin.common.error', 'Something went wrong'))
  }

  return (
    <div className="admin-page">
      <div className="admin-tabs" role="tablist">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'on' : ''}
            onClick={() => setParams({ tab: k })}
          >
            {L(`tabs.${k}`, k[0].toUpperCase() + k.slice(1))}
          </button>
        ))}
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['reference', 'order', 'store', 'customer', 'type', 'status', 'created'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c[0].toUpperCase() + c.slice(1))}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => go({ id: r.id })}>
                  <td className="admin-nowrap">
                    <button type="button" className="text-link" onClick={() => go({ id: r.id })}>
                      {r.reference}
                    </button>
                  </td>
                  <td className="admin-nowrap">{r.orderNumber}</td>
                  <td className="admin-nowrap">{r.storeId}</td>
                  <td className="admin-wrap">{r.customer}</td>
                  <td className="admin-nowrap">{typeLabel(r.type)}</td>
                  <td>{statusChip(r.status)}</td>
                  <td className="admin-nowrap">{r.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No issues here')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={`${sel.reference} · ${typeLabel(sel.type)}`}
          subtitle={
            <>
              {statusChip(sel.status)}{' '}
              {isIssueEscalated(sel) ? (
                <span className="admin-chip danger">{L('escalated', 'Escalated')}</span>
              ) : null}
            </>
          }
          onClose={() => setParams({ tab })}
          actions={
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('msgCustomer')}>
                {L('msgCustomer', 'Message customer')}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('msgVendor')}>
                {L('msgVendor', 'Message vendor')}
              </button>
              {open ? (
                <>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setAct('resolve')}>
                    {L('resolve', 'Resolve')}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('refund')}>
                    {L('refund', 'Refund full')}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('partial')}>
                    {L('partial', 'Refund partial')}
                  </button>
                  {!sel.escalated ? (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('escalate')}>
                      {L('escalate', 'Escalate')}
                    </button>
                  ) : null}
                </>
              ) : null}
            </>
          }
        >
          <ul className="admin-top-list">
            {[
              ['customer', sel.customer],
              ['store', sel.storeId],
              ['want', sel.want || '—'],
              ['created', sel.createdAt],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k[0].toUpperCase() + k.slice(1))}</span>
                <strong>{v}</strong>
              </li>
            ))}
            <li>
              <span>{L('col.order', 'Order')}</span>
              <Link className="text-link" to={`/admin/orders?id=${sel.orderId || ''}`}>
                {sel.orderNumber}
              </Link>
            </li>
            {order ? (
              <li>
                <span>{L('orderTotal', 'Order total')}</span>
                <strong>{formatMoney(order.total, locale)}</strong>
              </li>
            ) : null}
          </ul>

          <section className="admin-drawer-section">
            <h3>{L('note', 'Customer note')}</h3>
            <p className="admin-note">{sel.note || '—'}</p>
            {sel.photos?.length ? (
              <div className="admin-photo-strip">
                {sel.photos.map((p, i) => (
                  <img key={`${p}-${i}`} src={p} alt="" />
                ))}
              </div>
            ) : null}
          </section>

          <section className="admin-drawer-section">
            <h3>{L('vendorResponse', 'Vendor response')}</h3>
            <p className="admin-muted">
              {sel.vendorResponded === false
                ? L('noResponse', 'Vendor has not responded')
                : L('responded', 'Vendor responded')}
            </p>
            {messages.length ? (
              <ul className="admin-top-list">
                {messages.map((m, i) => (
                  <li key={i}>
                    <span>
                      <strong>
                        {L(`from.${m.from}`, m.from)}
                        {m.to ? ` → ${L(`from.${m.to}`, m.to)}` : ''}
                      </strong>
                      <br />
                      {m.text}
                    </span>
                    <span className="admin-muted">{m.at}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(act) && Boolean(sel)}
        title={L(`${act}Title`, L(act || 'confirm', 'Confirm'))}
        confirmLabel={act ? L(act, act) : undefined}
        danger={act === 'escalate'}
        disabled={needsText && !canConfirm}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {act === 'partial' ? (
          <input
            type="number"
            min="1"
            max={order?.total || undefined}
            value={amount}
            placeholder={L('amountPh', 'Amount (EGP)')}
            onChange={(e) => setAmount(e.target.value)}
          />
        ) : null}
        {needsText ? (
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              act === 'refund' || act === 'partial'
                ? tOr('admin.common.reasonRequired', 'Reason (required)')
                : L('messagePh', 'Message (required)')
            }
          />
        ) : null}
      </AdminConfirm>
    </div>
  )
}

export default AdminIssues
