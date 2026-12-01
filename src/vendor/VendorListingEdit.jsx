import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { BackIcon } from '../components/Icons.jsx'
import PhotoPicker from '../components/PhotoPicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useVendorDirty } from '../context/VendorDirtyContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { getVendorVerificationStatus } from '../data/vendorAuth.js'
import { canVendorAct } from '../data/vendorTypes.js'
import {
  emptyVendorListingDraft,
  fetchVendorListings,
  fetchVendorLitters,
  fetchVendorParents,
  getVendorKennelRevision,
  getVendorListing,
  getVendorLitters,
  getVendorParents,
  listingToDraft,
  saveVendorListing,
  subscribeVendorKennel,
  vendorKennelListingsQueryKey,
  vendorKennelLittersQueryKey,
  vendorKennelParentsQueryKey,
} from '../data/vendorKennel.js'
import { formatMoney } from '../utils/money.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorKennel.css'

function VendorListingEdit() {
  const { listingId } = useParams()
  const isNew = !listingId || listingId === 'new'
  const { store } = useOutletContext()
  const { t, locale } = useLocale()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { setDirty, clearDirty, requestNavigate } = useVendorDirty()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeVendorKennel, getVendorKennelRevision, getVendorKennelRevision)
  useQuery({
    queryKey: vendorKennelListingsQueryKey(store?.id),
    queryFn: () => fetchVendorListings(store.id),
    enabled: live && Boolean(store?.id),
  })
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

  const existing = !isNew ? getVendorListing(listingId) : null
  const litters = store ? getVendorLitters(store.id) : []
  const parents = store ? getVendorParents(store.id) : []
  const dams = parents.filter((p) => p.role === 'dam')
  const sires = parents.filter((p) => p.role === 'sire')
  const verified = getVendorVerificationStatus()

  const [form, setForm] = useState(() =>
    existing ? listingToDraft(existing) : emptyVendorListingDraft(store?.id),
  )
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(existing ? listingToDraft(existing) : emptyVendorListingDraft(store?.id)),
  )

  useEffect(() => {
    if (!store) return
    const next = existing ? listingToDraft(existing) : emptyVendorListingDraft(store.id)
    setForm(next)
    setBaseline(JSON.stringify(next))
  }, [store?.id, listingId, existing?.id])

  const dirty = useMemo(() => JSON.stringify(form) !== baseline, [form, baseline])

  useEffect(() => {
    setDirty(dirty)
    return () => clearDirty()
  }, [dirty, setDirty, clearDirty])

  if (!store) return null

  if (!isNew && (!existing || existing.storeId !== store.id)) {
    return (
      <div className="card vk-empty">
        <h3>{t('vendor.kennel.listingNotFound')}</h3>
        <Link to="/vendor/listings" className="btn btn-primary">
          {t('vendor.kennel.backListings')}
        </Link>
      </div>
    )
  }

  function patch(partial) {
    setForm((f) => ({ ...f, ...partial }))
  }

  function goBack() {
    requestNavigate('/vendor/listings')
  }

  async function persist({ publish }) {
    if (!form.title.trim()) {
      showToast(t('vendor.kennel.validation.title'))
      return
    }
    if (!form.breed.trim()) {
      showToast(t('vendor.kennel.validation.breed'))
      return
    }
    if (!form.age.trim()) {
      showToast(t('vendor.kennel.validation.age'))
      return
    }
    const listingType = form.listingType || 'sale'
    if (listingType === 'sale') {
      const priceDigits = String(form.price || '').replace(/[^\d]/g, '')
      if (!priceDigits || Number(priceDigits) <= 0) {
        showToast(t('vendor.kennel.validation.price'))
        return
      }
    }
    if (listingType === 'adoption' && !String(form.adoptionRequirementsText || '').trim()) {
      showToast(t('vendor.kennel.validation.adoptionReqs'))
      return
    }
    if (listingType === 'swap' && !(form.lookingFor || []).length) {
      showToast(t('vendor.kennel.validation.lookingFor'))
      return
    }
    if (!form.photos?.length) {
      showToast(t('vendor.kennel.validation.photo'))
      return
    }

    const canPublish = canVendorAct(verified, 'publish-listing')
    if (publish && !canPublish) {
      showToast(t('vendor.verify.actionBlocked'))
      return
    }

    const saved = await saveVendorListing(store.id, isNew ? null : listingId, form, {
      publish,
      goLive: publish && canPublish,
    })
    if (!saved) return

    showToast(
      publish
        ? t('vendor.kennel.toastPublished')
        : t('vendor.kennel.toastDraftSaved'),
    )
    clearDirty()
    setBaseline(JSON.stringify(listingToDraft(getVendorListing(saved.id))))
    navigate('/vendor/listings', { replace: true })
  }

  const previewTitle = locale === 'ar' && form.titleAr ? form.titleAr : form.title || t('vendor.kennel.previewUntitled')
  const listingType = form.listingType || 'sale'
  const previewPrice =
    listingType === 'adoption'
      ? t('vendor.kennel.priceFree')
      : listingType === 'swap'
        ? t('vendor.kennel.priceSwap')
        : formatMoney(Number(String(form.price || '').replace(/[^\d]/g, '')) || 0, locale)

  return (
    <div className="vk-page">
      <VendorBreadcrumbs
        items={[
          { label: t('vendor.nav.listings'), to: '/vendor/listings' },
          { label: isNew ? t('vendor.kennel.createListing') : t('vendor.kennel.editListing') },
        ]}
      />

      <form
        className="vk-edit"
        onSubmit={(e) => {
          e.preventDefault()
          persist({ publish: true })
        }}
      >
        <header className="vk-edit-head">
          <button type="button" className="btn btn-ghost btn-sm" onClick={goBack}>
            <BackIcon /> {t('vendor.kennel.backListings')}
          </button>
          <h2>{isNew ? t('vendor.kennel.createListing') : t('vendor.kennel.editListing')}</h2>
        </header>

        <div className="vk-edit-grid">
          <div className="vk-edit-main">
            <section className="card vk-edit-section">
              <h3>{t('vendor.kennel.form.photos')}</h3>
              <PhotoPicker
                photos={form.photos}
                onChange={(photos) => patch({ photos, photo: photos[0] || '' })}
                max={5}
                reorderable
                label={t('vendor.kennel.form.addPhoto')}
                coverLabel={t('vendor.kennel.form.cover')}
                kind="listing_image"
              />
            </section>

            <section className="card vk-edit-section">
              <h3>{t('vendor.kennel.form.details')}</h3>
              <div className="vk-fields-2">
                <label>
                  <span>{t('vendor.kennel.form.listingType')}</span>
                  <select
                    value={listingType}
                    onChange={(e) => {
                      const next = e.target.value
                      patch({
                        listingType: next,
                        ...(next === 'adoption' || next === 'swap' ? { price: '0' } : {}),
                      })
                    }}
                  >
                    <option value="sale">{t('vendor.kennel.listingType.sale')}</option>
                    <option value="adoption">{t('vendor.kennel.listingType.adoption')}</option>
                    <option value="swap">{t('vendor.kennel.listingType.swap')}</option>
                  </select>
                </label>
                <label>
                  <span>{t('vendor.kennel.form.titleEn')}</span>
                  <input
                    value={form.title}
                    onChange={(e) => patch({ title: e.target.value })}
                    required
                  />
                </label>
                <label>
                  <span>{t('vendor.kennel.form.titleAr')}</span>
                  <input
                    value={form.titleAr}
                    onChange={(e) => patch({ titleAr: e.target.value })}
                    dir="rtl"
                  />
                </label>
                <label>
                  <span>{t('vendor.kennel.col.breed')}</span>
                  <input
                    value={form.breed}
                    onChange={(e) => patch({ breed: e.target.value })}
                    required
                  />
                </label>
                <label>
                  <span>{t('vendor.kennel.col.age')}</span>
                  <input
                    value={form.age}
                    onChange={(e) => patch({ age: e.target.value })}
                    placeholder={t('vendor.kennel.form.agePlaceholder')}
                    required
                  />
                </label>
                <label>
                  <span>{t('vendor.kennel.form.gender')}</span>
                  <select value={form.gender} onChange={(e) => patch({ gender: e.target.value })}>
                    <option value="male">{t('vendor.kennel.gender.male')}</option>
                    <option value="female">{t('vendor.kennel.gender.female')}</option>
                  </select>
                </label>
                {listingType === 'sale' ? (
                  <label>
                    <span>{t('vendor.kennel.col.price')}</span>
                    <input
                      inputMode="numeric"
                      value={form.price}
                      onChange={(e) => patch({ price: e.target.value.replace(/[^\d]/g, '') })}
                      required
                    />
                  </label>
                ) : (
                  <label>
                    <span>{t('vendor.kennel.col.price')}</span>
                    <input
                      value={
                        listingType === 'adoption'
                          ? t('vendor.kennel.priceFree')
                          : t('vendor.kennel.priceSwap')
                      }
                      disabled
                    />
                  </label>
                )}
                <label>
                  <span>{t('vendor.kennel.form.litter')}</span>
                  <select
                    value={form.litterId || ''}
                    onChange={(e) => {
                      const litterId = e.target.value
                      const lit = litters.find((l) => l.id === litterId)
                      patch({
                        litterId,
                        ...(lit
                          ? {
                              damId: lit.damId || form.damId,
                              sireId: lit.sireId || form.sireId,
                            }
                          : {}),
                      })
                    }}
                  >
                    <option value="">{t('vendor.kennel.form.noLitter')}</option>
                    {litters.map((lit) => (
                      <option key={lit.id} value={lit.id}>
                        {lit.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{t('vendor.kennel.form.mother')}</span>
                  <select
                    value={form.damId || ''}
                    onChange={(e) => patch({ damId: e.target.value })}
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
                    value={form.sireId || ''}
                    onChange={(e) => patch({ sireId: e.target.value })}
                  >
                    <option value="">{t('vendor.kennel.form.selectFather')}</option>
                    {sires.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.breed}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="vk-check">
                  <input
                    type="checkbox"
                    checked={form.vetChecked}
                    onChange={(e) => patch({ vetChecked: e.target.checked })}
                  />
                  <span>{t('vendor.kennel.vetChecked')}</span>
                </label>
              </div>

              {listingType === 'adoption' ? (
                <label className="vk-stack-field">
                  <span>{t('vendor.kennel.form.adoptionReqs')}</span>
                  <textarea
                    rows={4}
                    value={form.adoptionRequirementsText || ''}
                    onChange={(e) => patch({ adoptionRequirementsText: e.target.value })}
                    placeholder={t('vendor.kennel.form.adoptionReqsHint')}
                  />
                </label>
              ) : null}

              {listingType === 'swap' ? (
                <div className="vk-stack-field">
                  <span>{t('vendor.kennel.form.lookingFor')}</span>
                  <div className="vk-chip-row">
                    {(form.lookingFor || []).map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        className="chip on"
                        onClick={() =>
                          patch({ lookingFor: (form.lookingFor || []).filter((c) => c !== chip) })
                        }
                      >
                        {chip} ×
                      </button>
                    ))}
                  </div>
                  <div className="vk-inline-add">
                    <input
                      value={form.lookingForDraft || ''}
                      onChange={(e) => patch({ lookingForDraft: e.target.value })}
                      placeholder={t('vendor.kennel.form.lookingForHint')}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const chip = String(form.lookingForDraft || '').trim()
                        if (!chip) return
                        if ((form.lookingFor || []).includes(chip)) return
                        patch({
                          lookingFor: [...(form.lookingFor || []), chip],
                          lookingForDraft: '',
                        })
                      }}
                    >
                      {t('vendor.kennel.form.addChip')}
                    </button>
                  </div>
                </div>
              ) : null}

              {!dams.length || !sires.length ? (
                <p className="muted">
                  {t('vendor.kennel.needParents')}{' '}
                  <Link to="/vendor/parents" className="text-link">
                    {t('vendor.nav.parents')}
                  </Link>
                </p>
              ) : null}
            </section>

            <section className="card vk-edit-section">
              <h3>{t('vendor.kennel.form.trust')}</h3>
              <div className="vk-fields-2">
                <label className="vk-stack-field">
                  <span>{t('vendor.kennel.form.pedigree')}</span>
                  <PhotoPicker
                    photos={form.pedigreePapers || []}
                    onChange={(pedigreePapers) => patch({ pedigreePapers })}
                    max={3}
                    label={t('vendor.kennel.form.uploadPedigree')}
                    kind="listing_document"
                    acceptPdf
                  />
                </label>
                <label>
                  <span>{t('vendor.kennel.form.microchip')}</span>
                  <input
                    value={form.microchipNumber || ''}
                    onChange={(e) => patch({ microchipNumber: e.target.value })}
                    placeholder="9851…"
                  />
                </label>
                <label className="vk-check">
                  <input
                    type="checkbox"
                    checked={Boolean(form.healthGuarantee)}
                    onChange={(e) => patch({ healthGuarantee: e.target.checked })}
                  />
                  <span>{t('vendor.kennel.form.healthGuarantee')}</span>
                </label>
                {form.healthGuarantee ? (
                  <label>
                    <span>{t('vendor.kennel.form.guaranteeDays')}</span>
                    <input
                      inputMode="numeric"
                      value={form.healthGuaranteeDays || '14'}
                      onChange={(e) =>
                        patch({ healthGuaranteeDays: e.target.value.replace(/[^\d]/g, '') })
                      }
                    />
                  </label>
                ) : null}
              </div>
            </section>
          </div>

          <aside className="vk-edit-side">
            <div className="card vk-preview">
              <p className="label">{t('vendor.kennel.form.preview')}</p>
              <img src={form.photos?.[0] || '/photos/buddy.jpg'} alt="" />
              <h3>
                <bdi>{previewTitle}</bdi>
              </h3>
              <p className="muted">
                {form.breed || '—'} · {form.age || '—'} ·{' '}
                {t(`vendor.kennel.gender.${form.gender === 'female' ? 'female' : 'male'}`)}
              </p>
              <p className="vk-preview-price">{previewPrice}</p>
              {form.vetChecked ? (
                <em className="vk-vet">{t('vendor.kennel.vetChecked')}</em>
              ) : null}
            </div>

            <div className="vk-edit-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => persist({ publish: false })}
              >
                {t('vendor.kennel.saveDraft')}
              </button>
              <button type="submit" className="btn btn-primary">
                {t('vendor.kennel.publish')}
              </button>
            </div>
          </aside>
        </div>
      </form>
    </div>
  )
}

export default VendorListingEdit
