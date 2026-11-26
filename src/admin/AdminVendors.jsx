import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { VerifiedIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  featureStore,
  getAdminModerationRevision,
  getCommissionOverride,
  isStoreFeatured,
  isVendorBadgeVerified,
  isVendorSuspended,
  reinstateVendor,
  setCommissionOverride,
  setVendorVerifiedBadge,
  subscribeAdminModeration,
  suspendVendor,
} from '../data/adminModeration.js'
import { getAdminVendorRows } from '../data/adminDashboard.js'
import {
  getVendorRevision,
  getVendorSettings,
  getVendorStoreStatus,
  subscribeVendor,
  vendorSettingsSeed,
} from '../data/vendor.js'
import { formatMoney } from '../utils/money.js'
import AdminConfirm from './AdminConfirm.jsx'
import './AdminPanel.css'

const TYPES = ['kitchen', 'store', 'pharmacy', 'kennel']
const STATE_TONE = { open: 'ok', busy: 'warn', closed: '' }

function useRevs() {
  const a = useSyncExternalStore(subscribeAdminModeration, getAdminModerationRevision, getAdminModerationRevision)
  const b = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  return `${a}-${b}`
}

function AdminVendors() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const revs = useRevs()
  const [fType, setFType] = useState('all')
  const [fStatus, setFStatus] = useState('all')
  const [fVerify, setFVerify] = useState('all')
  const [selected, setSelected] = useState(params.get('id') || null)
  const [commission, setCommission] = useState('')
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [reason, setReason] = useState('')

  const rows = useMemo(() => {
    return getAdminVendorRows().map((base) => {
      const hasSettings = Boolean(vendorSettingsSeed[base.id])
      const s = hasSettings ? getVendorSettings(base.id) : null
      return {
        id: base.id,
        type: base.type,
        name:
          locale === 'ar'
            ? s?.nameAr || s?.name || base.name
            : s?.name || base.name,
        logo: s?.logo || base.logo,
        area: s?.area || base.area,
        phone: s?.phone || '',
        address: s?.address || '',
        storeStatus: getVendorStoreStatus(base.id),
        suspended: isVendorSuspended(base.id),
        verified: isVendorBadgeVerified(base.id, true),
        featured: isStoreFeatured(base.id),
        commission: getCommissionOverride(base.id),
        stats: {
          orders30: base.orders30,
          gmv30: base.gmv30,
          openIssues: base.openIssues,
        },
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revs, locale])

  const visible = rows.filter(
    (r) =>
      (fType === 'all' || r.type === fType) &&
      (fStatus === 'all' || (fStatus === 'suspended') === r.suspended) &&
      (fVerify === 'all' || (fVerify === 'verified') === r.verified),
  )
  const v = rows.find((r) => r.id === selected) || null

  const typeLabel = (k) => tOr(`admin.vendors.type.${k}`, k[0].toUpperCase() + k.slice(1))
  const ok = () => showToast(tOr('admin.common.saved', 'Saved'))

  function open(r) {
    setSelected(r.id)
    setParams({ id: r.id })
    setCommission(r.commission == null ? '' : String(r.commission))
  }

  useEffect(() => {
    const id = params.get('id')
    if (!id || !rows.some((r) => r.id === id)) return
    setSelected(id)
    const row = rows.find((r) => r.id === id)
    if (row) setCommission(row.commission == null ? '' : String(row.commission))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, revs])

  function saveCommission() {
    const raw = commission.trim()
    const n = Number(raw)
    if (raw && (!Number.isFinite(n) || n < 0 || n > 100)) {
      showToast(tOr('admin.vendors.commissionInvalid', 'Enter a value between 0 and 100'))
      return
    }
    setCommissionOverride(v.id, raw ? n : 'default')
    ok()
  }

  function doSuspend() {
    suspendVendor(v.id, reason.trim())
    setSuspendOpen(false)
    setReason('')
    ok()
  }

  const select = (value, set, opts, label, allLabel) => (
    <label className="admin-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="all">{allLabel}</option>
        {opts.map(([k, text]) => (
          <option key={k} value={k}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          {select(
            fType,
            setFType,
            TYPES.map((k) => [k, typeLabel(k)]),
            tOr('admin.vendors.filterType', 'Type'),
            tOr('admin.filters.allTypes', 'All types'),
          )}
          {select(
            fStatus,
            setFStatus,
            [
              ['active', tOr('admin.status.active', 'Active')],
              ['suspended', tOr('admin.status.suspended', 'Suspended')],
            ],
            tOr('admin.common.status', 'Status'),
            tOr('admin.filters.allStatuses', 'All statuses'),
          )}
          {select(
            fVerify,
            setFVerify,
            [
              ['verified', tOr('admin.status.verified', 'Verified')],
              ['unverified', tOr('admin.status.unverified', 'Unverified')],
            ],
            tOr('admin.vendors.filterVerify', 'Verification'),
            tOr('admin.filters.allVerification', 'All verification'),
          )}
        </div>
      </div>

      {visible.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tOr('admin.vendors.vendor', 'Vendor')}</th>
                <th>{tOr('admin.vendors.filterType', 'Type')}</th>
                <th>{tOr('admin.common.status', 'Status')}</th>
                <th>{tOr('admin.vendors.orders30', 'Orders (30d)')}</th>
                <th>{tOr('admin.vendors.gmv30', 'GMV (30d)')}</th>
                <th>{tOr('admin.vendors.issues', 'Issues')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => open(r)}>
                  <td className="admin-wrap">
                    <div className="admin-logo-cell">
                      <img src={r.logo} alt="" />
                      <button type="button" className="text-link" onClick={() => open(r)}>
                        {r.name}
                      </button>
                      {r.verified ? (
                        <span className="verified" aria-hidden="true">
                          <VerifiedIcon />
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="admin-nowrap">{typeLabel(r.type)}</td>
                  <td>
                    <span className={`admin-chip ${r.suspended ? 'danger' : STATE_TONE[r.storeStatus] || ''}`}>
                      {r.suspended
                        ? tOr('admin.status.suspended', 'Suspended')
                        : tOr(`admin.status.${r.storeStatus}`, r.storeStatus)}
                    </span>
                  </td>
                  <td className="admin-nowrap">{r.stats.orders30}</td>
                  <td className="admin-nowrap">{formatMoney(r.stats.gmv30, locale)}</td>
                  <td className="admin-nowrap">{r.stats.openIssues}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{tOr('admin.vendors.empty', 'No vendors match')}</div>
      )}

      {v ? (
        <div className="admin-drawer-root">
          <button
            type="button"
            className="admin-drawer-backdrop"
            aria-label={tOr('admin.common.close', 'Close')}
            onClick={() => {
              setSelected(null)
              setParams({})
            }}
          />
          <aside className="admin-drawer" aria-label={v.name}>
            <header>
              <div className="admin-logo-cell">
                <img src={v.logo} alt="" />
                <div>
                  <h2>
                    {v.name}{' '}
                    {v.verified ? (
                      <span className="verified" aria-hidden="true">
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </h2>
                  <span className="admin-chip">{typeLabel(v.type)}</span>{' '}
                  {v.featured ? <span className="admin-chip ok">{tOr('admin.vendors.featured', 'Featured')}</span> : null}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSelected(null)
                  setParams({})
                }}
              >
                {tOr('admin.common.close', 'Close')}
              </button>
            </header>

            <ul className="admin-top-list">
              {[
                ['area', 'Area', v.area],
                ['phone', 'Phone', v.phone],
                ['address', 'Address', v.address],
                ['orders30', 'Orders (30d)', v.stats.orders30],
                ['gmv30', 'GMV (30d)', formatMoney(v.stats.gmv30, locale)],
                ['issues', 'Issues', v.stats.openIssues],
                ['commission', 'Commission', v.commission == null ? '—' : `${v.commission}%`],
              ].map(([k, label, val]) => (
                <li key={k}>
                  <span>{tOr(`admin.vendors.${k}`, label)}</span>
                  <strong>{val}</strong>
                </li>
              ))}
            </ul>

            <div className="admin-filters" style={{ marginBlockStart: 14 }}>
              <input
                type="number"
                min="0"
                max="100"
                value={commission}
                placeholder={tOr('admin.vendors.commissionPh', 'Commission % (blank = default)')}
                onChange={(e) => setCommission(e.target.value)}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={saveCommission}>
                {tOr('admin.common.save', 'Save')}
              </button>
            </div>

            <div className="admin-drawer-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setVendorVerifiedBadge(v.id, !v.verified)
                  ok()
                }}
              >
                {v.verified ? tOr('admin.vendors.unverify', 'Unverify') : tOr('admin.vendors.verify', 'Verify')}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  featureStore(v.id, !v.featured, { kennel: v.type === 'kennel' })
                  ok()
                }}
              >
                {v.featured ? tOr('admin.vendors.unfeature', 'Unfeature') : tOr('admin.vendors.feature', 'Feature')}
              </button>
              {v.suspended ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    reinstateVendor(v.id)
                    ok()
                  }}
                >
                  {tOr('admin.vendors.reinstate', 'Reinstate')}
                </button>
              ) : (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setSuspendOpen(true)}>
                  {tOr('admin.vendors.suspend', 'Suspend')}
                </button>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      <AdminConfirm
        open={suspendOpen && !!v}
        title={tOr('admin.vendors.suspendTitle', 'Suspend vendor')}
        confirmLabel={tOr('admin.vendors.suspend', 'Suspend')}
        danger
        onConfirm={doSuspend}
        onClose={() => {
          setSuspendOpen(false)
          setReason('')
        }}
      >
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={tOr('admin.vendors.reasonPh', 'Reason shown to vendor (optional)')}
        />
      </AdminConfirm>
    </div>
  )
}

export default AdminVendors
