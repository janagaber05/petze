import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  approveAdminListing,
  getAdminContentRevision,
  getAdminListing,
  getAdminListings,
  getListingReports,
  hideAdminListing,
  markListingScam,
  removeAdminListing,
  restoreAdminListing,
  subscribeAdminContent,
} from '../data/adminContent.js'
import { formatMoneyLabel } from '../utils/money.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import './AdminPanel.css'

const TYPES = ['sale', 'adopt', 'swap']
const SELLER_TYPES = ['user', 'kennel', 'shelter']
const STATUSES = ['live', 'pending', 'hidden', 'removed', 'sold', 'adopted']
const TONE = { live: 'ok', pending: 'warn', removed: 'danger' }

function AdminMarketplace() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminContent, getAdminContentRevision, getAdminContentRevision)
  const [type, setType] = useState('all')
  const [sellerType, setSellerType] = useState('all')
  const [status, setStatus] = useState(params.get('status') || 'all')
  const [hasReports, setHasReports] = useState('all')
  const [query, setQuery] = useState('')
  const [act, setAct] = useState(null)
  const [reason, setReason] = useState('')

  const L = (k, f) => tOr(`admin.marketplace.${k}`, f)
  const rows = useMemo(
    () => getAdminListings({ type, sellerType, status, hasReports, query }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [type, sellerType, status, hasReports, query, rev],
  )
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id ? getAdminListing(id) : null), [id, rev])
  const reports = useMemo(
    () => (sel ? getListingReports(sel.id) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sel, rev],
  )

  const label = (group, k) => L(`${group}.${k}`, k[0].toUpperCase() + k.slice(1))
  const money = (v) => formatMoneyLabel(v, locale)
  const when = (ms) => new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')
  const chip = (s) => <span className={`admin-chip ${TONE[s] || ''}`}>{label('status', s)}</span>

  function setFilterStatus(v) {
    setStatus(v)
    const next = new URLSearchParams(params)
    if (v === 'all') next.delete('status')
    else next.set('status', v)
    setParams(next, { replace: true })
  }
  const openRow = (r) => setParams({ id: r.id })
  const closeDrawer = () => setParams(status === 'all' ? {} : { status })
  const closeAct = () => {
    setAct(null)
    setReason('')
  }

  function confirmAct() {
    const r = reason.trim()
    if (act === 'remove' && !r) return
    if (act === 'approve') approveAdminListing(sel.id)
    else if (act === 'hide') hideAdminListing(sel.id, r || undefined)
    else if (act === 'restore') restoreAdminListing(sel.id)
    else if (act === 'remove') removeAdminListing(sel.id, r)
    else if (act === 'scam') markListingScam(sel.id, r || undefined)
    closeAct()
    showToast(tOr('admin.common.saved', 'Saved'))
  }

  const needsReason = ['hide', 'remove', 'scam'].includes(act)
  const canHide = sel && ['live', 'pending'].includes(sel.status)
  const canRestore = sel && ['hidden', 'removed'].includes(sel.status)

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <label className="admin-field">
            <span>{tOr('admin.common.search', 'Search')}</span>
            <input
              type="search"
              value={query}
              placeholder={L('searchPh', 'Title, seller, area…')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <AdminFilterSelect
            label={L('filterType', 'Type')}
            value={type}
            onChange={setType}
            options={TYPES.map((k) => [k, label('type', k)])}
            allLabel={tOr('admin.filters.allListingTypes', 'All listing types')}
          />
          <AdminFilterSelect
            label={L('filterSeller', 'Seller type')}
            value={sellerType}
            onChange={setSellerType}
            options={SELLER_TYPES.map((k) => [k, label('sellerType', k)])}
            allLabel={tOr('admin.filters.allSellerTypes', 'All seller types')}
          />
          <AdminFilterSelect
            label={tOr('admin.common.status', 'Status')}
            value={status}
            onChange={setFilterStatus}
            options={STATUSES.map((k) => [k, label('status', k)])}
            allLabel={tOr('admin.filters.allStatuses', 'All statuses')}
          />
          <AdminFilterSelect
            label={L('col.reports', 'Reports')}
            value={hasReports}
            onChange={setHasReports}
            options={[
              ['yes', L('withReports', 'With reports')],
              ['no', L('noReportsOpt', 'No reports')],
            ]}
            allLabel={tOr('admin.filters.allReports', 'All reports')}
          />
        </div>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['photo', 'title', 'type', 'seller', 'price', 'area', 'status', 'reports', 'posted'].map(
                  (c) => (
                    <th key={c}>{L(`col.${c}`, c[0].toUpperCase() + c.slice(1))}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => openRow(r)}>
                  <td>
                    <img className="admin-thumb" src={r.photo} alt="" />
                  </td>
                  <td className="admin-wrap">
                    <button type="button" className="text-link" onClick={() => openRow(r)}>
                      {r.title}
                    </button>
                  </td>
                  <td className="admin-nowrap">{label('type', r.type)}</td>
                  <td className="admin-wrap">
                    {r.sellerName}
                    <br />
                    <span className="admin-muted">{label('sellerType', r.sellerType)}</span>
                  </td>
                  <td className="admin-nowrap">{money(r.price)}</td>
                  <td className="admin-wrap">{r.area || '—'}</td>
                  <td>{chip(r.status)}</td>
                  <td className="admin-nowrap">
                    {r.reports ? <span className="admin-chip danger">{r.reports}</span> : 0}
                  </td>
                  <td className="admin-nowrap">{when(r.postedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No listings match')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={sel.title}
          subtitle={chip(sel.status)}
          onClose={closeDrawer}
          actions={
            <>
              {sel.status === 'pending' ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAct('approve')}>
                  {L('approve', 'Approve')}
                </button>
              ) : null}
              {canHide ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('hide')}>
                  {L('hide', 'Hide')}
                </button>
              ) : null}
              {canRestore ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('restore')}>
                  {L('restore', 'Restore')}
                </button>
              ) : null}
              {sel.status !== 'removed' ? (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('remove')}>
                  {L('remove', 'Remove')}
                </button>
              ) : null}
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('scam')}>
                {L('scam', 'Mark as scam')}
              </button>
            </>
          }
        >
          {sel.photos.length ? (
            <div className="admin-photo-strip">
              {sel.photos.map((p, i) => (
                <img key={`${p}-${i}`} src={p} alt="" />
              ))}
            </div>
          ) : null}

          <ul className="admin-top-list">
            {[
              ['type', label('type', sel.type)],
              ['price', money(sel.price)],
              ['area', sel.area || '—'],
              ['posted', when(sel.postedAt)],
              ['chats', sel.chats],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k[0].toUpperCase() + k.slice(1))}</span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          {sel.about ? <p className="admin-note">{sel.about}</p> : null}
          {sel.moderation?.reason ? (
            <p className="admin-note">
              {L('modReason', 'Moderation reason')}: {sel.moderation.reason}
            </p>
          ) : null}

          <section className="admin-drawer-section">
            <h3>{L('seller', 'Seller')}</h3>
            <div className="admin-card">
              <strong>{sel.sellerName}</strong>{' '}
              <span className="admin-chip">{label('sellerType', sel.sellerType)}</span>
              {sel.sellerLink ? (
                <p>
                  <Link className="text-link" to={sel.sellerLink}>
                    {L('viewSeller', 'View seller')}
                  </Link>
                </p>
              ) : null}
            </div>
          </section>

          <section className="admin-drawer-section">
            <h3>
              {L('col.reports', 'Reports')} ({reports.length})
            </h3>
            {reports.length ? (
              <ul className="admin-top-list">
                {reports.map((rp) => (
                  <li key={rp.id}>
                    <span>
                      <strong>{rp.reason}</strong>
                      <br />
                      <span className="admin-muted">
                        {rp.reporter}
                        {rp.note ? ` · ${rp.note}` : ''}
                      </span>
                    </span>
                    <span className="admin-chip">{tOr(`admin.reports.status.${rp.status}`, rp.status)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="admin-muted">{L('noReports', 'No reports')}</p>
            )}
          </section>
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(act) && Boolean(sel)}
        title={L(`${act}Title`, `${act ? act[0].toUpperCase() + act.slice(1) : ''} listing`)}
        confirmLabel={act ? L(act, act) : undefined}
        danger={['remove', 'scam'].includes(act)}
        disabled={act === 'remove' && !reason.trim()}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {act === 'scam' ? <p>{L('scamBody', 'Removes the listing and warns the seller.')}</p> : null}
        {needsReason ? (
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              act === 'remove'
                ? tOr('admin.common.reasonRequired', 'Reason (required)')
                : tOr('admin.common.reasonOptional', 'Reason (optional)')
            }
          />
        ) : null}
      </AdminConfirm>
    </div>
  )
}

export default AdminMarketplace
