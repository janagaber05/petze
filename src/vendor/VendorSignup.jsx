import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  setSignupDraft,
  vendorCompleteSignup,
} from '../data/vendorAuth.js'
import { VENDOR_SIGNUP_DOCS, VENDOR_TYPES } from '../data/vendorTypes.js'
import { useLiveBackend } from '../lib/env.js'
import { uploadFile } from '../services/storage.service.js'
import VendorMiniMap from './VendorMiniMap.jsx'
import './VendorLogin.css'
import './VendorSignup.css'

function parseAreaOrder(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function VendorSignup() {
  const { t, tOr, locale, setLocale } = useLocale()
  const navigate = useNavigate()
  const live = useLiveBackend()
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState({
    businessType: '',
    businessName: '',
    businessNameAr: '',
    contactName: '',
    phone: '',
    email: '',
    password: '',
    area: 'Maadi',
    address: '',
    zones: [],
    docs: {},
  })
  const [submitting, setSubmitting] = useState(false)

  const areas = useMemo(() => parseAreaOrder(t('vendor.signup.areaOrder')), [t, locale])
  const requiredDocs = VENDOR_SIGNUP_DOCS[form.businessType] || VENDOR_SIGNUP_DOCS.store

  function patch(p) {
    setForm((f) => ({ ...f, ...p }))
    setErrors({})
  }

  function validateStep(s = step) {
    const next = {}
    if (s === 0 && !form.businessType) {
      next.type = t('vendor.signup.errors.type')
    }
    if (s === 1) {
      if (!form.businessName.trim()) next.businessName = t('vendor.signup.errors.businessNameEn')
      if (!form.businessNameAr.trim()) next.businessNameAr = t('vendor.signup.errors.businessNameAr')
      if (!String(form.phone || '').replace(/\D/g, '').length) {
        next.phone = t('vendor.signup.errors.phone')
      }
      if (!String(form.email || '').includes('@')) next.email = t('vendor.signup.errors.email') || 'Email required'
      if (String(form.password || '').length < 6) {
        next.password = t('vendor.signup.errors.password') || 'Password min 6 characters'
      }
    }
    if (s === 2 && (!form.zones || form.zones.length === 0)) {
      next.zones = t('vendor.signup.errors.zones')
    }
    if (s === 3) {
      const missing = requiredDocs.filter((id) => !form.docs[id])
      if (missing.length) next.docs = t('vendor.signup.errors.docs')
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function isStepValid(s = step) {
    if (s === 0) return Boolean(form.businessType)
    if (s === 1) {
      return (
        Boolean(form.businessName.trim()) &&
        Boolean(form.businessNameAr.trim()) &&
        Boolean(String(form.phone || '').replace(/\D/g, '').length) &&
        String(form.email || '').includes('@') &&
        String(form.password || '').length >= 6
      )
    }
    if (s === 2) return form.zones.length > 0
    if (s === 3) return requiredDocs.every((id) => form.docs[id])
    if (s === 4) {
      return (
        Boolean(form.businessType) &&
        Boolean(form.businessName.trim()) &&
        Boolean(form.businessNameAr.trim()) &&
        Boolean(String(form.phone || '').replace(/\D/g, '').length) &&
        String(form.email || '').includes('@') &&
        String(form.password || '').length >= 6 &&
        form.zones.length > 0 &&
        requiredDocs.every((id) => form.docs[id])
      )
    }
    return false
  }

  function next() {
    if (!validateStep(step)) return
    setSignupDraft(form)
    if (step < 4) setStep((s) => s + 1)
  }

  function back() {
    setErrors({})
    if (step === 0) navigate('/vendor/login')
    else setStep((s) => s - 1)
  }

  async function submit() {
    if (!validateStep(4) || !isStepValid(4) || submitting) return
    setSubmitting(true)
    try {
      const result = await vendorCompleteSignup(form)
      if (!result?.ok) {
        setErrors({ submit: result?.error || 'signup_failed' })
        return
      }
      navigate('/vendor/verification', { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  const continueEnabled = isStepValid(step)
  const submitEnabled = isStepValid(4)

  return (
    <div className="vendor-login vs-signup" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand">
        <PetzeLogo size={64} />
        <p>{t('vendor.signup.tagline')}</p>
      </section>
      <section className="vendor-login-panel">
        <div className="vendor-login-lang">
          <button type="button" className={locale === 'en' ? 'on' : undefined} onClick={() => setLocale('en')}>
            EN
          </button>
          <button type="button" className={locale === 'ar' ? 'on' : undefined} onClick={() => setLocale('ar')}>
            ع
          </button>
        </div>

        <div className="vendor-login-form vs-signup-form">
          <header>
            <h1>{t('vendor.signup.title')}</h1>
            <p className="muted">
              {t('vendor.signup.step', { n: step + 1, total: 5 })}
            </p>
          </header>

          <div className="vs-steps" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={i <= step ? 'on' : undefined} />
            ))}
          </div>

          {step === 0 ? (
            <div className="vs-types">
              {VENDOR_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={form.businessType === type ? 'on' : undefined}
                  onClick={() => patch({ businessType: type, docs: {} })}
                >
                  {t(`vendor.type.${type}`)}
                </button>
              ))}
              {errors.type ? <p className="vs-field-error">{errors.type}</p> : null}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="vs-fields">
              <label>
                <span>{t('vendor.signup.businessNameEn')}</span>
                <input
                  required
                  value={form.businessName}
                  onChange={(e) => patch({ businessName: e.target.value })}
                  aria-invalid={Boolean(errors.businessName)}
                />
                {errors.businessName ? <em className="vs-field-error">{errors.businessName}</em> : null}
              </label>
              <label>
                <span>{t('vendor.signup.businessNameAr')}</span>
                <input
                  required
                  dir="rtl"
                  value={form.businessNameAr}
                  onChange={(e) => patch({ businessNameAr: e.target.value })}
                  aria-invalid={Boolean(errors.businessNameAr)}
                />
                {errors.businessNameAr ? (
                  <em className="vs-field-error">{errors.businessNameAr}</em>
                ) : null}
              </label>
              <label>
                <span>{t('vendor.signup.contactName')}</span>
                <input
                  value={form.contactName}
                  onChange={(e) => patch({ contactName: e.target.value })}
                />
              </label>
              <label>
                <span>{t('vendor.signup.phone')}</span>
                <input
                  value={form.phone}
                  onChange={(e) => patch({ phone: e.target.value })}
                  aria-invalid={Boolean(errors.phone)}
                />
                {errors.phone ? <em className="vs-field-error">{errors.phone}</em> : null}
              </label>
              <label>
                <span>{t('vendor.signup.email')}</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => patch({ email: e.target.value })}
                  aria-invalid={Boolean(errors.email)}
                />
                {errors.email ? <em className="vs-field-error">{errors.email}</em> : null}
              </label>
              <label>
                <span>{t('vendor.signup.password') || 'Password'}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => patch({ password: e.target.value })}
                  aria-invalid={Boolean(errors.password)}
                />
                {errors.password ? <em className="vs-field-error">{errors.password}</em> : null}
              </label>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="vs-fields">
              <label>
                <span>{t('vendor.signup.address')}</span>
                <input value={form.address} onChange={(e) => patch({ address: e.target.value })} />
              </label>
              <span className="vs-label">{t('vendor.signup.zones')}</span>
              <div className="vs-chips">
                {areas.map((area) => {
                  const on = form.zones.includes(area)
                  return (
                    <button
                      key={area}
                      type="button"
                      className={on ? 'on' : undefined}
                      onClick={() =>
                        patch({
                          zones: on
                            ? form.zones.filter((a) => a !== area)
                            : [...form.zones, area],
                          area: on ? form.area : area,
                        })
                      }
                    >
                      {tOr(`vendor.signup.areas.${area}`, area)}
                    </button>
                  )
                })}
              </div>
              {errors.zones ? <p className="vs-field-error">{errors.zones}</p> : null}
              <VendorMiniMap order={{ customer: { area: form.area || areas[0] || 'Maadi' } }} label={t('common.viewMap')} />
            </div>
          ) : null}

          {step === 3 ? (
            <ul className="vs-docs">
              {requiredDocs.map((docId) => (
                <li key={docId}>
                  <strong>{t(`vendor.signup.docs.${docId}`)}</strong>
                  <label className="btn btn-sm btn-secondary">
                    {form.docs[docId] ? t('vendor.signup.uploaded') : t('vendor.signup.upload')}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      hidden
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (!file) return
                        if (live) {
                          try {
                            const uploaded = await uploadFile('verification_document', file)
                            patch({
                              docs: {
                                ...form.docs,
                                [docId]: uploaded.url || uploaded.key || file.name,
                              },
                            })
                          } catch {
                            patch({ docs: { ...form.docs, [docId]: file.name } })
                          }
                        } else {
                          patch({ docs: { ...form.docs, [docId]: file.name } })
                        }
                      }}
                    />
                  </label>
                  {form.docs[docId] ? <em className="muted">{form.docs[docId]}</em> : null}
                </li>
              ))}
              {errors.docs ? <li className="vs-field-error">{errors.docs}</li> : null}
            </ul>
          ) : null}

          {step === 4 ? (
            <div className="vs-review card">
              <p>
                <strong>{t('vendor.signup.businessNameEn')}:</strong> {form.businessName || '—'}
              </p>
              <p>
                <strong>{t('vendor.signup.businessNameAr')}:</strong>{' '}
                <bdi>{form.businessNameAr || '—'}</bdi>
              </p>
              <p>
                <strong>{t('vendor.typeLabel')}:</strong>{' '}
                {form.businessType ? t(`vendor.type.${form.businessType}`) : '—'}
              </p>
              <p>
                <strong>{t('vendor.signup.phone')}:</strong> {form.phone || '—'}
              </p>
              <p>
                <strong>{t('vendor.signup.zones')}:</strong>{' '}
                {form.zones.map((a) => tOr(`vendor.signup.areas.${a}`, a)).join(', ') || '—'}
              </p>
              <p className="muted">{t('vendor.signup.reviewNote')}</p>
              {errors.submit ? <p className="vs-field-error">{errors.submit}</p> : null}
            </div>
          ) : null}

          <div className="vs-actions">
            <button type="button" className="btn btn-ghost" onClick={back}>
              {t('common.back')}
            </button>
            {step < 4 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={next}
                disabled={!continueEnabled}
              >
                {t('common.continue')}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={submit}
                disabled={!submitEnabled || submitting}
              >
                {t('vendor.signup.submit')}
              </button>
            )}
          </div>

          <p className="vendor-login-apply">
            <Link to="/vendor/login">{t('vendor.signup.hasAccount')}</Link>
          </p>
        </div>
      </section>
    </div>
  )
}

export default VendorSignup
