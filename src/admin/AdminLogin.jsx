import { useState, useSyncExternalStore } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  adminDemoAccount,
  adminLogin,
  adminRequestOtp,
  adminVerifyOtp,
  isAdminLoggedIn,
  subscribeAdminAuth,
} from '../data/adminAuth.js'
import '../vendor/VendorLogin.css'

function AdminLogin() {
  const { t, locale, setLocale } = useLocale()
  const navigate = useNavigate()
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeAdminAuth, isAdminLoggedIn, isAdminLoggedIn)
  const [step, setStep] = useState('password')
  const [email, setEmail] = useState(adminDemoAccount.email)
  const [password, setPassword] = useState(adminDemoAccount.password)
  const [otp, setOtp] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')

  if (loggedIn) {
    return <Navigate to={location.state?.from || '/admin'} replace />
  }

  async function onPassword(e) {
    e.preventDefault()
    setError('')
    const result = await adminLogin({ email, password, remember })
    if (!result.ok) {
      setError(t('admin.login.invalid'))
      return
    }
    // Live: email/password is enough; mock still does OTP step
    if (result.liveSignedIn) {
      navigate(location.state?.from || '/admin', { replace: true })
      return
    }
    const otpResult = adminRequestOtp(email)
    setHint(t('admin.login.otpSent', { code: otpResult.demoCode }))
    setStep('otp')
  }

  async function onOtp(e) {
    e.preventDefault()
    setError('')
    const result = await adminVerifyOtp({ code: otp, remember })
    if (!result.ok) {
      setError(t('admin.login.otpInvalid'))
      return
    }
    navigate(location.state?.from || '/admin', { replace: true })
  }

  return (
    <div className="vendor-login" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand" aria-label={t('common.appName')}>
        <PetzeLogo size={72} />
        <p>{t('admin.login.tagline')}</p>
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

        {step === 'password' ? (
          <form className="vendor-login-form" onSubmit={onPassword}>
            <header>
              <h1>{t('admin.login.title')}</h1>
              <p className="muted">{t('admin.login.subtitle')}</p>
            </header>
            <label className="vendor-field">
              <span>{t('admin.login.email')}</span>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError('')
                }}
              />
            </label>
            <label className="vendor-field">
              <span>{t('admin.login.password')}</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError('')
                }}
              />
            </label>
            <label className="vendor-check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>{t('admin.login.remember')}</span>
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary">
              {t('admin.login.continue')}
            </button>
            <p className="muted vendor-login-demo">
              {t('admin.login.demoHint', { email: adminDemoAccount.email, password: adminDemoAccount.password })}
            </p>
          </form>
        ) : (
          <form className="vendor-login-form" onSubmit={onOtp}>
            <header>
              <h1>{t('admin.login.otpTitle')}</h1>
              <p className="muted">{t('admin.login.otpSubtitle')}</p>
            </header>
            {hint ? <p className="vendor-login-hint">{hint}</p> : null}
            <label className="vendor-field">
              <span>{t('admin.login.otp')}</span>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value)
                  setError('')
                }}
              />
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary">
              {t('admin.login.verify')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setStep('password')
                setError('')
                setHint('')
              }}
            >
              {t('admin.login.back')}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}

export default AdminLogin
