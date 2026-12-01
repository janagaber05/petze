import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  fetchVendorLitters,
  fetchVendorParents,
  getVendorKennelRevision,
  getVendorLitters,
  getVendorParents,
  saveVendorLitter,
  subscribeVendorKennel,
  vendorKennelLittersQueryKey,
  vendorKennelParentsQueryKey,
} from '../data/vendorKennel.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorKennel.css'

function emptyLitter() {
  return {
    name: '',
    damId: '',
    sireId: '',
    breed: '',
    birthDate: '2026-11-14',
    available: 1,
    total: 4,
  }
}

function VendorLitters() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(
    subscribeVendorKennel,
    getVendorKennelRevision,
    getVendorKennelRevision,
  )
  useQuery({
    queryKey: vendorKennelLittersQueryKey(store?.id),
    queryFn: () => fetchVendorLitters(store.id),
    enabled: live && Boolean(store?.id),
  })
  useQuery({
    queryKey: vendorKennelParentsQueryKey(store?.id),
    queryFn: () => fetchVendorParents(store.id),
    enabled: live && Boolean(store?.id),
  })
  const litters = store ? getVendorLitters(store.id) : []
  const parents = useMemo(
    () => (store ? getVendorParents(store.id) : []),
    [store?.id, revision, live],
  )
  const dams = parents.filter((p) => p.role === 'dam')
  const sires = parents.filter((p) => p.role === 'sire')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(emptyLitter)

  if (!store) return null

  function patch(partial) {
    setForm((f) => ({ ...f, ...partial }))
  }

  async function onAdd(e) {
    e.preventDefault()
    if (!form.damId || !form.sireId) {
      showToast(t('vendor.kennel.validation.parents'))
      return
    }
    await saveVendorLitter(store.id, form)
    showToast(t('vendor.kennel.toastLitterSaved'))
    setForm(emptyLitter())
    setAdding(false)
  }

  return (
    <div className="vk-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.litters') }]} />
      <header className="vk-head">
        <p className="muted">{t('vendor.kennel.littersSub')}</p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setAdding((v) => !v)}
        >
          {t('vendor.kennel.addLitter')}
        </button>
      </header>

      {adding ? (
        <form className="card vk-edit-section" onSubmit={onAdd}>
          <h3>{t('vendor.kennel.addLitter')}</h3>
          {!dams.length || !sires.length ? (
            <p className="muted">
              {t('vendor.kennel.needParents')}{' '}
              <Link to="/vendor/parents" className="text-link">
                {t('vendor.nav.parents')}
              </Link>
            </p>
          ) : null}
          <div className="vk-fields-2">
            <label>
              <span>{t('vendor.kennel.form.litterName')}</span>
              <input
                value={form.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder={t('vendor.kennel.form.litterNamePlaceholder')}
              />
            </label>
            <label>
              <span>{t('vendor.kennel.col.breed')}</span>
              <input value={form.breed} onChange={(e) => patch({ breed: e.target.value })} />
            </label>
            <label>
              <span>{t('vendor.kennel.form.mother')}</span>
              <select
                value={form.damId}
                onChange={(e) => patch({ damId: e.target.value })}
                required
              >
                <option value="">{t('vendor.kennel.form.selectMother')}</option>
                {dams.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.breed}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('vendor.kennel.form.father')}</span>
              <select
                value={form.sireId}
                onChange={(e) => patch({ sireId: e.target.value })}
                required
              >
                <option value="">{t('vendor.kennel.form.selectFather')}</option>
                {sires.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.breed}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('vendor.kennel.born')}</span>
              <input
                type="date"
                value={form.birthDate}
                onChange={(e) => patch({ birthDate: e.target.value })}
              />
            </label>
            <label>
              <span>{t('vendor.kennel.form.litterSize')}</span>
              <input
                inputMode="numeric"
                value={form.total}
                onChange={(e) => patch({ total: e.target.value.replace(/[^\d]/g, '') })}
              />
            </label>
          </div>
          <div className="vk-form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('common.save')}
            </button>
          </div>
        </form>
      ) : null}

      <ul className="vk-litter-list">
        {litters.map((lit) => (
          <li key={lit.id} className="card">
            <div>
              <h3>{lit.name}</h3>
              <p className="muted">
                {t('vendor.kennel.role.dam')} {lit.dam} × {t('vendor.kennel.role.sire')} {lit.sire} ·{' '}
                {lit.breed}
              </p>
              <p className="muted">
                {t('vendor.kennel.born')}: {lit.birthDate}
              </p>
            </div>
            <div className="vk-litter-meta">
              <strong>
                {lit.available}/{lit.total}
              </strong>
              <span className="muted">{t('vendor.kennel.available')}</span>
              <Link to="/vendor/listings/new" className="btn btn-sm btn-secondary">
                {t('vendor.kennel.addPets')}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default VendorLitters
