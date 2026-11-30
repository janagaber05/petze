import { useState, useSyncExternalStore } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { BackIcon, CameraIcon, PersonIcon } from '../components/Icons.jsx'
import {
  completeProfile,
  getAuthDraft,
  getAuthSession,
  isLoggedIn,
  isOnboardingDone,
  subscribeAuth,
  updateAuthDraft,
} from '../data/auth.js'
import './Onboarding.css'

function getDraftSnap() {
  return getAuthDraft()
}

function AuthName() {
  const navigate = useNavigate()
  const draft = useSyncExternalStore(subscribeAuth, getDraftSnap, getDraftSnap)
  const session = getAuthSession()
  const [firstName, setFirstName] = useState(draft.firstName || session.firstName || '')
  const [lastName, setLastName] = useState(draft.lastName || session.lastName || '')
  const [email, setEmail] = useState(draft.email || session.email || '')
  const [avatar, setAvatar] = useState(draft.avatar || session.avatar || '')
  const [loading, setLoading] = useState(false)

  if (!isLoggedIn()) return <Navigate to="/auth/phone" replace />
  if (isOnboardingDone()) return <Navigate to="/" replace />

  async function continueNext() {
    if (!firstName.trim() || loading) return
    setLoading(true)
    const profile = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      avatar,
    }
    updateAuthDraft(profile)
    try {
      await completeProfile(profile)
      navigate('/auth/permissions')
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="ob-page">
      <div className="ob-shell">
        <header className="ob-top">
          <button
            type="button"
            className="icon-button glass-btn ob-back"
            aria-label="Go back"
            onClick={() => navigate('/auth/otp')}
          >
            <BackIcon />
          </button>
          <p className="ob-brand" style={{ textAlign: 'center' }}>
            Petze
          </p>
          <span />
        </header>

        <div className="ob-grow">
          <p className="ob-eyebrow">Your profile</p>
          <h1>What should we call you?</h1>
          <p className="ob-caption">This is how pets, vets, and sellers will see you</p>

          <button
            type="button"
            className="name-avatar"
            aria-label="Add profile photo"
            onClick={() => setAvatar(avatar ? '' : '/photos/avatar.jpg')}
          >
            <span className="name-avatar-circle">
              {avatar ? <img src={avatar} alt="" /> : <PersonIcon />}
            </span>
            <span>
              <CameraIcon /> {avatar ? 'Change photo' : 'Add photo'}
            </span>
          </button>

          <div className="auth-fields">
            <div className="auth-field-row">
              <label className="auth-field">
                <span className="caption">First name</span>
                <input
                  value={firstName}
                  onChange={(event) => {
                    setFirstName(event.target.value)
                    updateAuthDraft({ firstName: event.target.value })
                  }}
                  placeholder="Jana"
                  autoComplete="given-name"
                />
              </label>
              <label className="auth-field">
                <span className="caption">Last name</span>
                <input
                  value={lastName}
                  onChange={(event) => {
                    setLastName(event.target.value)
                    updateAuthDraft({ lastName: event.target.value })
                  }}
                  placeholder="Hassan"
                  autoComplete="family-name"
                />
              </label>
            </div>
            <label className="auth-field">
              <span className="caption">Email (optional)</span>
              <input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  updateAuthDraft({ email: event.target.value })
                }}
                placeholder="you@email.com"
                autoComplete="email"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="ob-dock">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!firstName.trim() || loading}
          onClick={continueNext}
        >
          {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          Continue
        </button>
      </div>
    </div>
  )
}

export default AuthName
