import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { getVendorRevision, subscribeVendor } from '../data/vendor.js'
import {
  addPharmacyBatch,
  adjustPharmacyBatch,
  fetchPharmacyBatches,
  getFefoHint,
  getPharmacyBatches,
  getPharmacyMedication,
  markBatchExpired,
  pharmacyMedications,
  vendorBatchesQueryKey,
} from '../data/vendorPharmacy.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorPharmacy.css'

const FILTERS = ['30', '60', '90', 'expired', 'low', 'out']

function VendorPharmacyInventory() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [filter, setFilter] = useState('30')
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({
    productId: pharmacyMedications[0]?.id || '',
    batchNo: '',
    expiry: '',
    quantity: '20',
    location: 'Shelf A1',
  })

  const batchFilters = useMemo(() => {
    if (filter === 'expired') return { expired: true }
    if (filter === 'low') return { lowStock: true }
    if (filter === 'out') return { outOfStock: true }
    return { expiringSoon: true, withinDays: Number(filter), expiringIn: Number(filter) }
  }, [filter])

  useQuery({
    queryKey: vendorBatchesQueryKey(store?.id, batchFilters),
    queryFn: () => fetchPharmacyBatches(store.id, batchFilters),
    enabled: live && Boolean(store?.id),
  })

  const batches = useMemo(() => {
    if (!store) return []
    if (filter === 'expired') return getPharmacyBatches(store.id, { expired: true })
    if (filter === 'low') return getPharmacyBatches(store.id, { lowStock: true })
    if (filter === 'out') return getPharmacyBatches(store.id, { outOfStock: true })
    return getPharmacyBatches(store.id, { expiringIn: Number(filter) })
  }, [store?.id, filter, live])

  const fefoSample = getFefoHint(pharmacyMedications[0]?.id)

  if (!store) return null

  async function onAdd(e) {
    e.preventDefault()
    if (!form.productId || !form.expiry) return
    await addPharmacyBatch(store.id, {
      ...form,
      quantity: Number(form.quantity) || 0,
    })
    setAddOpen(false)
    showToast(t('vendor.pharmacy.toastBatchAdded'))
  }

  return (
    <div className="vph-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.inventory') }]} />
      <div className="vph-toolbar">
        <p className="muted">{t('vendor.pharmacy.inventorySub')}</p>
        <button type="button" className="btn btn-primary" onClick={() => setAddOpen((o) => !o)}>
          {t('vendor.pharmacy.addBatch')}
        </button>
      </div>

      {fefoSample ? <div className="vph-fefo">{fefoSample}</div> : null}

      <div className="vph-filters" role="tablist">
        {FILTERS.map((id) => (
          <button
            key={id}
            type="button"
            className={filter === id ? 'on' : undefined}
            onClick={() => setFilter(id)}
          >
            {t(`vendor.pharmacy.invFilter.${id}`)}
          </button>
        ))}
      </div>

      {addOpen ? (
        <form className="card" style={{ padding: 16, display: 'grid', gap: 10 }} onSubmit={onAdd}>
          <label>
            {t('vendor.pharmacy.product')}
            <select
              value={form.productId}
              onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}
            >
              {pharmacyMedications.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('vendor.pharmacy.col.batch')}
            <input
              value={form.batchNo}
              onChange={(e) => setForm((f) => ({ ...f, batchNo: e.target.value }))}
            />
          </label>
          <label>
            {t('vendor.pharmacy.col.expiry')}
            <input
              type="date"
              value={form.expiry}
              onChange={(e) => setForm((f) => ({ ...f, expiry: e.target.value }))}
            />
          </label>
          <label>
            {t('vendor.pharmacy.col.qty')}
            <input
              type="number"
              min="1"
              value={form.quantity}
              onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
            />
          </label>
          <label>
            {t('vendor.pharmacy.col.location')}
            <input
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
            />
          </label>
          <button type="submit" className="btn btn-primary">
            {t('common.save')}
          </button>
        </form>
      ) : null}

      <section className="card" style={{ padding: 12, overflow: 'auto' }}>
        <table className="vph-table">
          <thead>
            <tr>
              <th>{t('vendor.pharmacy.product')}</th>
              <th>{t('vendor.pharmacy.col.batch')}</th>
              <th>{t('vendor.pharmacy.col.expiry')}</th>
              <th>{t('vendor.pharmacy.col.qty')}</th>
              <th>{t('vendor.pharmacy.col.location')}</th>
              <th>{t('vendor.pharmacy.col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {batches.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  {t('vendor.pharmacy.emptyBatches')}
                </td>
              </tr>
            ) : (
              batches.map((b) => {
                const med = getPharmacyMedication(b.productId)
                const hint = getFefoHint(b.productId)
                return (
                  <tr key={b.id}>
                    <td>
                      <strong>{med?.name || b.productId}</strong>
                      {hint && hint.includes(b.batchNo) ? (
                        <div className="muted">{t('vendor.pharmacy.useFirst')}</div>
                      ) : null}
                    </td>
                    <td>{b.batchNo}</td>
                    <td>{b.expiry}</td>
                    <td>{b.quantity}</td>
                    <td>{b.location}</td>
                    <td>
                      <div className="vph-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            adjustPharmacyBatch(b.id, 10, t('vendor.pharmacy.receivedStock'))
                            showToast(t('vendor.pharmacy.toastAdjusted'))
                          }}
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            adjustPharmacyBatch(b.id, -1, 'Damaged')
                            showToast(t('vendor.pharmacy.toastAdjusted'))
                          }}
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => {
                            markBatchExpired(b.id)
                            showToast(t('vendor.pharmacy.toastExpired'))
                          }}
                        >
                          {t('vendor.pharmacy.markExpired')}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        <p className="muted" style={{ padding: 8 }}>
          {t('vendor.pharmacy.autoHideNote')}
        </p>
      </section>
    </div>
  )
}

export default VendorPharmacyInventory
