import { useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getVendorSession, isVendorLoggedIn, subscribeVendorAuth } from '../data/vendorAuth.js'

function RequireVendorAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeVendorAuth, isVendorLoggedIn, isVendorLoggedIn)
  useSyncExternalStore(subscribeVendorAuth, getVendorSession, getVendorSession)

  if (!loggedIn) {
    return <Navigate to="/vendor/login" replace state={{ from: location.pathname }} />
  }

  return children
}

export default RequireVendorAuth
