import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { BackIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useVendorDirty } from '../context/VendorDirtyContext.jsx'
import {
  getVendorMenuCategories,
  getVendorMenuProducts,
} from '../data/vendorMenu.js'
import { getVendorPromotion, saveVendorPromotion } from '../data/vendor.js'
import './VendorPromotions.css'

const TYPES = ['percent', 'fixed', 'free_delivery', 'bogo']
const APPLIES = ['all', 'categories', 'products']

function emptyDraft() {
  return {
    title: '',
    titleAr: '',
    code: '',
    type: 'percent',
    value: 10,
    buyQty: 2,
    getQty: 1,
    minOrder: 0,
    appliesTo: 'all',
    categories: [],
    products: [],
    newCustomersOnly: false,
    startDate: '2026-11-14',
    endDate: '2026-12-31',
    usageLimit: 100,
    enabled: true,
    offerLabel: '',
    offerLabelAr: '',
  }
}

function previewLabel(draft, t) {
  if (draft.offerLabel.trim()) return draft.offerLabel.trim()
  if (draft.type === 'percent') return t('vendor.promo.previewPercent', { value: draft.value })
  if (draft.type === 'fixed') return t('vendor.promo.previewFixed', { value: draft.value })
  if (draft.type === 'free_delivery') {
    return draft.minOrder
      ? t('vendor.promo.previewFreeDeliveryMin', { min: draft.minOrder })
      : t('vendor.promo.previewFreeDelivery')
  }
  if (draft.type === 'bogo') {
    return t('vendor.promo.previewBogo', { buy: draft.buyQty || 2, get: draft.getQty || 1 })
  }
  return draft.title || t('vendor.promo.previewFallback')
}

function VendorPromoEdit() {
  const { store } = useOutletContext()
  const { promoId } = useParams()
  const isNew = !promoId || promoId === 'new'
  const { t, locale } = useLocale()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { setDirty, clearDirty, requestNavigate } = useVendorDirty()
  const existing = useMemo(
    () => (!isNew && store ? getVendorPromotion(store.id, promoId) : null),
    [store?.id, promoId, isNew],
  )
  const [form, setForm] = useState(() => existing || emptyDraft())
  const [baseline, setBaseline] = useState(() => JSON.stringify(existing || emptyDraft()))
  const [errors, setErrors] = useState({})

  const categories = useMemo(
    () => (store ? getVendorMenuCategories(store.id) : []),
    [store?.id],
  )
  const products = useMemo(
    () => (store ? getVendorMenuProducts(store.id) : []),
    [store?.id],
  )

  useEffect(() => {
    const next = existing || emptyDraft()
    setForm(next)
    setBaseline(JSON.stringify(next))
  }, [existing])

  const dirty = JSON.stringify(form) !== baseline

  useEffect(() => {
    setDirty(dirty)
    return () => clearDirty()
  }, [dirty, setDirty, clearDirty])

  if (!store) return null
  if (!isNew && !existing) {
    return (
      <div className="card vpr-empty">
        <h3>{t('vendor.promo.notFound')}</h3>
        <Link to="/vendor/promotions" className="btn btn-primary">
          {t('vendor.promo.back')}
        </Link>
      </div>
    )
  }

  function patch(partial) {
    setForm((f) => ({ ...f, ...partial }))
  }

  function toggleList(key, id) {
    setForm((f) => {
      const has = f[key].includes(id)
      return {
        ...f,
        [key]: has ? f[key].filter((x) => x !== id) : [...f[key], id],
      }
    })
  }

  function validate() {
    const next = {}
    if (form.type === 'percent' && Number(form.value) > 100) {
      next.value = t('vendor.promo.errors.percentMax')
    }
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      next.endDate = t('vendor.promo.errors.endBeforeStart')
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSave(e) {
    e.preventDefault()
    if (!validate()) return
    const offerLabel = form.offerLabel.trim() || previewLabel(form, t)
    try {
      const saved = await saveVendorPromotion(store.id, {
        ...form,
        id: existing?.id,
        code: String(form.code || '')
          .trim()
          .toUpperCase(),
        offerLabel,
        offerLabelAr: form.offerLabelAr.trim() || form.titleAr || offerLabel,
        value: form.type === 'percent' ? Math.min(100, Number(form.value) || 0) : form.value,
      })
      clearDirty()
      setBaseline(JSON.stringify(saved || form))
      showToast(t('vendor.promo.toastSaved'))
      navigate('/vendor/promotions')
    } catch (err) {
      if (err?.code === 'PROMO_CODE_EXISTS') {
        setErrors((prev) => ({ ...prev, code: t('vendor.promo.errors.codeUnique') }))
        showToast(t('vendor.promo.errors.codeUnique'))
        return
      }
      throw err
    }
  }

  function onBack() {
    requestNavigate('/vendor/promotions')
  }

  const live = previewLabel(
    { ...form, offerLabel: locale === 'ar' && form.offerLabelAr ? form.offerLabelAr : form.offerLabel },
    t,
  )

  return (
    <form className="vpr-edit" onSubmit={onSave}>
      <header className="vpr-edit-head">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <BackIcon /> {t('vendor.promo.back')}
        </button>
        <h2>{isNew ? t('vendor.promo.create') : t('vendor.promo.edit')}</h2>
      </header>

      <div className="vpr-edit-grid">
        <div className="vpr-edit-main">
          <section className="card vpr-section">
            <h3>{t('vendor.promo.details')}</h3>
            <div className="vpr-fields-2">
              <label>
                <span>{t('vendor.promo.titleEn')}</span>
                <input
                  required
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </label>
              <label>
                <span>{t('vendor.promo.code')}</span>
                <input
                  value={form.code || ''}
                  onChange={(e) =>
                    patch({
                      code: e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, ''),
                    })
                  }
                  placeholder={t('vendor.promo.codePlaceholder')}
                  autoCapitalize="characters"
                />
                <span className="muted caption">{t('vendor.promo.codeHint')}</span>
                {errors.code ? <em className="vpr-error">{errors.code}</em> : null}
              </label>
              <label>
                <span>{t('vendor.promo.titleAr')}</span>
                <input
                  value={form.titleAr}
                  dir="rtl"
                  onChange={(e) => patch({ titleAr: e.target.value })}
                />
              </label>
            </div>

            <fieldset className="vpr-types">
              <legend>{t('vendor.promo.typeLabel')}</legend>
              {TYPES.map((type) => (
                <label key={type} className={`vpr-type${form.type === type ? ' on' : ''}`}>
                  <input
                    type="radio"
                    name="promo-type"
                    checked={form.type === type}
                    onChange={() => patch({ type })}
                  />
                  {t(`vendor.promo.type.${type}`)}
                </label>
              ))}
            </fieldset>

            {form.type === 'bogo' ? (
              <div className="vpr-fields-3">
                <label>
                  <span>{t('vendor.promo.buyQty')}</span>
                  <input
                    type="number"
                    min="1"
                    value={form.buyQty}
                    onChange={(e) => patch({ buyQty: Number(e.target.value) || 1 })}
                  />
                </label>
                <label>
                  <span>{t('vendor.promo.getQty')}</span>
                  <input
                    type="number"
                    min="1"
                    value={form.getQty}
                    onChange={(e) => patch({ getQty: Number(e.target.value) || 1 })}
                  />
                </label>
              </div>
            ) : form.type !== 'free_delivery' ? (
              <label>
                <span>
                  {form.type === 'percent'
                    ? t('vendor.promo.percentValue')
                    : t('vendor.promo.fixedValue')}
                </span>
                <input
                  type="number"
                  min="0"
                  max={form.type === 'percent' ? 100 : undefined}
                  value={form.value}
                  onChange={(e) => {
                    const n = Number(e.target.value) || 0
                    patch({ value: form.type === 'percent' ? Math.min(100, n) : n })
                    setErrors((err) => ({ ...err, value: undefined }))
                  }}
                  aria-invalid={Boolean(errors.value)}
                />
                {errors.value ? <em className="vpr-field-error">{errors.value}</em> : null}
              </label>
            ) : null}

            <label>
              <span>{t('vendor.promo.minOrder')}</span>
              <input
                type="number"
                min="0"
                value={form.minOrder}
                onChange={(e) => patch({ minOrder: Number(e.target.value) || 0 })}
              />
            </label>
          </section>

          <section className="card vpr-section">
            <h3>{t('vendor.promo.applies')}</h3>
            <div className="vpr-applies">
              {APPLIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={form.appliesTo === id ? 'on' : undefined}
                  onClick={() => patch({ appliesTo: id })}
                >
                  {t(`vendor.promo.appliesTo.${id}`)}
                </button>
              ))}
            </div>

            {form.appliesTo === 'categories' ? (
              <div className="vpr-chips">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`vpr-chip${form.categories.includes(cat.id) ? ' on' : ''}`}
                    onClick={() => toggleList('categories', cat.id)}
                  >
                    {cat.label || cat.id}
                  </button>
                ))}
              </div>
            ) : null}

            {form.appliesTo === 'products' ? (
              <div className="vpr-chips">
                {products.slice(0, 16).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`vpr-chip${form.products.includes(p.id) ? ' on' : ''}`}
                    onClick={() => toggleList('products', p.id)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            ) : null}

            <label className="vpr-check">
              <input
                type="checkbox"
                checked={form.newCustomersOnly}
                onChange={(e) => patch({ newCustomersOnly: e.target.checked })}
              />
              {t('vendor.promo.newOnly')}
            </label>
          </section>

          <section className="card vpr-section">
            <h3>{t('vendor.promo.schedule')}</h3>
            <div className="vpr-fields-3">
              <label>
                <span>{t('vendor.promo.start')}</span>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => {
                    patch({ startDate: e.target.value })
                    setErrors((err) => ({ ...err, endDate: undefined }))
                  }}
                />
              </label>
              <label>
                <span>{t('vendor.promo.end')}</span>
                <input
                  type="date"
                  value={form.endDate}
                  min={form.startDate || undefined}
                  onChange={(e) => {
                    patch({ endDate: e.target.value })
                    setErrors((err) => ({ ...err, endDate: undefined }))
                  }}
                  aria-invalid={Boolean(errors.endDate)}
                />
                {errors.endDate ? <em className="vpr-field-error">{errors.endDate}</em> : null}
              </label>
              <label>
                <span>{t('vendor.promo.usageLimit')}</span>
                <input
                  type="number"
                  min="0"
                  value={form.usageLimit}
                  onChange={(e) => patch({ usageLimit: Number(e.target.value) || 0 })}
                />
              </label>
            </div>
          </section>
        </div>

        <aside className="vpr-preview card">
          <h3>{t('vendor.promo.preview')}</h3>
          <p className="muted">{t('vendor.promo.previewHint')}</p>
          <div className="vpr-store-mock">
            <div className="vpr-store-hero" />
            <div className="vpr-store-offers" aria-label={t('store.offers')}>
              <span className="vpr-offer-pill">{live}</span>
              <span className="vpr-offer-pill muted-pill">+ {t('vendor.promo.moreOffers')}</span>
            </div>
            <div className="vpr-store-lines">
              <span />
              <span />
              <span />
            </div>
          </div>
          <label>
            <span>{t('vendor.promo.offerLabelEn')}</span>
            <input
              value={form.offerLabel}
              onChange={(e) => patch({ offerLabel: e.target.value })}
              placeholder={live}
            />
          </label>
          <label>
            <span>{t('vendor.promo.offerLabelAr')}</span>
            <input
              value={form.offerLabelAr}
              dir="rtl"
              onChange={(e) => patch({ offerLabelAr: e.target.value })}
            />
          </label>
        </aside>
      </div>

      {dirty ? (
        <div className="vpr-savebar">
          <span className="muted">{t('vendor.settings.unsaved')}</span>
          <button type="submit" className="btn btn-primary">
            {t('common.save')}
          </button>
        </div>
      ) : null}
    </form>
  )
}

export default VendorPromoEdit
