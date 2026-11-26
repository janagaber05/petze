import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAdminContentRevision,
  getAdminListing,
  getAdminLostFoundPost,
  subscribeAdminContent,
} from '../data/adminContent.js'
import {
  dismissReport,
  formatReportTargetLabel,
  getAdminReportsRevision,
  getReport,
  getReports,
  removeReportedContent,
  subscribeAdminReports,
  suspendReportedUser,
  warnReportedUser,
} from '../data/adminReports.js'
import { getAdminReview, getAdminReviewsRevision, subscribeAdminReviews } from '../data/adminReviews.js'
import { getConversation } from '../data/chat.js'
import { getProvider } from '../data/providerProfiles.js'
import { getStore } from '../data/stores.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import './AdminPanel.css'

const TARGETS = ['listing', 'lostFound', 'review', 'chat', 'store', 'provider', 'order']
const STATUSES = ['new', 'in_review', 'actioned', 'dismissed']
const TONE = { new: 'warn', in_review: 'warn', actioned: 'ok' }
const REMOVABLE = ['listing', 'lostFound', 'review']
const USER_ACTIONS = ['listing', 'chat']
const LINKS = {
  listing: '/admin/marketplace',
  lostFound: '/admin/lost-found',
  review: '/admin/reviews',
  store: '/admin/vendors',
  provider: '/admin/providers',
  order: '/admin/orders',
}

/** Prefer stored snapshot; fall back to live lookups for chat lines etc. */
function targetContext(r) {
  if (!r) return null
  const snap = r.target
  const label = formatReportTargetLabel(r)
  const base = snap?.title
    ? {
        title: label,
        photo: snap.photo,
        sub: [snap.ownerName, snap.ownerType].filter(Boolean).join(' · '),
        link: snap.link,
      }
    : null
  try {
    if (r.targetType === 'chat') {
      const c = getConversation(r.targetId)
      const last = (c?.messages || []).slice(-4).map((m) => m.text).filter(Boolean)
      return {
        title: base?.title || c?.peer?.name || r.targetId,
        photo: base?.photo || c?.peer?.avatar,
        sub: base?.sub,
        lines: last,
        link: base?.link,
      }
    }
    if (r.targetType === 'review') {
      const v = getAdminReview(r.targetId)
      return {
        title: base?.title || (v ? `${v.author} · ${'★'.repeat(v.rating || 0)}` : r.targetId),
        photo: base?.photo,
        sub: v?.text || base?.sub,
        link: base?.link || `/admin/reviews?id=${r.targetId}`,
      }
    }
    if (r.targetType === 'listing') {
      const l = getAdminListing(r.targetId)
      return (
        base ||
        (l && {
          title: `${l.title} · ${l.typeLabel}${l.area ? ` · ${l.area}` : ''}`,
          photo: l.photo,
          sub: l.sellerName,
          link: `/admin/marketplace?id=${r.targetId}`,
        })
      )
    }
    if (r.targetType === 'lostFound') {
      const p = getAdminLostFoundPost(r.targetId)
      return (
        base ||
        (p && {
          title: `${p.pet} · ${p.type}${p.area ? ` · ${p.area}` : ''}`,
          photo: p.photo,
          sub: p.area,
          link: `/admin/lost-found?id=${r.targetId}`,
        })
      )
    }
    if (r.targetType === 'store') {
      const s = getStore(r.targetId)
      return base || (s && { title: s.name, photo: s.logo, sub: s.specialty })
    }
    if (r.targetType === 'provider') {
      const p = getProvider(r.targetId)
      return base || (p && { title: p.name, photo: p.photo || p.logo, sub: p.specialty })
    }
  } catch {
    return base
  }
  return base
}

function AdminReports() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = [
    useSyncExternalStore(subscribeAdminReports, getAdminReportsRevision, getAdminReportsRevision),
    useSyncExternalStore(subscribeAdminContent, getAdminContentRevision, getAdminContentRevision),
    useSyncExternalStore(subscribeAdminReviews, getAdminReviewsRevision, getAdminReviewsRevision),
  ].join('-')
  const [targetType, setTargetType] = useState(params.get('targetType') || 'all')
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState(params.get('status') || 'all')
  const [act, setAct] = useState(null)
  const [text, setText] = useState('')
  const [days, setDays] = useState('7')

  const L = (k, f) => tOr(`admin.reports.${k}`, f)
  const rows = useMemo(() => {
    const q = reason.trim().toLowerCase()
    return getReports({
      targetType: targetType === 'all' ? undefined : targetType,
      status: status === 'all' ? undefined : status,
    })
      .filter((r) => !q || r.reason.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetType, reason, status, rev])
  const reasons = useMemo(
    () => [...new Set(getReports().map((r) => r.reason))].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rev],
  )
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id ? getReport(id) : null), [id, rev])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ctx = useMemo(() => targetContext(sel), [sel, rev])

  const typeLabel = (k) => L(`target.${k}`, k)
  const statusLabel = (k) => L(`status.${k}`, k.replace('_', ' '))
  const when = (ms) => new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')
  const chip = (s) => <span className={`admin-chip ${TONE[s] || ''}`}>{statusLabel(s)}</span>
  const closeAct = () => {
    setAct(null)
    setText('')
    setDays('7')
  }
  const done = () => showToast(tOr('admin.common.saved', 'Saved'))

  async function confirmAct() {
    if (act === 'suspend' && !text.trim()) return
    const rid = sel.id
    if (act === 'dismiss') dismissReport(rid)
    else if (act === 'remove') await removeReportedContent(rid)
    else if (act === 'warn') warnReportedUser(rid, text.trim() || undefined)
    else if (act === 'suspend') suspendReportedUser(rid, { days: Number(days), reason: text.trim() })
    closeAct()
    done()
  }

  const closed = sel && ['actioned', 'dismissed'].includes(sel.status)

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <AdminFilterSelect
            label={L('filterTarget', 'Target type')}
            value={targetType}
            onChange={setTargetType}
            options={TARGETS.map((k) => [k, typeLabel(k)])}
            allLabel={tOr('admin.filters.allTargets', 'All targets')}
          />
          <label className="admin-field">
            <span>{L('filterReason', 'Reason')}</span>
            <input
              list="admin-report-reasons"
              value={reason}
              placeholder={L('reasonPh', 'Any reason')}
              onChange={(e) => setReason(e.target.value)}
            />
            <datalist id="admin-report-reasons">
              {reasons.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </label>
          <AdminFilterSelect
            label={tOr('admin.common.status', 'Status')}
            value={status}
            onChange={setStatus}
            options={STATUSES.map((k) => [k, statusLabel(k)])}
            allLabel={tOr('admin.filters.allStatuses', 'All statuses')}
          />
        </div>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['target', 'reason', 'reporter', 'status', 'date'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c[0].toUpperCase() + c.slice(1))}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => setParams({ id: r.id })}>
                  <td className="admin-wrap">
                    <div className="admin-logo-cell">
                      {r.target?.photo ? <img src={r.target.photo} alt="" /> : null}
                      <div>
                        <button type="button" className="text-link" onClick={() => setParams({ id: r.id })}>
                          {formatReportTargetLabel(r)}
                        </button>
                        <br />
                        <span className="admin-muted">{typeLabel(r.targetType)}</span>
                      </div>
                    </div>
                  </td>
                  <td className="admin-wrap">{r.reason}</td>
                  <td className="admin-wrap">
                    {r.reporter}
                    {r.reporterPhone ? (
                      <>
                        <br />
                        <span className="admin-muted admin-nowrap">{r.reporterPhone}</span>
                      </>
                    ) : null}
                  </td>
                  <td>{chip(r.status)}</td>
                  <td className="admin-nowrap">{when(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No reports match')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={`${typeLabel(sel.targetType)} · ${sel.reason}`}
          subtitle={chip(sel.status)}
          onClose={() => setParams({})}
          actions={
            !closed ? (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('dismiss')}>
                  {L('dismiss', 'Dismiss')}
                </button>
                {REMOVABLE.includes(sel.targetType) ? (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('remove')}>
                    {L('remove', 'Remove content')}
                  </button>
                ) : null}
                {USER_ACTIONS.includes(sel.targetType) ? (
                  <>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('warn')}>
                      {L('warn', 'Warn user')}
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('suspend')}>
                      {L('suspend', 'Suspend user')}
                    </button>
                  </>
                ) : null}
              </>
            ) : null
          }
        >
          <ul className="admin-top-list">
            {[
              ['reporter', sel.reporter],
              ['phone', sel.reporterPhone || '—'],
              ['date', when(sel.createdAt)],
              ['target', formatReportTargetLabel(sel)],
              ['owner', sel.target?.ownerName || '—'],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k[0].toUpperCase() + k.slice(1))}</span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          {sel.note ? <p className="admin-note">{sel.note}</p> : null}

          <section className="admin-drawer-section">
            <h3>{L('context', 'Reported content')}</h3>
            {ctx ? (
              <div className="admin-card">
                <div className="admin-logo-cell">
                  {ctx.photo ? <img src={ctx.photo} alt="" /> : null}
                  <div>
                    <strong>{ctx.title}</strong>
                    {ctx.sub ? <p className="admin-muted">{ctx.sub}</p> : null}
                  </div>
                </div>
                {ctx.lines?.length ? (
                  <ul className="admin-top-list">
                    {ctx.lines.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                ) : null}
                {ctx.link || LINKS[sel.targetType] ? (
                  <p>
                    <Link
                      className="text-link"
                      to={ctx.link || `${LINKS[sel.targetType]}?id=${sel.targetId}`}
                    >
                      {L('open', 'Open in admin')}
                    </Link>
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="admin-muted">{L('noContext', 'Content no longer available')}</p>
            )}
          </section>
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(act) && Boolean(sel)}
        title={L(`${act}Title`, L(act || 'confirm', 'Confirm'))}
        confirmLabel={act ? L(`${act}Btn`, L(act, act)) : undefined}
        danger={['remove', 'suspend'].includes(act)}
        disabled={act === 'suspend' && !text.trim()}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {act === 'suspend' ? (
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">{tOr('admin.users.day1', '1 day')}</option>
            <option value="7">{tOr('admin.users.day7', '7 days')}</option>
            <option value="30">{tOr('admin.users.day30', '30 days')}</option>
          </select>
        ) : null}
        {act === 'warn' || act === 'suspend' ? (
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              act === 'suspend'
                ? tOr('admin.common.reasonRequired', 'Reason (required)')
                : tOr('admin.common.reasonOptional', 'Reason (optional)')
            }
          />
        ) : null}
        {act === 'remove' ? <p>{L('removeBody', 'Remove the reported content and mark this report actioned?')}</p> : null}
        {act === 'dismiss' ? <p>{L('dismissBody', 'Dismiss this report with no action?')}</p> : null}
      </AdminConfirm>
    </div>
  )
}

export default AdminReports
