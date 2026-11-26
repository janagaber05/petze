import { useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { VerifiedIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  extendLostFoundExpiry,
  getAdminContentRevision,
  getAdminLostFoundPost,
  getAdminLostFoundPosts,
  hideLostFoundPost,
  removeLostFoundPost,
  sendLostFoundAreaAlert,
  subscribeAdminContent,
  verifyLostFoundPost,
} from '../data/adminContent.js'
import { getReports } from '../data/adminReports.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import './AdminPanel.css'

const TYPES = ['lost', 'found', 'reunited', 'expired', 'removed']
const TONE = { lost: 'warn', found: 'ok', reunited: 'ok', removed: 'danger' }

function AdminLostFound() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminContent, getAdminContentRevision, getAdminContentRevision)
  const [type, setType] = useState('all')
  const [hasReports, setHasReports] = useState('all')
  const [query, setQuery] = useState('')
  const [act, setAct] = useState(null)
  const [reason, setReason] = useState('')
  const [radius, setRadius] = useState('3')

  const L = (k, f) => tOr(`admin.lostFound.${k}`, f)
  const rows = useMemo(
    () => getAdminLostFoundPosts({ type, hasReports, query }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [type, hasReports, query, rev],
  )
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id ? getAdminLostFoundPost(id) : null), [id, rev])
  const reports = useMemo(
    () => (sel ? getReports({ targetType: 'lostFound' }).filter((r) => r.targetId === sel.id) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sel, rev],
  )

  const typeLabel = (k) => L(`type.${k}`, k[0].toUpperCase() + k.slice(1))
  const radiusNum = Number(radius)
  const radiusOk = Number.isFinite(radiusNum) && radiusNum >= 1 && radiusNum <= 10
  const chip = (r) => (
    <>
      <span className={`admin-chip ${TONE[r.type] || ''}`}>{typeLabel(r.type)}</span>
      {r.verified ? (
        <span className="verified" title={L('verified', 'Verified by Petze')}>
          <VerifiedIcon />
        </span>
      ) : null}
    </>
  )
  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))
  const closeAct = () => {
    setAct(null)
    setReason('')
  }

  function extend(days) {
    extendLostFoundExpiry(sel.id, days)
    saved()
  }

  function confirmAct() {
    if (act === 'remove' && !reason.trim()) return
    if (act === 'alert' && !radiusOk) return
    if (act === 'hide') hideLostFoundPost(sel.id, reason.trim() || undefined)
    else if (act === 'remove') removeLostFoundPost(sel.id, reason.trim())
    else if (act === 'alert') {
      sendLostFoundAreaAlert(sel.id, radiusNum)
      showToast(L('alertSent', 'Area alert sent'))
      closeAct()
      return
    }
    closeAct()
    saved()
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
              placeholder={L('searchPh', 'Pet, area…')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <AdminFilterSelect
            label={L('filterType', 'Type')}
            value={type}
            onChange={setType}
            options={TYPES.map((k) => [k, typeLabel(k)])}
            allLabel={tOr('admin.filters.allPostTypes', 'All post types')}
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
                {['photo', 'pet', 'type', 'area', 'posted', 'sightings', 'reports'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c[0].toUpperCase() + c.slice(1))}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => setParams({ id: r.id })}>
                  <td>
                    <img className="admin-thumb" src={r.photo} alt="" />
                  </td>
                  <td className="admin-wrap">
                    <button type="button" className="text-link" onClick={() => setParams({ id: r.id })}>
                      {r.pet}
                    </button>
                  </td>
                  <td>{chip(r)}</td>
                  <td className="admin-wrap">{r.area}</td>
                  <td className="admin-nowrap">{r.posted}</td>
                  <td>{r.sightings}</td>
                  <td>{r.reports ? <span className="admin-chip danger">{r.reports}</span> : 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No posts match')}</div>
      )}

      {sel ? (
        <AdminDrawer
          title={sel.pet}
          subtitle={chip(sel)}
          onClose={() => setParams({})}
          actions={
            <>
              {!sel.verified ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    verifyLostFoundPost(sel.id)
                    saved()
                  }}
                >
                  {L('verify', 'Verify')}
                </button>
              ) : null}
              {!sel.moderation?.hidden ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('hide')}>
                  {L('hide', 'Hide')}
                </button>
              ) : null}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => extend(7)}>
                {L('extend7', 'Extend +7d')}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => extend(30)}>
                {L('extend30', 'Extend +30d')}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAct('alert')}>
                {L('alert', 'Send area alert')}
              </button>
              {!sel.moderation?.removed ? (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setAct('remove')}>
                  {L('remove', 'Remove')}
                </button>
              ) : null}
            </>
          }
        >
          {sel.photo ? (
            <div className="admin-photo-strip">
              <img src={sel.photo} alt="" />
            </div>
          ) : null}
          <ul className="admin-top-list">
            {[
              ['area', sel.area],
              ['posted', sel.posted],
              ['sightings', sel.sightings],
              ['reports', sel.reports],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k[0].toUpperCase() + k.slice(1))}</span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          {sel.post?.description ? <p className="admin-note">{sel.post.description}</p> : null}
          {sel.moderation?.reason ? (
            <p className="admin-note">
              {L('modReason', 'Moderation reason')}: {sel.moderation.reason}
            </p>
          ) : null}
          {sel.moderation?.expiresAt ? (
            <p className="admin-note">
              {L('expires', 'Expires')}:{' '}
              {new Date(sel.moderation.expiresAt).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}
            </p>
          ) : null}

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
        title={L(`${act}Title`, act === 'alert' ? 'Send area alert' : `${act} post`)}
        confirmLabel={act ? L(act, act) : undefined}
        danger={act === 'remove'}
        disabled={(act === 'remove' && !reason.trim()) || (act === 'alert' && !radiusOk)}
        onConfirm={confirmAct}
        onClose={closeAct}
      >
        {act === 'alert' ? (
          <label className="admin-field">
            <span>{L('radius', 'Radius (km, 1–10)')}</span>
            <input
              type="number"
              min="1"
              max="10"
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
            />
          </label>
        ) : (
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
        )}
      </AdminConfirm>
    </div>
  )
}

export default AdminLostFound
