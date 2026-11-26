import { useMemo, useState, useSyncExternalStore } from 'react'
import { VerifiedIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  featureProvider,
  getAdminModerationRevision,
  isProviderFeatured,
  isProviderSuspended,
  isVetSosExcluded,
  reinstateProvider,
  setVetSosNetwork,
  subscribeAdminModeration,
  suspendProvider,
} from '../data/adminModeration.js'
import { ADMIN_PROVIDER_IDS } from '../data/adminDashboard.js'
import { getProvider } from '../data/providerProfiles.js'
import { getStrayPartnersRevision, isStrayPartner, setStrayPartner, subscribeStrayPartners } from '../data/strayPartners.js'
import AdminConfirm from './AdminConfirm.jsx'
import './AdminPanel.css'

const PROVIDER_IDS = ADMIN_PROVIDER_IDS
const TYPES = ['vet', 'groomer', 'boarding', 'shelter', 'trainer']
const SHELTER_PARTNER = {
  'shelter-hope': 'sp-degla-shelter',
  'shelter-street': 'sp-maadi-rescue',
  'shelter-safe': 'sp-giza-hope',
  'shelter-feathers': 'sp-heliopolis-safe',
}

function providerType(id) {
  if (id.startsWith('vet')) return 'vet'
  if (id.startsWith('groom')) return 'groomer'
  if (id.startsWith('board')) return 'boarding'
  if (id.startsWith('shelter')) return 'shelter'
  return 'trainer'
}

function strayKey(id) {
  return SHELTER_PARTNER[id] || id
}

function AdminProviders() {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const modRev = useSyncExternalStore(subscribeAdminModeration, getAdminModerationRevision, getAdminModerationRevision)
  const strayRev = useSyncExternalStore(subscribeStrayPartners, getStrayPartnersRevision, getStrayPartnersRevision)
  const [fType, setFType] = useState('all')
  const [fStatus, setFStatus] = useState('all')
  const [selected, setSelected] = useState(null)
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [reason, setReason] = useState('')

  const rows = useMemo(
    () =>
      PROVIDER_IDS.map((id) => {
        const p = getProvider(id)
        if (!p) return null
        const type = providerType(id)
        return {
          id,
          type,
          name: p.name,
          photo: p.photo,
          place: p.place,
          phone: p.phone,
          rating: p.rating,
          reviews: p.reviews,
          verified: p.verified !== false,
          suspended: isProviderSuspended(id),
          featured: isProviderFeatured(id),
          sos: type === 'vet' ? !isVetSosExcluded(id) : null,
          stray: type === 'shelter' ? isStrayPartner(strayKey(id)) : null,
        }
      }).filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modRev, strayRev],
  )

  const visible = rows.filter(
    (r) => (fType === 'all' || r.type === fType) && (fStatus === 'all' || (fStatus === 'suspended') === r.suspended),
  )
  const p = rows.find((r) => r.id === selected) || null
  const typeLabel = (k) => tOr(`admin.providers.type.${k}`, k[0].toUpperCase() + k.slice(1))
  const ok = () => showToast(tOr('admin.common.saved', 'Saved'))
  function doSuspend() {
    suspendProvider(p.id, reason.trim())
    setSuspendOpen(false)
    setReason('')
    ok()
  }

  const btn = (label, onClick, cls = 'btn-secondary') => (
    <button type="button" className={`btn ${cls} btn-sm`} onClick={onClick}>
      {label}
    </button>
  )

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <label className="admin-field">
            <span>{tOr('admin.providers.filterType', 'Type')}</span>
            <select value={fType} onChange={(e) => setFType(e.target.value)}>
              <option value="all">{tOr('admin.filters.allTypes', 'All types')}</option>
              {TYPES.map((k) => (
                <option key={k} value={k}>
                  {typeLabel(k)}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>{tOr('admin.common.status', 'Status')}</span>
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="all">{tOr('admin.filters.allStatuses', 'All statuses')}</option>
              <option value="active">{tOr('admin.status.active', 'Active')}</option>
              <option value="suspended">{tOr('admin.status.suspended', 'Suspended')}</option>
            </select>
          </label>
        </div>
      </div>

      {visible.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tOr('admin.providers.provider', 'Provider')}</th>
                <th>{tOr('admin.providers.filterType', 'Type')}</th>
                <th>{tOr('admin.providers.area', 'Area')}</th>
                <th>{tOr('admin.providers.rating', 'Rating')}</th>
                <th>{tOr('admin.common.status', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => setSelected(r.id)}>
                  <td className="admin-wrap">
                    <div className="admin-logo-cell">
                      <img src={r.photo} alt="" />
                      <button type="button" className="text-link" onClick={() => setSelected(r.id)}>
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
                  <td className="admin-wrap">{r.place}</td>
                  <td className="admin-nowrap">{r.rating}</td>
                  <td>
                    <span className={`admin-chip ${r.suspended ? 'danger' : 'ok'}`}>
                      {r.suspended ? tOr('admin.status.suspended', 'Suspended') : tOr('admin.status.active', 'Active')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{tOr('admin.providers.empty', 'No providers match')}</div>
      )}

      {p ? (
        <div className="admin-drawer-root">
          <button
            type="button"
            className="admin-drawer-backdrop"
            aria-label={tOr('admin.common.close', 'Close')}
            onClick={() => setSelected(null)}
          />
          <aside className="admin-drawer" aria-label={p.name}>
            <header>
              <div className="admin-logo-cell">
                <img src={p.photo} alt="" />
                <div>
                  <h2>
                    {p.name}{' '}
                    {p.verified ? (
                      <span className="verified" aria-hidden="true">
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </h2>
                  <span className="admin-chip">{typeLabel(p.type)}</span>{' '}
                  {p.featured ? <span className="admin-chip ok">{tOr('admin.providers.featured', 'Featured')}</span> : null}
                </div>
              </div>
              {btn(tOr('admin.common.close', 'Close'), () => setSelected(null), 'btn-ghost')}
            </header>

            <ul className="admin-top-list">
              {[
                ['area', 'Area', p.place],
                ['phone', 'Phone', p.phone],
                ['rating', 'Rating', `${p.rating} (${p.reviews})`],
                p.sos != null && [
                  'sos',
                  'SOS network',
                  p.sos ? tOr('admin.common.on', 'On') : tOr('admin.common.off', 'Off'),
                ],
                p.stray != null && [
                  'stray',
                  'Stray partner',
                  p.stray ? tOr('admin.common.on', 'On') : tOr('admin.common.off', 'Off'),
                ],
              ]
                .filter(Boolean)
                .map(([k, label, val]) => (
                  <li key={k}>
                    <span>{tOr(`admin.providers.${k}`, label)}</span>
                    <strong>{val}</strong>
                  </li>
                ))}
            </ul>

            <div className="admin-drawer-actions">
              {p.suspended
                ? btn(
                    tOr('admin.providers.reinstate', 'Reinstate'),
                    () => {
                      reinstateProvider(p.id)
                      ok()
                    },
                    'btn-primary',
                  )
                : btn(tOr('admin.providers.suspend', 'Suspend'), () => setSuspendOpen(true), 'btn-danger')}
              {btn(
                p.featured ? tOr('admin.providers.unfeature', 'Unfeature') : tOr('admin.providers.feature', 'Feature'),
                () => {
                  featureProvider(p.id, !p.featured)
                  ok()
                },
              )}
              {p.sos != null
                ? btn(
                    p.sos ? tOr('admin.providers.sosOff', 'Remove from SOS') : tOr('admin.providers.sosOn', 'Add to SOS'),
                    () => {
                      setVetSosNetwork(p.id, !p.sos)
                      ok()
                    },
                  )
                : null}
              {p.stray != null
                ? btn(
                    p.stray
                      ? tOr('admin.providers.strayOff', 'Remove stray partner')
                      : tOr('admin.providers.strayOn', 'Make stray partner'),
                    () => {
                      setStrayPartner(strayKey(p.id), !p.stray)
                      ok()
                    },
                  )
                : null}
            </div>
          </aside>
        </div>
      ) : null}

      <AdminConfirm
        open={suspendOpen && !!p}
        title={tOr('admin.providers.suspendTitle', 'Suspend provider')}
        confirmLabel={tOr('admin.providers.suspend', 'Suspend')}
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
          placeholder={tOr('admin.providers.reasonPh', 'Reason shown to provider (optional)')}
        />
      </AdminConfirm>
    </div>
  )
}

export default AdminProviders
