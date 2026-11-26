import { useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  addHealthRecord,
  getVendorHealthRecords,
  getVendorKennelRevision,
  getVendorListings,
  subscribeVendorKennel,
} from '../data/vendorKennel.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorKennel.css'

function VendorHealth() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  useSyncExternalStore(subscribeVendorKennel, getVendorKennelRevision, getVendorKennelRevision)
  const records = store ? getVendorHealthRecords(store.id) : []
  const listings = store ? getVendorListings(store.id) : []
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    listingId: listings[0]?.id || '',
    type: 'vaccine',
    title: '',
    petName: '',
  })

  if (!store) return null

  function onSubmit(e) {
    e.preventDefault()
    addHealthRecord(store.id, {
      ...form,
      petName: form.petName || listings.find((l) => l.id === form.listingId)?.title || 'Pet',
      fileName: 'upload.pdf',
    })
    setOpen(false)
    setForm({ listingId: listings[0]?.id || '', type: 'vaccine', title: '', petName: '' })
    showToast(t('vendor.kennel.toastHealth'))
  }

  return (
    <div className="vk-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.health') }]} />
      <header className="vk-head">
        <p className="muted">{t('vendor.kennel.healthSub')}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
          {t('vendor.kennel.uploadRecord')}
        </button>
      </header>

      <ul className="vk-health-list">
        {records.map((r) => (
          <li key={r.id} className="card">
            <div>
              <strong>{r.title}</strong>
              <p className="muted">
                {r.petName} · {t(`vendor.kennel.healthType.${r.type === 'vet-check' ? 'vetCheck' : 'vaccine'}`)}
              </p>
              <p className="muted">
                {r.date} · {r.fileName}
              </p>
            </div>
            <span className="vk-vet">{t('vendor.kennel.vetChecked')}</span>
          </li>
        ))}
      </ul>

      {open ? (
        <div className="vm-modal" role="dialog" aria-modal="true">
          <form className="vm-modal-card card" onSubmit={onSubmit}>
            <h3>{t('vendor.kennel.uploadRecord')}</h3>
            <label>
              <span>{t('vendor.kennel.col.pet')}</span>
              <select
                value={form.listingId}
                onChange={(e) => setForm((f) => ({ ...f, listingId: e.target.value }))}
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('vendor.kennel.recordType')}</span>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                <option value="vaccine">{t('vendor.kennel.healthType.vaccine')}</option>
                <option value="vet-check">{t('vendor.kennel.healthType.vetCheck')}</option>
              </select>
            </label>
            <label>
              <span>{t('vendor.kennel.recordTitle')}</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </label>
            <div className="vm-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary">
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}

export default VendorHealth
