import { useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  isVendorLoggedIn,
  subscribeVendorAuth,
  vendorDemoAccount,
  vendorLogin,
  vendorRequestOtp,
  vendorVerifyOtp,
} from '../data/vendorAuth.js'
import './VendorLogin.css'

function VendorLogin() {
  const { t, locale, setLocale } = useLocale()
  const navigate = useNavigate()
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeVendorAuth, isVendorLoggedIn, isVendorLoggedIn)
  const [mode, setMode] = useState('password') // password | otp-request | otp-verify
  const [identifier, setIdentifier] = useState(vendorDemoAccount.email)
  const [password, setPassword] = useState(vendorDemoAccount.password)
  const [otp, setOtp] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')

  if (loggedIn) {
    const next = location.state?.from || '/vendor'
    return <Navigate to={next} replace />
  }

  async function onPasswordSubmit(e) {
    e.preventDefault()
    setError('')
    const result = await vendorLogin({ identifier, password, remember })
    if (!result.ok) {
      setError(t('vendor.login.invalid'))
      return
    }
    navigate(location.state?.from || '/vendor', { replace: true })
  }

  async function onRequestOtp(e) {
    e.preventDefault()
    setError('')
    const result = await vendorRequestOtp(identifier)
    if (!result.ok) {
      setError(t('vendor.login.invalid'))
      return
    }
    if (result.skipped) {
      navigate(location.state?.from || '/vendor', { replace: true })
      return
    }
    setHint(t('vendor.login.otpSent', { code: result.demoCode }))
    setMode('otp-verify')
  }

  async function onVerifyOtp(e) {
    e.preventDefault()
    setError('')
    const result = await vendorVerifyOtp({ code: otp, remember })
    if (!result.ok) {
      setError(t('vendor.login.otpInvalid'))
      return
    }
    navigate(location.state?.from || '/vendor', { replace: true })
  }

  return (
    <div className="vendor-login" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand" aria-label={t('common.appName')}>
        <PetzeLogo size={72} />
        <p>{t('vendor.login.tagline')}</p>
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

        <div className="vendor-login-modes">
          <button
            type="button"
            className={mode === 'password' ? 'on' : undefined}
            onClick={() => {
              setMode('password')
              setError('')
              setHint('')
            }}
          >
            {t('vendor.login.modePassword')}
          </button>
          <button
            type="button"
            className={mode !== 'password' ? 'on' : undefined}
            onClick={() => {
              setMode('otp-request')
              setError('')
              setHint('')
            }}
          >
            {t('vendor.login.modeOtp')}
          </button>
        </div>

        {mode === 'password' ? (
          <form className="vendor-login-form" onSubmit={onPasswordSubmit}>
            <header>
              <h1>{t('vendor.login.title')}</h1>
              <p className="muted">{t('vendor.login.subtitle')}</p>
            </header>

            <label className="vendor-field">
              <span>{t('vendor.login.identifier')}</span>
              <input
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value)
                  setError('')
                }}
                placeholder={t('vendor.login.identifierPlaceholder')}
                required
              />
            </label>

            <label className="vendor-field">
              <span>{t('vendor.login.password')}</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError('')
                }}
                required
              />
            </label>

            <div className="vendor-login-row">
              <label className="vendor-remember">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>{t('vendor.login.remember')}</span>
              </label>
              <Link to="/vendor/forgot" className="text-link">
                {t('vendor.login.forgot')}
              </Link>
            </div>

            {error ? <p className="vendor-login-error">{error}</p> : null}

            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('vendor.login.submit')}
            </button>

            <p className="vendor-login-apply">
              {t('vendor.login.notPartner')}{' '}
              <Link to="/vendor/signup">{t('vendor.login.apply')}</Link>
            </p>
          </form>
        ) : null}

        {mode === 'otp-request' ? (
          <form className="vendor-login-form" onSubmit={onRequestOtp}>
            <header>
              <h1>{t('vendor.login.otpTitle')}</h1>
              <p className="muted">{t('vendor.login.otpSubtitle')}</p>
            </header>
            <label className="vendor-field">
              <span>{t('vendor.login.identifier')}</span>
              <input
                type="text"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value)
                  setError('')
                }}
                required
              />
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('vendor.login.sendOtp')}
            </button>
            <p className="vendor-login-apply">
              <Link to="/vendor/signup">{t('vendor.login.apply')}</Link>
            </p>
          </form>
        ) : null}

        {mode === 'otp-verify' ? (
          <form className="vendor-login-form" onSubmit={onVerifyOtp}>
            <header>
              <h1>{t('vendor.login.otpEnter')}</h1>
              <p className="muted">{hint || t('vendor.login.otpSubtitle')}</p>
            </header>
            <label className="vendor-field">
              <span>{t('vendor.login.otpCode')}</span>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value)
                  setError('')
                }}
                placeholder="1234"
                required
              />
            </label>
            <label className="vendor-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>{t('vendor.login.remember')}</span>
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('vendor.login.verifyOtp')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setMode('otp-request')
                setOtp('')
              }}
            >
              {t('vendor.login.resendOtp')}
            </button>
          </form>
        ) : null}
      </section>
    </div>
  )
}

export default VendorLogin
