import { useState } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getDeliveryZones,
  getPlatformSettings,
  savePlatformSettings,
  setZoneActive,
} from '../data/adminSettings.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminToggle from './AdminToggle.jsx'
import './AdminPanel.css'

export function AdminPlatformForm() {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.settings.${k}`, f)
  const [f, setF] = useState(() => getPlatformSettings())
  const [confirm, setConfirm] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const field = (k, label, props = {}) => (
    <label className="admin-field">
      <span>{label}</span>
      <input type="text" value={f[k] || ''} onChange={set(k)} {...props} />
    </label>
  )

  function persist() {
    savePlatformSettings(f)
    setConfirm(false)
    showToast(tOr('admin.common.saved', 'Saved'))
  }

  function submit(e) {
    e.preventDefault()
    if (f.maintenance && !getPlatformSettings().maintenance) setConfirm(true)
    else persist()
  }

  return (
    <form className="admin-card" onSubmit={submit}>
      <div className="admin-form-grid">
        {field('supportPhone', L('supportPhone', 'Support phone'))}
        {field('supportEmail', L('supportEmail', 'Support email'), { type: 'email' })}
        {field('supportWhatsapp', L('supportWhatsapp', 'WhatsApp number'))}
        {field('minAppVersion', L('minVersion', 'Minimum app version'))}
        <div className="admin-field full">
          <span>{L('maintenance', 'Maintenance mode')}</span>
          <AdminToggle
            on={f.maintenance}
            label={L('maintenance', 'Maintenance mode')}
            onChange={(on) => setF((s) => ({ ...s, maintenance: on }))}
          />
        </div>
        {field('maintenanceEn', L('maintTitleEn', 'Maintenance title (EN)'))}
        {field('maintenanceAr', L('maintTitleAr', 'Maintenance title (AR)'), { dir: 'rtl' })}
        <label className="admin-field">
          <span>{L('maintBodyEn', 'Maintenance message (EN)')}</span>
          <textarea rows={3} value={f.maintenanceBodyEn || ''} onChange={set('maintenanceBodyEn')} />
        </label>
        <label className="admin-field">
          <span>{L('maintBodyAr', 'Maintenance message (AR)')}</span>
          <textarea rows={3} dir="rtl" value={f.maintenanceBodyAr || ''} onChange={set('maintenanceBodyAr')} />
        </label>
      </div>
      <div className="admin-drawer-actions">
        <button type="submit" className="btn btn-primary btn-sm">
          {tOr('admin.common.save', 'Save')}
        </button>
      </div>
      <AdminConfirm
        open={confirm}
        danger
        title={L('maintConfirmTitle', 'Enable maintenance mode?')}
        confirmLabel={L('maintConfirm', 'Enable')}
        onConfirm={persist}
        onClose={() => setConfirm(false)}
      >
        <p>{L('maintConfirmBody', 'Customers will see a full-screen maintenance message. Admin, vendor and provider panels stay available.')}</p>
      </AdminConfirm>
    </form>
  )
}

export function AdminZones({ rev }) {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.settings.${k}`, f)
  // rev only forces a re-read when settings change
  void rev
  const zones = getDeliveryZones()

  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            {['zone', 'city', 'coords', 'active'].map((c) => (
              <th key={c}>{L(`col.${c}`, c)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {zones.map((z) => (
            <tr key={z.id}>
              <td>
                <strong>{locale === 'ar' ? z.nameAr : z.nameEn}</strong>
              </td>
              <td>{z.city}</td>
              <td>
                {Number(z.lat).toFixed(3)}, {Number(z.lng).toFixed(3)}
              </td>
              <td>
                <AdminToggle
                  on={z.active}
                  label={L('col.active', 'Active')}
                  onChange={(on) => {
                    setZoneActive(z.id, on)
                    showToast(tOr('admin.common.saved', 'Saved'))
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
