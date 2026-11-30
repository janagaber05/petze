import { useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import GoogleAuthDemo from '../components/GoogleAuthDemo.jsx'
import { BackIcon } from '../components/Icons.jsx'
import {
  completeProfile,
  getAuthDraft,
  getAuthSession,
  isOnboardingDone,
  isValidEgyptPhone,
  loginWithPhone,
  normalizeEgyptPhone,
  requestCustomerOtp,
  subscribeAuth,
  updateAuthDraft,
} from '../data/auth.js'
import './Onboarding.css'

function getDraftSnap() {
  return getAuthDraft()
}

function AuthPhone() {
  const navigate = useNavigate()
  const location = useLocation()
  const draft = useSyncExternalStore(subscribeAuth, getDraftSnap, getDraftSnap)
  const [phone, setPhone] = useState(draft.phoneLocal || '')
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState('')
  const [googleOpen, setGoogleOpen] = useState(false)
  const valid = isValidEgyptPhone(phone)
  const session = getAuthSession()
  const returnTo = location.state?.from

  if (session.loggedIn && isOnboardingDone()) {
    return <Navigate to={typeof returnTo === 'string' && returnTo ? returnTo : '/'} replace />
  }

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/welcome')
  }

  function onChange(value) {
    const cleaned = value.replace(/[^\d]/g, '').slice(0, 11)
    setPhone(cleaned)
    updateAuthDraft({ phoneLocal: cleaned })
  }

  async function sendCode() {
    if (!valid || loading) return
    setLoading(true)
    setToast('')
    const normalized = normalizeEgyptPhone(phone)
    updateAuthDraft({ phoneLocal: normalized })
    const result = await requestCustomerOtp(normalized)
    setLoading(false)
    if (!result.ok) {
      setToast(result.error || 'Could not send code')
      return
    }
    navigate('/auth/otp', { state: { from: returnTo } })
  }

  function socialContinue(provider) {
    if (provider === 'google') {
      setGoogleOpen(true)
      return
    }
    setLoading(true)
    setToast('')
    window.setTimeout(() => {
      const local = draft.phoneLocal || '01141120002'
      updateAuthDraft({ phoneLocal: local, social: provider })
      const next = loginWithPhone(local)
      setLoading(false)
      if (next.isExistingUser || next.onboardingDone) {
        navigate(typeof returnTo === 'string' && returnTo ? returnTo : '/', { replace: true })
        return
      }
      navigate('/auth/name', { replace: true, state: { from: returnTo } })
    }, 500)
  }

  function finishGoogle(account) {
    setGoogleOpen(false)
    const local = account?.phone || '01141120002'
    const [firstName, ...rest] = String(account?.name || 'Jana').split(' ')
    const lastName = rest.join(' ')
    updateAuthDraft({
      phoneLocal: local,
      social: 'google',
      firstName,
      lastName,
      email: account?.email || '',
      avatar: account?.avatar || '',
    })
    const next = loginWithPhone(local)
    completeProfile({
      firstName,
      lastName,
      email: account?.email || '',
      avatar: account?.avatar || '',
    })
    if (next.isExistingUser || next.onboardingDone) {
      navigate(typeof returnTo === 'string' && returnTo ? returnTo : '/', { replace: true })
      return
    }
    navigate('/auth/permissions', { replace: true, state: { from: returnTo } })
  }

  return (
    <div className="ob-page">
      {toast ? (
        <div className="ob-toast" role="alert">
          {toast}
          <button type="button" onClick={() => sendCode()}>
            Retry
          </button>
        </div>
      ) : null}

      <div className="ob-shell">
        <header className="ob-top">
          <button type="button" className="icon-button glass-btn ob-back" aria-label="Go back" onClick={goBack}>
            <BackIcon />
          </button>
          <p className="ob-brand" style={{ textAlign: 'center' }}>
            Petze
          </p>
          <span />
        </header>

        <div className="auth-hero-strip" aria-hidden="true">
          <img src="/photos/max.jpg" alt="" />
        </div>

        <div className="ob-grow">
          <p className="ob-eyebrow">Sign in</p>
          <h1>What&apos;s your number?</h1>
          <p className="ob-caption">We&apos;ll send a code to log in or create your account</p>

          <div className="phone-field">
            <span className="phone-prefix">
              <span className="phone-flag" aria-hidden="true">
                🇪🇬
              </span>
              +20
            </span>
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="1141120002"
              aria-label="Mobile number"
              value={phone.startsWith('0') ? phone.slice(1) : phone}
              onChange={(event) => {
                const next = event.target.value.replace(/\D/g, '')
                onChange(next.startsWith('1') ? `0${next}` : next)
              }}
            />
          </div>
        </div>
      </div>

      <div className="ob-dock">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!valid || loading}
          onClick={sendCode}
        >
          {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          Send code
        </button>

        <div className="auth-divider">or</div>

        <div className="auth-social">
          <button type="button" className="btn" disabled={loading} onClick={() => socialContinue('google')}>
            Continue with Google
          </button>
          <button type="button" className="btn" disabled={loading} onClick={() => socialContinue('apple')}>
            Continue with Apple
          </button>
        </div>

        <p className="auth-legal">
          By continuing you agree to <Link to="/profile/terms">Terms</Link> &amp;{' '}
          <Link to="/profile/terms">Privacy</Link>
        </p>
      </div>

      <GoogleAuthDemo
        open={googleOpen}
        onClose={() => setGoogleOpen(false)}
        onComplete={finishGoogle}
      />
    </div>
  )
}

export default AuthPhone
