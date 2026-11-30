import { useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import {
  getResumeOnboardingPath,
  getAuthSession,
  isLoggedIn,
  isOnboardingDone,
  subscribeAuth,
} from '../data/auth.js'
import { useLiveBackend } from '../lib/env.js'
import { getAuthState, subscribeAuthState } from '../services/auth.service.js'

export default function RequireAuth({ children }) {
  const location = useLocation()
  useSyncExternalStore(subscribeAuth, getAuthSession, getAuthSession)
  const live = useLiveBackend()
  const auth = useSyncExternalStore(subscribeAuthState, getAuthState, getAuthState)
  const hydrated = !live || (auth.ready && auth.profileReady)

  if (!hydrated) {
    return (
      <div className="ob-page" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <p className="muted">Loading…</p>
      </div>
    )
  }

  if (live) {
    if (!auth.user) {
      return (
        <Navigate
          to="/auth/phone"
          replace
          state={{ from: `${location.pathname}${location.search}` }}
        />
      )
    }
  } else if (!isLoggedIn()) {
    return (
      <Navigate
        to="/auth/phone"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  if (!isOnboardingDone()) {
    return <Navigate to={getResumeOnboardingPath()} replace />
  }

  return children
}
