import { useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import {
  getProviderSession,
  isProviderLoggedIn,
  subscribeProviderAuth,
} from '../data/providerAuth.js'

function RequireProviderAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(
    subscribeProviderAuth,
    isProviderLoggedIn,
    isProviderLoggedIn,
  )
  useSyncExternalStore(subscribeProviderAuth, getProviderSession, getProviderSession)

  if (!loggedIn) {
    return <Navigate to="/provider/login" replace state={{ from: location.pathname }} />
  }

  return children
}

export default RequireProviderAuth
