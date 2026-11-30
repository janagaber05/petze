import { useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getVendorSession, isVendorLoggedIn, subscribeVendorAuth } from '../data/vendorAuth.js'
import { useLiveBackend } from '../lib/env.js'
import { getAuthState, subscribeAuthState } from '../services/auth.service.js'

function RequireVendorAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeVendorAuth, isVendorLoggedIn, isVendorLoggedIn)
  const session = useSyncExternalStore(subscribeVendorAuth, getVendorSession, getVendorSession)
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
    return <Navigate to="/vendor/login" replace state={{ from: location.pathname }} />
  }

  if (live) {
    const { user, profile } = auth
    if (!user) {
      return <Navigate to="/vendor/login" replace state={{ from: location.pathname }} />
    }
    const roleOk = profile?.role === 'vendor'
    const pending =
      session.verificationStatus === 'pending' ||
      session.verificationStatus === 'rejected' ||
      profile?.requested_role === 'vendor'
    const hasMembership = Array.isArray(session.storeIds) && session.storeIds.length > 0
    // Approved vendors need membership; applicants may access with pending verification
    if (roleOk && !hasMembership && !pending) {
      return <Navigate to="/vendor/login" replace state={{ from: location.pathname }} />
    }
    if (!roleOk && !pending) {
      return <Navigate to="/vendor/login" replace state={{ from: location.pathname }} />
    }
  }

  return children
}

export default RequireVendorAuth
