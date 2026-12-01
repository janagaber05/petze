import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { CloseIcon, PlusIcon, TrashIcon } from '../components/Icons.jsx'
import PhotoPicker from '../components/PhotoPicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useVendorDirty } from '../context/VendorDirtyContext.jsx'
import { getVendorRevision, subscribeVendor } from '../data/vendor.js'
import {
  emptyVendorProductDraft,
  fetchVendorMenu,
  getVendorMenuCategories,
  getVendorMenuProduct,
  productToDraft,
  saveVendorProduct,
  vendorMenuQueryKey,
} from '../data/vendorMenu.js'
import {
  getPharmacyMedication,
  PHARMACY_CATEGORIES,
  PHARMACY_FORMS,
  PHARMACY_SPECIES,
} from '../data/vendorPharmacy.js'
import { resolveVendorType } from '../data/vendorTypes.js'
import { formatMoney } from '../utils/money.js'
import './VendorProductEdit.css'

const ALLERGEN_SUGGESTIONS = ['Chicken', 'Beef', 'Fish', 'Dairy', 'Grain', 'Egg']

function newGroup() {
  return {
    id: `g-${Date.now()}`,
    name: '',
    nameAr: '',
    required: true,
    max: 1,
    options: [{ id: `o-${Date.now()}`, label: '', labelAr: '', priceDelta: 0 }],
  }
}

function ProductPreview({ draft, locale, t }) {
  const name = locale === 'ar' && draft.nameAr ? draft.nameAr : draft.name || t('vendor.menu.preview.untitled')
  const price = Number(draft.salePrice) > 0 && Number(draft.salePrice) < Number(draft.price)
    ? Number(draft.salePrice)
    : Number(draft.price) || 0
  const old =
    Number(draft.salePrice) > 0 && Number(draft.salePrice) < Number(draft.price)
      ? Number(draft.price)
      : null
  const img = draft.photos?.[0] || '/photos/food.jpg'

  return (
    <aside className="vpe-preview">
      <p className="label">{t('vendor.menu.preview.title')}</p>
      <article className={`store-popular-card vpe-card${draft.available ? '' : ' sold-out'}`}>
        <div className="store-popular-hit" style={{ pointerEvents: 'none' }}>
          <div className="store-popular-media">
            <img src={img} alt="" />
            {draft.bestseller ? (
              <span className="chip chip-info">{t('vendor.menu.bestseller')}</span>
            ) : null}
          </div>
          <h3>{name}</h3>
          <p className="caption vpe-desc">
            {locale === 'ar' && draft.descriptionAr ? draft.descriptionAr : draft.description || '—'}
          </p>
          <p className="store-price">
            {formatMoney(price, locale)}
            {old ? <s>{formatMoney(old, locale)}</s> : null}
          </p>
        </div>
        {!draft.available ? (
          <span className="store-sold-tag">{t('vendor.menu.stock.unavailable')}</span>
        ) : (
          <span className="vpe-add-fake">+</span>
        )}
      </article>
    </aside>
  )
}

function VendorProductEdit() {
  const { productId } = useParams()
  const isNew = !productId || productId === 'new'
  const { store } = useOutletContext()
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const { setDirty, clearDirty, requestNavigate } = useVendorDirty()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)

  const storeId = store?.id
  useQuery({
    queryKey: vendorMenuQueryKey(storeId),
    queryFn: () => fetchVendorMenu(storeId),
    enabled: live && Boolean(storeId),
  })
  const vendorType = resolveVendorType(store)
  const isPharmacy = vendorType === 'pharmacy'
  const existing = !isNew && storeId ? getVendorMenuProduct(storeId, productId) : null
  const categories = storeId ? getVendorMenuCategories(storeId) : []
  const pharmSeed = !isNew && isPharmacy ? getPharmacyMedication(productId) : null

  const [draft, setDraft] = useState(() => {
    const base = existing ? productToDraft(existing) : emptyVendorProductDraft(storeId)
    if (!isPharmacy) return base
    return {
      ...base,
      activeIngredient: pharmSeed?.activeIngredient || '',
      strength: pharmSeed?.strength || '',
      dosageForm: pharmSeed?.dosageForm || 'Tablet',
      packSize: pharmSeed?.packSize || '',
      species: pharmSeed?.species || ['Dogs'],
      manufacturer: pharmSeed?.manufacturer || '',
      requiresPrescription: Boolean(pharmSeed?.requiresPrescription ?? existing?.requiresPrescription),
      coldStorage: Boolean(pharmSeed?.coldStorage),
      controlled: Boolean(pharmSeed?.controlled),
      usage: pharmSeed?.usage || '',
      warnings: pharmSeed?.warnings || '',
      equivalents: pharmSeed?.equivalents || [],
    }
  })
  const [baseline, setBaseline] = useState(() => JSON.stringify(draft))
  const [allergenInput, setAllergenInput] = useState('')

  useEffect(() => {
    if (!storeId) return
    const next = !isNew
      ? productToDraft(getVendorMenuProduct(storeId, productId)) || emptyVendorProductDraft(storeId)
      : emptyVendorProductDraft(storeId)
    setDraft(next)
    setBaseline(JSON.stringify(next))
  }, [storeId, productId, isNew])

  const dirty = useMemo(() => JSON.stringify(draft) !== baseline, [draft, baseline])

  useEffect(() => {
    setDirty(dirty)
    return () => setDirty(false)
  }, [dirty, setDirty])

  useEffect(() => {
    function onBeforeUnload(e) {
      if (!dirty) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  function goMenu() {
    requestNavigate('/vendor/menu')
  }

  if (!store) return null
  if (!isNew && !existing) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <h2>{t('vendor.menu.notFound')}</h2>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/vendor/menu')}>
          {t('vendor.menu.back')}
        </button>
      </div>
    )
  }

  function patch(partial) {
    setDraft((d) => ({ ...d, ...partial }))
  }

  function updateGroup(index, partial) {
    setDraft((d) => {
      const optionGroups = d.optionGroups.map((g, i) => (i === index ? { ...g, ...partial } : g))
      return { ...d, optionGroups }
    })
  }

  function updateOption(gi, oi, partial) {
    setDraft((d) => {
      const optionGroups = d.optionGroups.map((g, i) => {
        if (i !== gi) return g
        return {
          ...g,
          options: g.options.map((o, j) => (j === oi ? { ...o, ...partial } : o)),
        }
      })
      return { ...d, optionGroups }
    })
  }

  function addAllergen(value) {
    const v = (value || allergenInput).trim()
    if (!v) return
    if (draft.allergens.includes(v)) {
      setAllergenInput('')
      return
    }
    patch({ allergens: [...draft.allergens, v] })
    setAllergenInput('')
  }

  async function save({ publish }) {
    if (!draft.name.trim()) {
      showToast(t('vendor.menu.validation.name'))
      return
    }
    if (!draft.categoryId) {
      showToast(t('vendor.menu.validation.category'))
      return
    }
    const saved = await saveVendorProduct(storeId, isNew ? null : productId, draft, { publish })
    const id = typeof saved === 'string' ? saved : saved?.id || saved?.slug || productId
    const next =
      productToDraft(getVendorMenuProduct(storeId, id) || saved) ||
      productToDraft(saved) ||
      draft
    setDraft(next)
    setBaseline(JSON.stringify(next))
    clearDirty()
    showToast(publish ? t('vendor.menu.toast.published') : t('vendor.menu.toast.draftSaved'))
    if (isNew) navigate(`/vendor/menu/${id}`, { replace: true })
  }

  return (
    <div className="vpe-page">
      <header className="vpe-head">
        <div>
          <button type="button" className="text-link" onClick={goMenu}>
            ← {t('vendor.menu.back')}
          </button>
          <h2>{isNew ? t('vendor.menu.addProduct') : t('vendor.menu.editProduct')}</h2>
        </div>
      </header>

      <div className="vpe-grid">
        <form
          className="vpe-form"
          onSubmit={(e) => {
            e.preventDefault()
            save({ publish: true })
          }}
        >
          <section className="vpe-section card">
            <h3>{t('vendor.menu.form.photos')}</h3>
            <PhotoPicker
              photos={draft.photos}
              onChange={(photos) => patch({ photos })}
              max={5}
              reorderable
              label={t('vendor.menu.form.addPhoto')}
              coverLabel={t('vendor.menu.form.cover')}
              kind="product_image"
            />
          </section>

          <section className="vpe-section card">
            <h3>{t('vendor.menu.form.basics')}</h3>
            <div className="vpe-fields-2">
              <label>
                <span>{t('vendor.menu.form.nameEn')}</span>
                <input value={draft.name} onChange={(e) => patch({ name: e.target.value })} required />
              </label>
              <label>
                <span>{t('vendor.menu.form.nameAr')}</span>
                <input
                  value={draft.nameAr}
                  onChange={(e) => patch({ nameAr: e.target.value })}
                  dir="rtl"
                />
              </label>
              <label className="full">
                <span>{t('vendor.menu.form.descEn')}</span>
                <textarea
                  rows={3}
                  value={draft.description}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </label>
              <label className="full">
                <span>{t('vendor.menu.form.descAr')}</span>
                <textarea
                  rows={3}
                  value={draft.descriptionAr}
                  onChange={(e) => patch({ descriptionAr: e.target.value })}
                  dir="rtl"
                />
              </label>
            </div>
          </section>

          {isPharmacy ? (
            <section className="vpe-section card">
              <h3>{t('vendor.pharmacy.catalogFields')}</h3>
              <div className="vpe-fields-2">
                <label>
                  <span>{t('vendor.pharmacy.activeIngredient')}</span>
                  <input
                    value={draft.activeIngredient || ''}
                    onChange={(e) => patch({ activeIngredient: e.target.value })}
                  />
                </label>
                <label>
                  <span>{t('vendor.pharmacy.strength')}</span>
                  <input
                    value={draft.strength || ''}
                    onChange={(e) => patch({ strength: e.target.value })}
                  />
                </label>
                <label>
                  <span>{t('vendor.pharmacy.dosageForm')}</span>
                  <select
                    value={draft.dosageForm || 'Tablet'}
                    onChange={(e) => patch({ dosageForm: e.target.value })}
                  >
                    {PHARMACY_FORMS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{t('vendor.pharmacy.packSize')}</span>
                  <input
                    value={draft.packSize || ''}
                    onChange={(e) => patch({ packSize: e.target.value })}
                  />
                </label>
                <label>
                  <span>{t('vendor.pharmacy.manufacturer')}</span>
                  <input
                    value={draft.manufacturer || ''}
                    onChange={(e) => patch({ manufacturer: e.target.value })}
                  />
                </label>
                <label>
                  <span>{t('vendor.menu.form.category')}</span>
                  <select
                    value={draft.categoryId}
                    onChange={(e) => patch({ categoryId: e.target.value })}
                  >
                    {PHARMACY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {locale === 'ar' ? c.labelAr : c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="full">
                  <span>{t('vendor.pharmacy.species')}</span>
                  <div className="vpe-chips">
                    {PHARMACY_SPECIES.map((s) => {
                      const on = (draft.species || []).includes(s)
                      return (
                        <button
                          key={s}
                          type="button"
                          className={on ? 'on' : undefined}
                          onClick={() => {
                            const cur = draft.species || []
                            patch({
                              species: on ? cur.filter((x) => x !== s) : [...cur, s],
                            })
                          }}
                        >
                          {s}
                        </button>
                      )
                    })}
                  </div>
                </label>
                <label className="vs-check">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.requiresPrescription)}
                    onChange={(e) => patch({ requiresPrescription: e.target.checked })}
                  />
                  {t('vendor.pharmacy.requiresRx')}
                </label>
                <label className="vs-check">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.coldStorage)}
                    onChange={(e) => patch({ coldStorage: e.target.checked })}
                  />
                  {t('vendor.pharmacy.coldStorage')}
                </label>
                <label className="vs-check">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.controlled)}
                    onChange={(e) => patch({ controlled: e.target.checked })}
                  />
                  {t('vendor.pharmacy.controlled')}
                </label>
                <label className="full">
                  <span>{t('vendor.pharmacy.usage')}</span>
                  <textarea
                    rows={2}
                    value={draft.usage || ''}
                    onChange={(e) => patch({ usage: e.target.value })}
                  />
                </label>
                <label className="full">
                  <span>{t('vendor.pharmacy.warnings')}</span>
                  <textarea
                    rows={2}
                    value={draft.warnings || ''}
                    onChange={(e) => patch({ warnings: e.target.value })}
                  />
                </label>
              </div>
            </section>
          ) : null}

          <section className="vpe-section card">
            <h3>{t('vendor.menu.form.pricing')}</h3>
            <div className="vpe-fields-3">
              <label>
                <span>{t('vendor.menu.form.category')}</span>
                <select
                  value={draft.categoryId}
                  onChange={(e) => patch({ categoryId: e.target.value })}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {tOr(`vendor.menu.cat.${c.id}`, c.label)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('vendor.menu.form.price')}</span>
                <input
                  type="number"
                  min="0"
                  value={draft.price}
                  onChange={(e) => patch({ price: e.target.value })}
                />
              </label>
              <label>
                <span>{t('vendor.menu.form.salePrice')}</span>
                <input
                  type="number"
                  min="0"
                  value={draft.salePrice}
                  onChange={(e) => patch({ salePrice: e.target.value })}
                  placeholder={t('vendor.menu.form.optional')}
                />
              </label>
              <label>
                <span>{t('vendor.menu.form.cost')}</span>
                <input
                  type="number"
                  min="0"
                  value={draft.cost}
                  onChange={(e) => patch({ cost: e.target.value })}
                  placeholder={t('vendor.menu.form.private')}
                />
              </label>
            </div>
          </section>

          <section className="vpe-section card">
            <div className="vpe-section-head">
              <h3>{t('vendor.menu.form.options')}</h3>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => patch({ optionGroups: [...draft.optionGroups, newGroup()] })}
              >
                <PlusIcon /> {t('vendor.menu.form.addGroup')}
              </button>
            </div>
            {draft.optionGroups.length === 0 ? (
              <p className="muted">{t('vendor.menu.form.noOptions')}</p>
            ) : (
              draft.optionGroups.map((group, gi) => (
                <div key={group.id} className="vpe-group">
                  <div className="vpe-fields-2">
                    <label>
                      <span>{t('vendor.menu.form.groupName')}</span>
                      <input
                        value={group.name}
                        onChange={(e) => updateGroup(gi, { name: e.target.value })}
                        placeholder={t('vendor.menu.optionSizePlaceholder')}
                      />
                    </label>
                    <label>
                      <span>{t('vendor.menu.form.groupNameAr')}</span>
                      <input
                        value={group.nameAr}
                        onChange={(e) => updateGroup(gi, { nameAr: e.target.value })}
                        dir="rtl"
                      />
                    </label>
                  </div>
                  <div className="vpe-group-flags">
                    <label className="vpe-check">
                      <input
                        type="checkbox"
                        checked={group.required}
                        onChange={(e) => updateGroup(gi, { required: e.target.checked })}
                      />
                      {t('vendor.menu.form.required')}
                    </label>
                    <label>
                      <span>{t('vendor.menu.form.maxChoices')}</span>
                      <input
                        type="number"
                        min="1"
                        value={group.max}
                        onChange={(e) => updateGroup(gi, { max: Number(e.target.value) || 1 })}
                      />
                    </label>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() =>
                        patch({
                          optionGroups: draft.optionGroups.filter((_, i) => i !== gi),
                        })
                      }
                    >
                      {t('common.remove')}
                    </button>
                  </div>
                  <div className="vpe-options">
                    {group.options.map((opt, oi) => (
                      <div key={opt.id} className="vpe-option-row">
                        <input
                          value={opt.label}
                          onChange={(e) => updateOption(gi, oi, { label: e.target.value })}
                          placeholder={t('vendor.menu.form.optionLabel')}
                        />
                        <input
                          type="number"
                          value={opt.priceDelta}
                          onChange={(e) =>
                            updateOption(gi, oi, { priceDelta: Number(e.target.value) || 0 })
                          }
                          placeholder="+EGP"
                        />
                        <button
                          type="button"
                          className="vm-icon-btn danger"
                          aria-label={t('common.remove')}
                          onClick={() =>
                            updateGroup(gi, {
                              options: group.options.filter((_, j) => j !== oi),
                            })
                          }
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() =>
                        updateGroup(gi, {
                          options: [
                            ...group.options,
                            { id: `o-${Date.now()}`, label: '', labelAr: '', priceDelta: 0 },
                          ],
                        })
                      }
                    >
                      <PlusIcon /> {t('vendor.menu.form.addOption')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="vpe-section card">
            <h3>{t('vendor.menu.form.pet')}</h3>
            <div className="vpe-fields-2">
              <label>
                <span>{t('vendor.menu.form.petType')}</span>
                <select
                  value={draft.petType}
                  onChange={(e) => patch({ petType: e.target.value })}
                >
                  <option value="dog">{t('vendor.menu.pet.dog')}</option>
                  <option value="cat">{t('vendor.menu.pet.cat')}</option>
                  <option value="both">{t('vendor.menu.pet.both')}</option>
                </select>
              </label>
              <label>
                <span>{t('vendor.menu.form.lifeStage')}</span>
                <select
                  value={draft.lifeStage}
                  onChange={(e) => patch({ lifeStage: e.target.value })}
                >
                  <option value="young">{t('vendor.menu.life.young')}</option>
                  <option value="adult">{t('vendor.menu.life.adult')}</option>
                  <option value="senior">{t('vendor.menu.life.senior')}</option>
                </select>
              </label>
              <label className="full">
                <span>{t('vendor.menu.form.ingredients')}</span>
                <textarea
                  rows={2}
                  value={draft.ingredients}
                  onChange={(e) => patch({ ingredients: e.target.value })}
                />
              </label>
              <div className="full">
                <span className="vpe-label">{t('vendor.menu.form.allergens')}</span>
                <div className="vpe-chips">
                  {draft.allergens.map((a) => (
                    <button
                      key={a}
                      type="button"
                      className="vpe-chip on"
                      onClick={() =>
                        patch({ allergens: draft.allergens.filter((x) => x !== a) })
                      }
                    >
                      {a} <CloseIcon />
                    </button>
                  ))}
                  {ALLERGEN_SUGGESTIONS.filter((a) => !draft.allergens.includes(a)).map((a) => (
                    <button key={a} type="button" className="vpe-chip" onClick={() => addAllergen(a)}>
                      {a}
                    </button>
                  ))}
                </div>
                <div className="vpe-allergen-add">
                  <input
                    value={allergenInput}
                    onChange={(e) => setAllergenInput(e.target.value)}
                    placeholder={t('vendor.menu.form.addAllergen')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addAllergen()
                      }
                    }}
                  />
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => addAllergen()}>
                    {t('common.save')}
                  </button>
                </div>
              </div>
              <label>
                <span>{t('vendor.menu.form.calories')}</span>
                <input
                  type="number"
                  min="0"
                  value={draft.calories}
                  onChange={(e) => patch({ calories: e.target.value })}
                />
              </label>
            </div>
          </section>

          <section className="vpe-section card">
            <h3>{t('vendor.menu.form.stock')}</h3>
            <div className="vpe-fields-3">
              <label className="vpe-check full">
                <input
                  type="checkbox"
                  checked={draft.stockUnlimited}
                  onChange={(e) => patch({ stockUnlimited: e.target.checked })}
                />
                {t('vendor.menu.form.unlimited')}
              </label>
              {!draft.stockUnlimited ? (
                <>
                  <label>
                    <span>{t('vendor.menu.form.quantity')}</span>
                    <input
                      type="number"
                      min="0"
                      value={draft.stockQty}
                      onChange={(e) => patch({ stockQty: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>{t('vendor.menu.form.lowStock')}</span>
                    <input
                      type="number"
                      min="0"
                      value={draft.lowStockAt}
                      onChange={(e) => patch({ lowStockAt: e.target.value })}
                    />
                  </label>
                </>
              ) : null}
              <label>
                <span>{t('vendor.menu.form.prepTime')}</span>
                <input
                  type="number"
                  min="0"
                  value={draft.prepMin}
                  onChange={(e) => patch({ prepMin: e.target.value })}
                />
              </label>
              <label className="vpe-check">
                <input
                  type="checkbox"
                  checked={draft.bestseller}
                  onChange={(e) => patch({ bestseller: e.target.checked })}
                />
                {t('vendor.menu.bestseller')}
              </label>
              <label className="vpe-check">
                <input
                  type="checkbox"
                  checked={draft.available}
                  onChange={(e) => patch({ available: e.target.checked })}
                />
                {t('vendor.menu.form.available')}
              </label>
            </div>
          </section>

          <div className="vpe-footer">
            <button type="button" className="btn btn-ghost" onClick={goMenu}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => save({ publish: false })}>
              {t('vendor.menu.saveDraft')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('vendor.menu.publish')}
            </button>
          </div>
        </form>

        <ProductPreview draft={draft} locale={locale} t={t} />
      </div>
    </div>
  )
}

export default VendorProductEdit
