import { useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  approvePayout,
  getAdminFinanceRevision,
  getAdminPayout,
  getAdminPayouts,
  holdPayout,
  markPayoutPaid,
  subscribeAdminFinance,
} from '../data/adminFinance.js'
import { formatMoney } from '../utils/money.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import AdminVendorName from './AdminVendorName.jsx'
import './AdminPanel.css'

const STATUSES = ['requested', 'approved', 'on_hold', 'paid']
const TONE = { requested: 'warn', on_hold: 'danger', paid: 'ok' }

function AdminPayouts() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminFinance, getAdminFinanceRevision, getAdminFinanceRevision)
  const [status, setStatus] = useState(params.get('status') || 'all')
  const [store, setStore] = useState('all')
  const [act, setAct] = useState(null)
  const [text, setText] = useState('')

  const L = (k, f) => tOr(`admin.payouts.${k}`, f)
  const money = (v) => formatMoney(v, locale)
  const statusLabel = (s) => L(`status.${s}`, s)
  const chip = (s) => <span className={`admin-chip ${TONE[s] || ''}`}>{statusLabel(s)}</span>

  /* eslint-disable react-hooks/exhaustive-deps */
  const rows = useMemo(() => getAdminPayouts({ status, store }), [status, store, rev])
  const stores = useMemo(() => {
    const map = new Map()
    getAdminPayouts().forEach((p) => map.set(p.storeId, p.storeName))
    return [...map.entries()]
  }, [rev])
  const id = params.get('id')
  const sel = useMemo(() => (id ? getAdminPayout(id) : null), [id, rev])
  /* eslint-enable react-hooks/exhaustive-deps */

  const closeDrawer = () => setParams(status === 'all' ? {} : { status })
  const closeAct = () => {
    setAct(null)
    setText('')
  }
  const needsText = act === 'hold' || act === 'paid'

  function confirmAct() {
    if (needsText && !text.trim()) return
    if (act === 'approve') approvePayout(sel.id)
    else if (act === 'hold') holdPayout(sel.id, text)
    else if (act === 'paid') markPayoutPaid(sel.id, text)
    closeAct()
    showToast(tOr('admin.common.saved', 'Saved'))
  }

  const canApprove = sel && ['requested', 'on_hold'].includes(sel.status)
  const canHold = sel && ['requested', 'approved'].includes(sel.status)
  const canPay = sel && sel.status === 'approved'

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <AdminFilterSelect
            label={tOr('admin.common.status', 'Status')}
            value={status}
            onChange={setStatus}
            options={STATUSES.map((k) => [k, statusLabel(k)])}
            allLabel={tOr('admin.filters.allStatuses', 'All statuses')}
          />
          <AdminFilterSelect
            label={L('col.store', 'Store')}
            value={store}
            onChange={setStore}
            options={stores}
            allLabel={tOr('admin.filters.allStores', 'All stores')}
          />
        </div>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['store', 'period', 'orders', 'gross', 'commission', 'net', 'bank', 'status'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => setParams({ id: r.id })}>
                  <td className="admin-wrap">
                    <AdminVendorName storeId={r.storeId} name={r.storeName} />
                  </td>
                  <td className="admin-nowrap">{r.period}</td>
                  <td className="admin-nowrap">{r.orders}</td>
                  <td className="admin-nowrap">{money(r.gross)}</td>
                  <td className="admin-nowrap">{money(r.commission)}</td>
                  <td className="admin-nowrap">
                    <strong>{money(r.net)}</strong>
                  </td>
                  <td className="admin-nowrap">{r.bankMasked}</td>
                  <td>{chip(r.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No payouts match')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={sel.storeName}
          subtitle={chip(sel.status)}
          onClose={closeDrawer}
          actions={
            <>
              {canApprove ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAct('approve')}>
                  {L('approve', 'Approve')}
                </button>
              ) : null}
              {canPay ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAct('paid')}>
                  {L('markPaid', 'Mark paid')}
                </button>
              ) : null}
              {canHold ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('hold')}>
                  {L('hold', 'Hold')}
                </button>
              ) : null}
            </>
          }
        >
          <ul className="admin-top-list">
            {[
              ['period', sel.period],
              ['date', sel.date],
              ['orders', sel.orders],
              ['gross', money(sel.gross)],
              ['commission', money(sel.commission)],
              ['refunds', money(sel.refunds)],
              ['net', money(sel.net)],
              ['bank', sel.bankMasked],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k)}</span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          {sel.holdReason ? (
            <p className="admin-note">
              {L('holdReason', 'Hold reason')}: {sel.holdReason}
            </p>
          ) : null}
          {sel.reference ? (
            <p className="admin-note">
              {L('reference', 'Reference')}: {sel.reference}
            </p>
          ) : null}
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(act) && Boolean(sel)}
        title={L(`${act}Title`, act ? act[0].toUpperCase() + act.slice(1) : '')}
        confirmLabel={act ? L(act === 'paid' ? 'markPaid' : act, act) : undefined}
        disabled={needsText && !text.trim()}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {sel && act ? (
          <p>
            {sel.storeName} · {money(sel.net)}
          </p>
        ) : null}
        {needsText ? (
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              act === 'hold'
                ? tOr('admin.common.reasonRequired', 'Reason (required)')
                : L('referencePh', 'Transfer reference (required)')
            }
          />
        ) : null}
      </AdminConfirm>
    </div>
  )
}

export default AdminPayouts
