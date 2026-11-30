import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BackIcon } from '../components/Icons.jsx'
import {
  getAuthDraft,
  getAuthSession,
  isOnboardingDone,
  maskPhoneDisplay,
  requestCustomerOtp,
  subscribeAuth,
  updateAuthDraft,
  verifyCustomerOtp,
} from '../data/auth.js'
import './Onboarding.css'

const RESEND_SECONDS = 45

function getDraftSnap() {
  return getAuthDraft()
}

function AuthOtp() {
  const navigate = useNavigate()
  const location = useLocation()
  const draft = useSyncExternalStore(subscribeAuth, getDraftSnap, getDraftSnap)
  const phone = draft.phoneLocal
  const [digits, setDigits] = useState(() => Array(6).fill(''))
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [seconds, setSeconds] = useState(RESEND_SECONDS)
  const inputsRef = useRef([])
  const submitting = useRef(false)
  const returnTo = location.state?.from
  const session = getAuthSession()

  useEffect(() => {
    if (!phone) return undefined
    const timer = window.setInterval(() => {
      setSeconds((value) => (value > 0 ? value - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [phone])

  if (!phone) return <Navigate to="/auth/phone" replace />
  if (session.loggedIn && isOnboardingDone()) {
    return <Navigate to={typeof returnTo === 'string' && returnTo ? returnTo : '/'} replace />
  }

  function codeValue(nextDigits = digits) {
    return nextDigits.join('')
  }

  function focusAt(index) {
    inputsRef.current[index]?.focus()
  }

  async function submitCode(code) {
    if (submitting.current || code.length < 6) return
    submitting.current = true
    setLoading(true)
    setError(false)
    const result = await verifyCustomerOtp(phone, code)
    if (!result.ok) {
      setError(true)
      setLoading(false)
      submitting.current = false
      return
    }
    updateAuthDraft({ otp: code })
    setLoading(false)
    submitting.current = false
    const next = result.session
    if (next.isExistingUser || next.onboardingDone) {
      navigate(typeof returnTo === 'string' && returnTo.startsWith('/') ? returnTo : '/', {
        replace: true,
      })
      return
    }
    navigate('/auth/name', { replace: true, state: { from: returnTo } })
  }

  function updateDigit(index, raw) {
    const char = raw.replace(/\D/g, '').slice(-1)
    const next = [...digits]
    next[index] = char
    setDigits(next)
    setError(false)
    if (char && index < 5) focusAt(index + 1)
    if (next.every(Boolean)) submitCode(next.join(''))
  }

  function onKeyDown(index, event) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      focusAt(index - 1)
    }
  }

  function onPaste(event) {
    event.preventDefault()
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    const next = Array(6)
      .fill('')
      .map((_, i) => pasted[i] || '')
    setDigits(next)
    setError(false)
    focusAt(Math.min(pasted.length, 5))
    if (pasted.length === 6) submitCode(pasted)
  }

  async function resend() {
    if (seconds > 0) return
    setSeconds(RESEND_SECONDS)
    setDigits(Array(6).fill(''))
    setError(false)
    focusAt(0)
    await requestCustomerOtp(phone)
  }

  return (
    <div className="ob-page">
      <div className="ob-shell">
        <header className="ob-top">
          <button
            type="button"
            className="icon-button glass-btn ob-back"
            aria-label="Go back"
            onClick={() => navigate('/auth/phone', { state: { from: returnTo } })}
          >
            <BackIcon />
          </button>
          <p className="ob-brand" style={{ textAlign: 'center' }}>
            Petze
          </p>
          <span />
        </header>

        <div className="ob-grow">
          <p className="ob-eyebrow">Verification</p>
          <h1>Enter the code</h1>
          <p className="ob-caption">
            Sent to {maskPhoneDisplay(phone)} ·{' '}
            <button
              type="button"
              className="otp-edit"
              onClick={() => navigate('/auth/phone', { state: { from: returnTo } })}
            >
              Edit
            </button>
          </p>

          <div className={`otp-row${error ? ' error' : ''}`} onPaste={onPaste}>
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(node) => {
                  inputsRef.current[index] = node
                }}
                className="otp-box"
                inputMode="numeric"
                autoComplete={index === 0 ? 'one-time-code' : 'off'}
                maxLength={1}
                aria-label={`Digit ${index + 1}`}
                value={digit}
                disabled={loading}
                onChange={(event) => updateDigit(index, event.target.value)}
                onKeyDown={(event) => onKeyDown(index, event)}
              />
            ))}
          </div>

          {error ? <p className="otp-error">Wrong code, try again</p> : null}

          <div className="otp-resend">
            {seconds > 0 ? (
              <span>Resend in 0:{String(seconds).padStart(2, '0')}</span>
            ) : (
              <button type="button" onClick={resend}>
                Resend code
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="ob-dock">
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading || codeValue().length < 6}
          onClick={() => submitCode(codeValue())}
        >
          {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          {loading ? 'Verifying' : 'Continue'}
        </button>
      </div>
    </div>
  )
}

export default AuthOtp
