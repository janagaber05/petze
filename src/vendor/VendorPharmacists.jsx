import { useQuery } from '@tanstack/react-query'
import { useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { getVendorRevision, subscribeVendor } from '../data/vendor.js'
import {
  addVendorPharmacist,
  fetchVendorPharmacists,
  getExpiringPharmacistLicenses,
  getVendorPharmacists,
  setPharmacistOnShift,
  vendorPharmacistsQueryKey,
} from '../data/vendorPharmacy.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorPharmacy.css'

function VendorPharmacists() {
  const { store } = useOutletContext()
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    name: '',
    licenseNumber: '',
    licenseExpiry: '',
    shift: 'Morning',
    onShift: false,
    licenseFile: '',
  })

  useQuery({
    queryKey: vendorPharmacistsQueryKey(store?.id),
    queryFn: () => fetchVendorPharmacists(store.id),
    enabled: live && Boolean(store?.id),
  })

  if (!store) return null
  const list = getVendorPharmacists(store.id)
  const expiring = getExpiringPharmacistLicenses(store.id, 60)

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.licenseNumber.trim() || !form.licenseExpiry) {
      showToast(t('vendor.pharmacy.pharmacistValidation'))
      return
    }
    if (!form.licenseFile && !live) {
      showToast(t('vendor.pharmacy.licenseRequired'))
      return
    }
    await addVendorPharmacist(store.id, form)
    setForm({
      name: '',
      licenseNumber: '',
      licenseExpiry: '',
      shift: 'Morning',
      onShift: false,
      licenseFile: '',
    })
    setOpen(false)
    showToast(t('vendor.pharmacy.toastPharmacistAdded'))
  }

  return (
    <div className="vph-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.pharmacists') }]} />
      <div className="vph-toolbar">
        <p className="muted">{t('vendor.pharmacy.pharmacistsSub')}</p>
        <button type="button" className="btn btn-primary" onClick={() => setOpen((o) => !o)}>
          {t('vendor.pharmacy.addPharmacist')}
        </button>
      </div>

      {expiring.length > 0 ? (
        <div className="vph-banner" role="status">
          <div>
            <strong>{t('vendor.pharmacy.licenseAlert')}</strong>
            <p className="muted">
              {expiring.map((p) => `${p.name} (${p.licenseExpiry})`).join(' · ')}
            </p>
          </div>
        </div>
      ) : null}

      {open ? (
        <form className="card" style={{ padding: 16, display: 'grid', gap: 10 }} onSubmit={submit}>
          <label>
            {t('vendor.pharmacy.col.name')}
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </label>
          <label>
            {t('vendor.pharmacy.col.license')}
            <input
              value={form.licenseNumber}
              onChange={(e) => setForm((f) => ({ ...f, licenseNumber: e.target.value }))}
            />
          </label>
          <label>
            {t('vendor.pharmacy.col.licenseExpiry')}
            <input
              type="date"
              value={form.licenseExpiry}
              onChange={(e) => setForm((f) => ({ ...f, licenseExpiry: e.target.value }))}
            />
          </label>
          <label>
            {t('vendor.pharmacy.col.shift')}
            <select
              value={form.shift}
              onChange={(e) => setForm((f) => ({ ...f, shift: e.target.value }))}
            >
              {['Morning', 'Evening', 'Relief'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="vph-check">
            <input
              type="checkbox"
              checked={form.onShift}
              onChange={(e) => setForm((f) => ({ ...f, onShift: e.target.checked }))}
            />
            {t('vendor.pharmacy.onShift')}
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setForm((f) => ({ ...f, licenseFile: 'license-upload.pdf' }))}
          >
            {form.licenseFile
              ? t('vendor.pharmacy.licenseUploaded')
              : t('vendor.pharmacy.uploadLicense')}
          </button>
          <button type="submit" className="btn btn-primary">
            {t('common.save')}
          </button>
        </form>
      ) : null}

      <section className="card" style={{ padding: 12, overflow: 'auto' }}>
        <table className="vph-table">
          <thead>
            <tr>
              <th>{t('vendor.pharmacy.col.name')}</th>
              <th>{t('vendor.pharmacy.col.license')}</th>
              <th>{t('vendor.pharmacy.col.licenseExpiry')}</th>
              <th>{t('vendor.pharmacy.col.shift')}</th>
              <th>{t('vendor.pharmacy.col.approvals')}</th>
              <th>{t('vendor.pharmacy.col.onShift')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const soon =
                (new Date(p.licenseExpiry).getTime() - Date.now()) / 86400000 <= 60
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    {p.pendingVerification || p.licenseStatus === 'pending' ? (
                      <span className="vph-tag lock"> {t('vendor.pharmacy.pendingVerification')}</span>
                    ) : null}
                  </td>
                  <td>{p.licenseNumber}</td>
                  <td>
                    {p.licenseExpiry}
                    {soon ? <span className="vph-tag lock">!</span> : null}
                  </td>
                  <td>{p.shift}</td>
                  <td>{p.approvalsCount}</td>
                  <td>
                    <label>
                      <input
                        type="checkbox"
                        checked={p.onShift}
                        onChange={(e) => {
                          setPharmacistOnShift(p.id, e.target.checked)
                          showToast(t('vendor.pharmacy.toastShift'))
                        }}
                      />
                    </label>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="muted" style={{ padding: 8 }}>
          {t('vendor.pharmacy.pharmacistOnlyNote')}
        </p>
      </section>
    </div>
  )
}

export default VendorPharmacists
