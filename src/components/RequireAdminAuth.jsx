import { useEffect, useState, useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getAdminSession, isAdminLoggedIn, subscribeAdminAuth } from '../data/adminAuth.js'
import { useLiveBackend } from '../lib/env.js'
import { getAuthState, isAuthReady, subscribeAuthState } from '../services/auth.service.js'

function RequireAdminAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeAdminAuth, isAdminLoggedIn, isAdminLoggedIn)
  useSyncExternalStore(subscribeAdminAuth, getAdminSession, getAdminSession)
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
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  }

  if (live) {
    const { user, profile } = getAuthState()
    if (!user || !['admin', 'moderator'].includes(profile?.role)) {
      return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
    }
  }

  return children
}

export default RequireAdminAuth
