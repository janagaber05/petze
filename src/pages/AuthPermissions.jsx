import { useState, useSyncExternalStore } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { BackIcon, BellIcon, PinIcon } from '../components/Icons.jsx'
import {
  completePermissions,
  getAuthDraft,
  isLoggedIn,
  isOnboardingDone,
  subscribeAuth,
  updateAuthDraft,
} from '../data/auth.js'
import './Onboarding.css'

function getDraftSnap() {
  return getAuthDraft()
}

function AuthPermissions() {
  const navigate = useNavigate()
  const draft = useSyncExternalStore(subscribeAuth, getDraftSnap, getDraftSnap)
  const [locationOn, setLocationOn] = useState(Boolean(draft.locationAllowed))
  const [notificationsOn, setNotificationsOn] = useState(Boolean(draft.notificationsAllowed))
  const [loading, setLoading] = useState(false)

  if (!isLoggedIn()) return <Navigate to="/auth/phone" replace />
  if (isOnboardingDone()) return <Navigate to="/" replace />

  async function finish(skip = false) {
    setLoading(true)
    const locationAllowed = skip ? false : locationOn
    const notificationsAllowed = skip ? false : notificationsOn
    updateAuthDraft({
      locationAllowed,
      notificationsAllowed,
      permissionsSeen: true,
    })
    try {
      await completePermissions({ locationAllowed, notificationsAllowed })
      navigate('/pets/new?onboarding=1')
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
            onClick={() => navigate('/auth/name')}
          >
            <BackIcon />
          </button>
          <p className="ob-brand" style={{ textAlign: 'center' }}>
            Petze
          </p>
          <span />
        </header>

        <div className="auth-hero-strip" aria-hidden="true">
          <img src="/photos/vet-hana.jpg" alt="" />
        </div>

        <div className="ob-grow">
          <p className="ob-eyebrow">Almost done</p>
          <h1>Stay in the loop</h1>
          <p className="ob-caption">Turn these on so Petze can help when it matters</p>

          <div className="perm-cards">
            <article className="perm-card">
              <span className="perm-icon" aria-hidden="true">
                <PinIcon />
              </span>
              <div className="perm-copy">
                <strong>Location</strong>
                <p>Find vets, stores and lost pets near you</p>
              </div>
              <button
                type="button"
                className={`toggle${locationOn ? ' on' : ''}`}
                aria-pressed={locationOn}
                aria-label="Allow location"
                onClick={() => {
                  setLocationOn((value) => {
                    updateAuthDraft({ locationAllowed: !value })
                    return !value
                  })
                }}
              >
                <span className="toggle-knob" />
              </button>
            </article>

            <article className="perm-card">
              <span className="perm-icon" aria-hidden="true">
                <BellIcon />
              </span>
              <div className="perm-copy">
                <strong>Notifications</strong>
                <p>Order updates, vaccine reminders, lost pet alerts</p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${notificationsOn ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setNotificationsOn((value) => {
                    const next = !value
                    updateAuthDraft({ notificationsAllowed: next })
                    return next
                  })
                }}
              >
                {notificationsOn ? 'Allowed' : 'Allow'}
              </button>
            </article>
          </div>
        </div>
      </div>

      <div className="ob-dock">
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={() => finish(false)}
        >
          {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          Continue
        </button>
        <button type="button" className="btn btn-ghost" disabled={loading} onClick={() => finish(true)}>
          Not now
        </button>
      </div>
    </div>
  )
}

export default AuthPermissions
