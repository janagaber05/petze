import { useEffect, useState, useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import {
  getProviderSession,
  isProviderLoggedIn,
  subscribeProviderAuth,
} from '../data/providerAuth.js'
import { useLiveBackend } from '../lib/env.js'
import { getAuthState, isAuthReady, subscribeAuthState } from '../services/auth.service.js'

function RequireProviderAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(
    subscribeProviderAuth,
    isProviderLoggedIn,
    isProviderLoggedIn,
  )
  const session = useSyncExternalStore(
    subscribeProviderAuth,
    getProviderSession,
    getProviderSession,
  )
  const live = useLiveBackend()
  const [ready, setReady] = useState(!live)

  useEffect(() => {
    if (!live) {
      setReady(true)
      return undefined
    }
    const unsub = subscribeAuthState(() => {
      if (isAuthReady()) setReady(true)
    })
    if (isAuthReady()) setReady(true)
    return unsub
  }, [live])

  if (!ready) {
    return (
      <div className="vendor-login" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <p className="muted">Loading…</p>
      </div>
    )
  }

  if (!loggedIn) {
    return <Navigate to="/provider/login" replace state={{ from: location.pathname }} />
  }

  if (live) {
    const { user, profile } = getAuthState()
    if (!user) {
      return <Navigate to="/provider/login" replace state={{ from: location.pathname }} />
    }
    const roleOk = profile?.role === 'service_provider'
    const pending =
      session.verificationStatus === 'pending' ||
      session.verificationStatus === 'rejected' ||
      profile?.requested_role === 'service_provider'
    const hasMembership = Array.isArray(session.providerIds) && session.providerIds.length > 0
    if (roleOk && !hasMembership && !pending) {
      return <Navigate to="/provider/login" replace state={{ from: location.pathname }} />
    }
    if (!roleOk && !pending) {
      return <Navigate to="/provider/login" replace state={{ from: location.pathname }} />
    }
  }

  return children
}

export default RequireProviderAuth
