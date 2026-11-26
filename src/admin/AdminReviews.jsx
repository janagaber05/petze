import { useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAdminReview,
  getAdminReviews,
  getAdminReviewsRevision,
  hideAdminReview,
  removeAbusiveReview,
  removeReviewReply,
  restoreAdminReview,
  subscribeAdminReviews,
} from '../data/adminReviews.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import './AdminPanel.css'

const YES_NO = ['yes', 'no']
const snip = (s, n = 60) => (s && s.length > n ? `${s.slice(0, n).trim()}…` : s || '—')

function AdminReviews() {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminReviews, getAdminReviewsRevision, getAdminReviewsRevision)
  const [targetType, setTargetType] = useState('all')
  const [reported, setReported] = useState('all')
  const [hiddenFilter, setHiddenFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [act, setAct] = useState(null)
  const [reason, setReason] = useState('')

  const L = (k, f) => tOr(`admin.reviews.${k}`, f)
  const rows = useMemo(
    () => getAdminReviews({ targetType, reported, hiddenFilter, query }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [targetType, reported, hiddenFilter, query, rev],
  )
  const targetTypes = useMemo(
    () => [...new Set(getAdminReviews().map((r) => r.targetType))].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rev],
  )
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id ? getAdminReview(id) : null), [id, rev])

  const yesNo = (k) => tOr(`admin.common.${k}`, k === 'yes' ? 'Yes' : 'No')
  const closeAct = () => {
    setAct(null)
    setReason('')
  }
  const stars = (n) => '★'.repeat(n || 0)

  function confirmAct() {
    if (act === 'remove' && !reason.trim()) return
    if (act === 'hide') hideAdminReview(sel.id, reason.trim())
    else if (act === 'restore') restoreAdminReview(sel.id)
    else if (act === 'remove') {
      removeAbusiveReview(sel.id, reason)
      setParams({})
    } else if (act === 'reply') removeReviewReply(sel.id)
    closeAct()
    showToast(tOr('admin.common.saved', 'Saved'))
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <label className="admin-field">
            <span>{tOr('admin.common.search', 'Search')}</span>
            <input
              type="search"
              value={query}
              placeholder={L('searchPh', 'Author, text, target…')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <AdminFilterSelect
            label={L('col.target', 'Target')}
            value={targetType}
            onChange={setTargetType}
            options={targetTypes.map((k) => [k, L(`type.${k}`, k)])}
            allLabel={tOr('admin.filters.allTargets', 'All targets')}
          />
          <AdminFilterSelect
            label={L('col.reported', 'Reported')}
            value={reported}
            onChange={setReported}
            options={YES_NO.map((k) => [k, yesNo(k)])}
            allLabel={tOr('admin.filters.allReported', 'All reported')}
          />
          <AdminFilterSelect
            label={L('col.hidden', 'Hidden')}
            value={hiddenFilter}
            onChange={setHiddenFilter}
            options={YES_NO.map((k) => [k, yesNo(k)])}
            allLabel={tOr('admin.filters.allVisibility', 'All visibility')}
          />
        </div>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['target', 'author', 'rating', 'text', 'reply', 'reported', 'date', 'hidden'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c[0].toUpperCase() + c.slice(1))}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => setParams({ id: r.id })}>
                  <td className="admin-wrap">
                    <button type="button" className="text-link" onClick={() => setParams({ id: r.id })}>
                      {r.targetLabel}
                    </button>
                  </td>
                  <td className="admin-wrap">{r.author}</td>
                  <td className="admin-nowrap">{stars(r.rating)}</td>
                  <td className="admin-wrap">{snip(r.text)}</td>
                  <td className="admin-wrap">{snip(r.reply, 40)}</td>
                  <td>{r.reported ? <span className="admin-chip danger">{yesNo('yes')}</span> : yesNo('no')}</td>
                  <td className="admin-nowrap">{r.date}</td>
                  <td>{r.hidden ? <span className="admin-chip warn">{yesNo('yes')}</span> : yesNo('no')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No reviews match')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={sel.targetLabel}
          subtitle={
            <>
              {sel.reported ? <span className="admin-chip danger">{L('col.reported', 'Reported')}</span> : null}{' '}
              {sel.hidden ? <span className="admin-chip warn">{L('col.hidden', 'Hidden')}</span> : null}
            </>
          }
          onClose={() => setParams({})}
          actions={
            <>
              {sel.hidden ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAct('restore')}>
                  {L('restore', 'Restore')}
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('hide')}>
                  {L('hide', 'Hide')}
                </button>
              )}
              {sel.reply ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('reply')}>
                  {L('removeReply', 'Remove reply')}
                </button>
              ) : null}
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('remove')}>
                {L('remove', 'Remove abusive')}
              </button>
            </>
          }
        >
          <ul className="admin-top-list">
            {[
              ['author', sel.author],
              ['rating', stars(sel.rating)],
              ['date', sel.date],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k[0].toUpperCase() + k.slice(1))}</span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          <p className="admin-note">{sel.text || '—'}</p>
          {sel.photos?.length ? (
            <div className="admin-photo-strip">
              {sel.photos.map((p, i) => (
                <img key={`${p}-${i}`} src={p} alt="" />
              ))}
            </div>
          ) : null}
          <section className="admin-drawer-section">
            <h3>{L('col.reply', 'Reply')}</h3>
            <p className="admin-note">{sel.reply || '—'}</p>
          </section>
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(act) && Boolean(sel)}
        title={L(`${act}Title`, L(act || 'confirm', 'Confirm'))}
        confirmLabel={act ? L(`${act}Btn`, L(act, act)) : undefined}
        danger={act === 'remove' || act === 'reply'}
        disabled={act === 'remove' && !reason.trim()}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {act === 'hide' || act === 'remove' ? (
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

export default AdminReviews
