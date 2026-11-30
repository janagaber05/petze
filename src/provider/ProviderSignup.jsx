import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { providerCompleteSignup, setProviderSignupDraft } from '../data/providerAuth.js'
import {
  PROVIDER_TYPES,
  SIGNUP_DOCS,
  SIGNUP_DOC_OPTIONAL,
  requiredSignupDocs,
} from '../data/providerTypes.js'
import VendorMiniMap from '../vendor/VendorMiniMap.jsx'
import '../vendor/VendorLogin.css'
import '../vendor/VendorSignup.css'

function ProviderSignup() {
  const { t, locale, setLocale } = useLocale()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState({
    providerType: 'vet',
    businessName: '',
    contactName: '',
    phone: '',
    email: '',
    password: '',
    area: 'Maadi',
    address: '',
    docs: {},
  })
  const [submitting, setSubmitting] = useState(false)

  function patch(p) {
    setForm((f) => ({ ...f, ...p }))
    setErrors({})
  }

  const docs = SIGNUP_DOCS[form.providerType] || []
  const requiredDocs = requiredSignupDocs(form.providerType)

  function validateStep(s = step) {
    const next = {}
    if (s === 0 && !form.providerType) next.type = t('provider.signup.errors.type')
    if (s === 1) {
      if (!form.businessName.trim()) next.businessName = t('provider.signup.errors.businessName')
      if (!form.contactName.trim()) next.contactName = t('provider.signup.errors.contactName')
      if (!String(form.phone || '').replace(/\D/g, '').length) {
        next.phone = t('provider.signup.errors.phone')
      }
      if (!String(form.email || '').includes('@')) next.email = t('provider.signup.errors.email') || 'Email required'
      if (String(form.password || '').length < 6) {
        next.password = t('provider.signup.errors.password') || 'Password min 6 characters'
      }
    }
    if (s === 2) {
      if (!form.address.trim()) next.address = t('provider.signup.errors.address')
      if (!form.area.trim()) next.area = t('provider.signup.errors.area')
    }
    if (s === 3) {
      const missing = requiredDocs.filter((id) => !form.docs[id])
      if (missing.length) next.docs = t('provider.signup.errors.docs')
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function isStepValid(s = step) {
    if (s === 0) return Boolean(form.providerType)
    if (s === 1) {
      return (
        Boolean(form.businessName.trim()) &&
        Boolean(form.contactName.trim()) &&
        Boolean(String(form.phone || '').replace(/\D/g, '').length) &&
        String(form.email || '').includes('@') &&
        String(form.password || '').length >= 6
      )
    }
    if (s === 2) return Boolean(form.address.trim()) && Boolean(form.area.trim())
    if (s === 3) return requiredDocs.every((id) => form.docs[id])
    if (s === 4) {
      return (
        Boolean(form.providerType) &&
        Boolean(form.businessName.trim()) &&
        Boolean(form.contactName.trim()) &&
        Boolean(String(form.phone || '').replace(/\D/g, '').length) &&
        String(form.email || '').includes('@') &&
        String(form.password || '').length >= 6 &&
        Boolean(form.address.trim()) &&
        requiredDocs.every((id) => form.docs[id])
      )
    }
    return false
  }

  function next() {
    if (!validateStep(step)) return
    setProviderSignupDraft(form)
    if (step < 4) setStep((s) => s + 1)
  }

  function back() {
    setErrors({})
    if (step === 0) navigate('/provider/login')
    else setStep((s) => s - 1)
  }

  async function submit() {
    if (!validateStep(4) || !isStepValid(4) || submitting) return
    setSubmitting(true)
    try {
      const result = await providerCompleteSignup(form)
      if (!result?.ok) {
        setErrors({ submit: result?.error || 'signup_failed' })
        return
      }
      navigate('/provider/verification', { replace: true })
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
        <p>{t('provider.signup.tagline')}</p>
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
            <h1>{t('provider.signup.title')}</h1>
            <p className="muted">{t('provider.signup.step', { n: step + 1, total: 5 })}</p>
          </header>

          {step === 0 ? (
            <>
              <div className="vs-types" role="radiogroup">
                {PROVIDER_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={form.providerType === type ? 'on' : undefined}
                    onClick={() => patch({ providerType: type, docs: {} })}
                  >
                    {t(`provider.type.${type}`)}
                  </button>
                ))}
              </div>
              {errors.type ? <p className="vs-error">{errors.type}</p> : null}
            </>
          ) : null}

          {step === 1 ? (
            <>
              <label>
                {t('provider.signup.businessName')}
                <input value={form.businessName} onChange={(e) => patch({ businessName: e.target.value })} />
                {errors.businessName ? <span className="vs-error">{errors.businessName}</span> : null}
              </label>
              <label>
                {t('provider.signup.contactName')}
                <input value={form.contactName} onChange={(e) => patch({ contactName: e.target.value })} />
                {errors.contactName ? <span className="vs-error">{errors.contactName}</span> : null}
              </label>
              <label>
                {t('provider.signup.phone')}
                <input value={form.phone} onChange={(e) => patch({ phone: e.target.value })} />
                {errors.phone ? <span className="vs-error">{errors.phone}</span> : null}
              </label>
              <label>
                {t('provider.signup.email')}
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => patch({ email: e.target.value })}
                  aria-invalid={Boolean(errors.email)}
                />
                {errors.email ? <em className="vs-field-error">{errors.email}</em> : null}
              </label>
              <label>
                <span>{t('provider.signup.password') || 'Password'}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => patch({ password: e.target.value })}
                  aria-invalid={Boolean(errors.password)}
                />
                {errors.password ? <em className="vs-field-error">{errors.password}</em> : null}
              </label>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <label>
                {t('provider.signup.address')}
                <input value={form.address} onChange={(e) => patch({ address: e.target.value })} />
                {errors.address ? <span className="vs-error">{errors.address}</span> : null}
              </label>
              <label>
                {t('provider.signup.area')}
                <select value={form.area} onChange={(e) => patch({ area: e.target.value })}>
                  {['Maadi', 'Zamalek', 'New Cairo', 'Dokki', 'Heliopolis'].map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                {errors.area ? <span className="vs-error">{errors.area}</span> : null}
              </label>
              <VendorMiniMap order={{ lat: 29.9602, lng: 31.2569, customer: { area: form.area } }} />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <ul className="vs-docs">
                {docs.map((docId) => {
                  const optional = SIGNUP_DOC_OPTIONAL.has(docId)
                  return (
                    <li key={docId}>
                      <span>
                        {t(`provider.signup.docs.${docId}`)}
                        {optional ? (
                          <em className="muted"> ({t('provider.signup.optional')})</em>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() =>
                          patch({
                            docs: {
                              ...form.docs,
                              [docId]: form.docs[docId] ? null : `${docId}.jpg`,
                            },
                          })
                        }
                      >
                        {form.docs[docId] ? t('provider.signup.uploaded') : t('provider.signup.upload')}
                      </button>
                    </li>
                  )
                })}
              </ul>
              {errors.docs ? <p className="vs-error">{errors.docs}</p> : null}
            </>
          ) : null}

          {step === 4 ? (
            <div className="vs-review">
              <p>
                <strong>{t(`provider.type.${form.providerType}`)}</strong> · {form.businessName}
              </p>
              <p className="muted">
                {form.contactName} · {form.phone}
              </p>
              <p className="muted">
                {form.address}, {form.area}
              </p>
              <p className="muted">{t('provider.signup.reviewNote')}</p>
              {errors.submit ? <p className="vs-error">{errors.submit}</p> : null}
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
                {t('common.next')}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={submit}
                disabled={!submitEnabled || submitting}
              >
                {t('provider.signup.submit')}
              </button>
            )}
          </div>

          <p className="vendor-login-apply">
            <Link to="/provider/login">{t('provider.signup.hasAccount')}</Link>
          </p>
        </div>
      </section>
    </div>
  )
}

export default ProviderSignup
