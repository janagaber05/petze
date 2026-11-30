import { useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getAdminSession, isAdminLoggedIn, subscribeAdminAuth } from '../data/adminAuth.js'
import { useLiveBackend } from '../lib/env.js'
import { getAuthState, subscribeAuthState } from '../services/auth.service.js'

function RequireAdminAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeAdminAuth, isAdminLoggedIn, isAdminLoggedIn)
  useSyncExternalStore(subscribeAdminAuth, getAdminSession, getAdminSession)
  const live = useLiveBackend()
  const auth = useSyncExternalStore(subscribeAuthState, getAuthState, getAuthState)
  const hydrated = !live || (auth.ready && auth.profileReady)

  if (!hydrated) {
    return (
      <div className="vendor-login" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <p className="muted">Loading…</p>
      </div>
    )
  }

  if (!loggedIn) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  }

  if (live) {
    const { user, profile } = auth
    if (!user || !['admin', 'moderator'].includes(profile?.role)) {
      return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
    }
  }

  return children
}

export default RequireAdminAuth
