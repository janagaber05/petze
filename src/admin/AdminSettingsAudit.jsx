import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  exportAdminAuditCsv,
  getAdminAuditLog,
  getAdminAuditRevision,
  getAuditActionTypes,
  getAuditAdminNames,
  getAuditTargetTypes,
  subscribeAdminAudit,
} from '../data/adminAudit.js'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import { fromInputDate } from './adminDates.js'
import './AdminPanel.css'

/** targetType → admin route (null = no admin page). */
function targetHref(type, id) {
  const q = id ? `?id=${encodeURIComponent(id)}` : ''
  const map = {
    user: `/admin/users${q}`,
    vendor: `/admin/vendors${q}`,
    store: `/admin/vendors${q}`,
    provider: '/admin/providers',
    order: `/admin/orders${q}`,
    issue: `/admin/issues${q}`,
    report: `/admin/reports${q}`,
    review: `/admin/reviews${q}`,
    listing: `/admin/marketplace${q}`,
    lostFound: `/admin/lost-found${q}`,
    payout: `/admin/payouts${q}`,
    strayReport: `/admin/sos?tab=stray${id ? `&id=${encodeURIComponent(id)}` : ''}`,
    strayPartner: '/admin/sos?tab=partners',
    banner: '/admin/content?tab=banners',
    promo: '/admin/content?tab=promos',
    category: '/admin/content?tab=categories',
    broadcast: '/admin/broadcasts',
    vendorType: '/admin/finance',
    zone: '/admin/settings?tab=zones',
    admin: '/admin/settings?tab=team',
    settings: id === 'fees' ? '/admin/finance' : '/admin/settings',
  }
  return map[type] || null
}

export default function AdminSettingsAudit() {
  const { tOr, locale } = useLocale()
  const rev = useSyncExternalStore(subscribeAdminAudit, getAdminAuditRevision, getAdminAuditRevision)
  const [admin, setAdmin] = useState('all')
  const [action, setAction] = useState('all')
  const [targetType, setTargetType] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const L = (k, f) => tOr(`admin.settings.audit.${k}`, f)

  const filters = {
    admin,
    action,
    targetType,
    from: fromInputDate(from),
    to: fromInputDate(to, true),
  }
  /* eslint-disable react-hooks/exhaustive-deps */
  const rows = useMemo(() => getAdminAuditLog({ ...filters, limit: 100 }), [admin, action, targetType, from, to, rev])
  const admins = useMemo(() => getAuditAdminNames(), [rev])
  const actions = useMemo(() => getAuditActionTypes(), [rev])
  const targets = useMemo(() => getAuditTargetTypes(), [rev])
  /* eslint-enable react-hooks/exhaustive-deps */

  const when = (ms) =>
    new Date(ms).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })

  function exportCsv() {
    const blob = new Blob([exportAdminAuditCsv(filters)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'petze-audit-log.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="admin-toolbar">
        <div className="admin-filters">
          <AdminFilterSelect
            label={L('admin', 'Admin')}
            value={admin}
            onChange={setAdmin}
            options={admins.map((n) => [n, n])}
            allLabel={L('allAdmins', 'All admins')}
          />
          <AdminFilterSelect
            label={L('action', 'Action')}
            value={action}
            onChange={setAction}
            options={actions.map((n) => [n, n])}
            allLabel={L('allActions', 'All actions')}
          />
          <AdminFilterSelect
            label={L('target', 'Target')}
            value={targetType}
            onChange={setTargetType}
            options={targets.map((n) => [n, n])}
            allLabel={tOr('admin.filters.allTargets', 'All targets')}
          />
          <label className="admin-field">
            <span>{L('from', 'From')}</span>
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="admin-field">
            <span>{L('to', 'To')}</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}>
          {L('export', 'Export CSV')}
        </button>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['time', 'admin', 'action', 'target', 'note'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const href = targetHref(e.targetType, e.targetId)
                return (
                  <tr key={e.id}>
                    <td className="admin-nowrap">{when(e.at)}</td>
                    <td className="admin-wrap">{e.admin}</td>
                    <td>
                      <span className="admin-chip">{e.action}</span>
                    </td>
                    <td className="admin-nowrap">
                      {e.targetType ? (
                        href ? (
                          <Link className="text-link" to={href}>
                            {e.targetType} · {e.targetId}
                          </Link>
                        ) : (
                          `${e.targetType} · ${e.targetId}`
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="admin-wrap">{e.note || '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No audit entries match')}</div>
      )}
    </>
  )
}
