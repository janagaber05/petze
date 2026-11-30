import { useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  isProviderLoggedIn,
  providerDemoAccount,
  providerLogin,
  providerRequestOtp,
  providerVerifyOtp,
  subscribeProviderAuth,
} from '../data/providerAuth.js'
import '../vendor/VendorLogin.css'

function ProviderLogin() {
  const { t, locale, setLocale } = useLocale()
  const navigate = useNavigate()
  const location = useLocation()
  const loggedIn = useSyncExternalStore(
    subscribeProviderAuth,
    isProviderLoggedIn,
    isProviderLoggedIn,
  )
  const [mode, setMode] = useState('password')
  const [identifier, setIdentifier] = useState(providerDemoAccount.email)
  const [password, setPassword] = useState(providerDemoAccount.password)
  const [otp, setOtp] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')

  if (loggedIn) {
    return <Navigate to={location.state?.from || '/provider'} replace />
  }

  async function onPasswordSubmit(e) {
    e.preventDefault()
    setError('')
    const result = await providerLogin({ identifier, password, remember })
    if (!result.ok) {
      setError(t('provider.login.invalid'))
      return
    }
    navigate(location.state?.from || '/provider', { replace: true })
  }

  async function onRequestOtp(e) {
    e.preventDefault()
    setError('')
    const result = await providerRequestOtp(identifier)
    if (!result.ok) {
      setError(t('provider.login.invalid'))
      return
    }
    if (result.skipped) {
      navigate(location.state?.from || '/provider', { replace: true })
      return
    }
    setHint(t('provider.login.otpSent', { code: result.demoCode }))
    setMode('otp-verify')
  }

  async function onVerifyOtp(e) {
    e.preventDefault()
    setError('')
    const result = await providerVerifyOtp({ code: otp, remember })
    if (!result.ok) {
      setError(t('provider.login.otpInvalid'))
      return
    }
    navigate(location.state?.from || '/provider', { replace: true })
  }

  return (
    <div className="vendor-login" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand">
        <PetzeLogo size={72} />
        <p>{t('provider.login.tagline')}</p>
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
            {t('provider.login.modePassword')}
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
            {t('provider.login.modeOtp')}
          </button>
        </div>

        {mode === 'password' ? (
          <form className="vendor-login-form" onSubmit={onPasswordSubmit}>
            <header>
              <h1>{t('provider.login.title')}</h1>
              <p className="muted">{t('provider.login.subtitle')}</p>
            </header>
            <label>
              {t('provider.login.identifier')}
              <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" />
            </label>
            <label>
              {t('provider.login.password')}
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            <label className="vendor-login-remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              {t('provider.login.remember')}
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('provider.login.submit')}
            </button>
          </form>
        ) : null}

        {mode === 'otp-request' ? (
          <form className="vendor-login-form" onSubmit={onRequestOtp}>
            <header>
              <h1>{t('provider.login.otpTitle')}</h1>
              <p className="muted">{t('provider.login.otpSubtitle')}</p>
            </header>
            <label>
              {t('provider.login.identifier')}
              <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('provider.login.sendOtp')}
            </button>
          </form>
        ) : null}

        {mode === 'otp-verify' ? (
          <form className="vendor-login-form" onSubmit={onVerifyOtp}>
            <header>
              <h1>{t('provider.login.otpEnter')}</h1>
              {hint ? <p className="muted">{hint}</p> : null}
            </header>
            <label>
              {t('provider.login.otpCode')}
              <input value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" />
            </label>
            {error ? <p className="vendor-login-error">{error}</p> : null}
            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('provider.login.verifyOtp')}
            </button>
            <button type="button" className="text-link" onClick={() => setMode('otp-request')}>
              {t('provider.login.resendOtp')}
            </button>
          </form>
        ) : null}

        <p className="vendor-login-apply">
          {t('provider.login.noAccount')}{' '}
          <Link to="/provider/signup">{t('provider.login.signup')}</Link>
        </p>
      </section>
    </div>
  )
}

export default ProviderLogin
