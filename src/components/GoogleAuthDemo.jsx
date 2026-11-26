import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const demoAccounts = [
  {
    id: 'jana',
    name: 'Jana Hassan',
    email: 'jana.hassan@gmail.com',
    avatar: '/photos/avatar.jpg',
    phone: '01141120002',
  },
  {
    id: 'work',
    name: 'Jana Petze',
    email: 'jana@petze.app',
    avatar: '/photos/seller1.jpg',
    phone: '01098765432',
  },
]

function GoogleMark() {
  return (
    <svg className="gauth-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

export default function GoogleAuthDemo({ open, onClose, onComplete }) {
  const [step, setStep] = useState('accounts') // accounts | consent | loading
  const [account, setAccount] = useState(null)

  useEffect(() => {
    if (!open) {
      setStep('accounts')
      setAccount(null)
      return undefined
    }
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null

  function pickAccount(next) {
    setAccount(next)
    setStep('consent')
  }

  function confirm() {
    setStep('loading')
    window.setTimeout(() => {
      onComplete?.(account)
    }, 900)
  }

  return createPortal(
    <div className="gauth-root" role="presentation">
      <button type="button" className="gauth-backdrop" aria-label="Close" onClick={onClose} />
      <div className="gauth-dialog" role="dialog" aria-modal="true" aria-label="Sign in with Google">
        <div className="gauth-dialog-head">
          <GoogleMark />
          <span>Sign in with Google</span>
        </div>

        {step === 'accounts' ? (
          <>
            <h2 className="gauth-title">Choose an account</h2>
            <p className="gauth-sub">
              to continue to <strong>Petze</strong>
            </p>
            <div className="gauth-accounts">
              {demoAccounts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="gauth-account"
                  onClick={() => pickAccount(item)}
                >
                  <img src={item.avatar} alt="" />
                  <span>
                    <strong>{item.name}</strong>
                    <span>{item.email}</span>
                  </span>
                </button>
              ))}
              <button
                type="button"
                className="gauth-account other"
                onClick={() =>
                  pickAccount({
                    id: 'other',
                    name: 'New Google user',
                    email: 'new.user@gmail.com',
                    avatar: '',
                    phone: '01555555555',
                  })
                }
              >
                <span className="gauth-other-icon" aria-hidden="true">
                  +
                </span>
                <span>
                  <strong>Use another account</strong>
                </span>
              </button>
            </div>
            <p className="gauth-footnote">
              Before using this demo, you can review Petze&apos;s{' '}
              <span>Privacy Policy</span> and <span>Terms of Service</span>.
            </p>
          </>
        ) : null}

        {step === 'consent' && account ? (
          <>
            <h2 className="gauth-title">Petze wants to access your Google Account</h2>
            <div className="gauth-selected">
              {account.avatar ? (
                <img src={account.avatar} alt="" />
              ) : (
                <span className="gauth-other-icon">G</span>
              )}
              <div>
                <strong>{account.name}</strong>
                <span>{account.email}</span>
              </div>
            </div>
            <ul className="gauth-scopes">
              <li>See your personal info, including name and profile photo</li>
              <li>See your email address</li>
            </ul>
            <p className="gauth-footnote">
              By continuing, Google will share your name, email, and profile photo with Petze. Demo
              only — nothing is sent to Google.
            </p>
            <div className="gauth-actions">
              <button type="button" className="gauth-btn ghost" onClick={() => setStep('accounts')}>
                Cancel
              </button>
              <button type="button" className="gauth-btn primary" onClick={confirm}>
                Continue
              </button>
            </div>
          </>
        ) : null}

        {step === 'loading' ? (
          <div className="gauth-loading" aria-live="polite">
            <span className="gauth-spinner" aria-hidden="true" />
            <p>Signing you in…</p>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
