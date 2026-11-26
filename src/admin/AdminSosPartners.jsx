import { VerifiedIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { setPartnerCapacity, setPartnerEnabled, setPartnerOpenNow } from '../data/adminSos.js'
import AdminToggle from './AdminToggle.jsx'

export default function AdminSosPartners({ partners }) {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.sos.${k}`, f)
  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))

  if (!partners.length) return <div className="admin-empty">{L('emptyPartners', 'No partners')}</div>

  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            {['name', 'area', 'capacity', 'open', 'enabled'].map((c) => (
              <th key={c}>{L(`col.${c}`, c)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {partners.map((p) => (
            <tr key={p.id}>
              <td>
                <div className="admin-logo-cell">
                  <img src={p.photo} alt="" />
                  <strong>{p.name}</strong>
                  {p.verified ? (
                    <span className="verified" aria-label={tOr('common.verified', 'Verified')}>
                      <VerifiedIcon />
                    </span>
                  ) : null}
                </div>
              </td>
              <td>{p.area}</td>
              <td>
                <input
                  className="admin-inline-input"
                  type="number"
                  min="0"
                  aria-label={L('col.capacity', 'Capacity')}
                  defaultValue={p.capacity}
                  key={`${p.id}-${p.capacity}`}
                  onBlur={(e) => {
                    if (Number(e.target.value) !== p.capacity) {
                      setPartnerCapacity(p.id, e.target.value)
                      saved()
                    }
                  }}
                />
              </td>
              <td>
                <AdminToggle
                  on={p.openNow}
                  label={L('col.open', 'Open now')}
                  onChange={(on) => {
                    setPartnerOpenNow(p.id, on)
                    saved()
                  }}
                />
              </td>
              <td>
                <AdminToggle
                  on={p.enabled}
                  label={L('col.enabled', 'Enabled')}
                  onChange={(on) => {
                    setPartnerEnabled(p.id, on)
                    saved()
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
