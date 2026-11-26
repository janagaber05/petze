import { useState } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getPolicies, savePolicies } from '../data/adminSettings.js'
import './AdminPanel.css'

const KEYS = ['terms', 'privacy', 'safety']

export default function AdminSettingsPolicies() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.settings.${k}`, f)
  const [f, setF] = useState(() => getPolicies())
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  function submit(e) {
    e.preventDefault()
    const patch = {}
    KEYS.forEach((k) => {
      patch[`${k}En`] = f[`${k}En`]
      patch[`${k}Ar`] = f[`${k}Ar`]
    })
    setF(savePolicies(patch))
    showToast(tOr('admin.common.saved', 'Saved'))
  }

  return (
    <form className="admin-card" onSubmit={submit}>
      <div className="admin-form-grid">
        {KEYS.map((k) => (
          <div key={k} className="admin-form-grid full">
            <label className="admin-field">
              <span>{L(`policy.${k}`, k)} (EN)</span>
              <textarea rows={5} value={f[`${k}En`] || ''} onChange={set(`${k}En`)} />
            </label>
            <label className="admin-field">
              <span>{L(`policy.${k}`, k)} (AR)</span>
              <textarea rows={5} dir="rtl" value={f[`${k}Ar`] || ''} onChange={set(`${k}Ar`)} />
            </label>
          </div>
        ))}
      </div>
      <p className="admin-muted">
        {L('updated', 'Last updated')}:{' '}
        {new Date(f.updatedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}
      </p>
      <div className="admin-drawer-actions">
        <button type="submit" className="btn btn-primary btn-sm">
          {tOr('admin.common.save', 'Save')}
        </button>
      </div>
    </form>
  )
}
