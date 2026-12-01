import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import PhotoPicker from '../components/PhotoPicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  deleteVendorParent,
  emptyVendorParentDraft,
  fetchVendorParents,
  getVendorKennelRevision,
  getVendorParent,
  getVendorParents,
  saveVendorParent,
  subscribeVendorKennel,
  vendorKennelParentsQueryKey,
} from '../data/vendorKennel.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorKennel.css'

function VendorParents() {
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
    queryKey: vendorKennelParentsQueryKey(store?.id),
    queryFn: () => fetchVendorParents(store.id),
    enabled: live && Boolean(store?.id),
  })
  const parents = useMemo(
    () => (store ? getVendorParents(store.id) : []),
    [store?.id, revision, live],
  )

  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(null)

  if (!store) return null

  function openNew(role = 'dam') {
    setEditingId('new')
    setForm(emptyVendorParentDraft(store.id, role))
  }

  function openEdit(id) {
    const parent = getVendorParent(id)
    if (!parent) return
    setEditingId(id)
    setForm({
      ...parent,
      photos: [parent.photo],
      healthText: (parent.health || []).join(', '),
    })
  }

  function closeForm() {
    setEditingId(null)
    setForm(null)
  }

  function patch(partial) {
    setForm((f) => ({ ...f, ...partial }))
  }

  async function onSave(e) {
    e.preventDefault()
    if (!form?.name?.trim()) {
      showToast(t('vendor.kennel.validation.parentName'))
      return
    }
    await saveVendorParent(store.id, editingId === 'new' ? null : editingId, form)
    showToast(t('vendor.kennel.toastParentSaved'))
    closeForm()
  }

  async function onDelete(id) {
    await deleteVendorParent(store.id, id)
    showToast(t('vendor.kennel.toastParentDeleted'))
    if (editingId === id) closeForm()
  }

  const dams = parents.filter((p) => p.role === 'dam')
  const sires = parents.filter((p) => p.role === 'sire')

  return (
    <div className="vk-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.parents') }]} />
      <header className="vk-head">
        <p className="muted">{t('vendor.kennel.parentsSub')}</p>
        <div className="vk-head-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openNew('dam')}>
            {t('vendor.kennel.addMother')}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openNew('sire')}>
            {t('vendor.kennel.addFather')}
          </button>
        </div>
      </header>

      {form ? (
        <form className="card vk-edit-section" onSubmit={onSave}>
          <h3>
            {editingId === 'new'
              ? form.role === 'sire'
                ? t('vendor.kennel.addFather')
                : t('vendor.kennel.addMother')
              : t('vendor.kennel.editParent')}
          </h3>
          <PhotoPicker
            photos={form.photos || []}
            onChange={(photos) => patch({ photos, photo: photos[0] || '' })}
            max={1}
            label={t('vendor.kennel.form.addPhoto')}
            coverLabel={t('vendor.kennel.form.cover')}
            kind="pet_photo"
          />
          <div className="vk-fields-2">
            <label>
              <span>{t('vendor.kennel.form.parentName')}</span>
              <input value={form.name} onChange={(e) => patch({ name: e.target.value })} required />
            </label>
            <label>
              <span>{t('vendor.kennel.form.parentRole')}</span>
              <select value={form.role} onChange={(e) => patch({ role: e.target.value })}>
                <option value="dam">{t('vendor.kennel.role.dam')}</option>
                <option value="sire">{t('vendor.kennel.role.sire')}</option>
              </select>
            </label>
            <label>
              <span>{t('vendor.kennel.col.breed')}</span>
              <input value={form.breed} onChange={(e) => patch({ breed: e.target.value })} />
            </label>
            <label>
              <span>{t('vendor.kennel.form.healthTags')}</span>
              <input
                value={form.healthText || ''}
                onChange={(e) => patch({ healthText: e.target.value })}
                placeholder={t('vendor.kennel.form.healthPlaceholder')}
              />
            </label>
          </div>
          <div className="vk-form-actions">
            <button type="button" className="btn btn-ghost" onClick={closeForm}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('common.save')}
            </button>
          </div>
        </form>
      ) : null}

      {parents.length === 0 && !form ? (
        <div className="card vk-empty">
          <h3>{t('vendor.kennel.emptyParents')}</h3>
          <p className="muted">{t('vendor.kennel.emptyParentsText')}</p>
          <button type="button" className="btn btn-primary" onClick={() => openNew('dam')}>
            {t('vendor.kennel.addMother')}
          </button>
        </div>
      ) : (
        <div className="vk-parent-cols">
          <section>
            <h3 className="vk-col-title">{t('vendor.kennel.mothers')}</h3>
            <ul className="vk-parent-list">
              {dams.map((p) => (
                <li key={p.id} className="card vk-parent-card">
                  <img src={p.photo} alt="" />
                  <div>
                    <strong>{p.name}</strong>
                    <p className="muted">{p.breed}</p>
                    <div className="vk-health-chips">
                      {(p.health || []).map((h) => (
                        <span key={h} className="chip chip-neutral">
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="vk-parent-actions">
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => openEdit(p.id)}>
                      {t('common.edit')}
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDelete(p.id)}>
                      {t('common.delete')}
                    </button>
                  </div>
                </li>
              ))}
              {!dams.length ? <p className="muted">{t('vendor.kennel.noMothers')}</p> : null}
            </ul>
          </section>
          <section>
            <h3 className="vk-col-title">{t('vendor.kennel.fathers')}</h3>
            <ul className="vk-parent-list">
              {sires.map((p) => (
                <li key={p.id} className="card vk-parent-card">
                  <img src={p.photo} alt="" />
                  <div>
                    <strong>{p.name}</strong>
                    <p className="muted">{p.breed}</p>
                    <div className="vk-health-chips">
                      {(p.health || []).map((h) => (
                        <span key={h} className="chip chip-neutral">
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="vk-parent-actions">
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => openEdit(p.id)}>
                      {t('common.edit')}
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDelete(p.id)}>
                      {t('common.delete')}
                    </button>
                  </div>
                </li>
              ))}
              {!sires.length ? <p className="muted">{t('vendor.kennel.noFathers')}</p> : null}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}

export default VendorParents
