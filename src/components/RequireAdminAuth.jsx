import { useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getAdminSession, isAdminLoggedIn, subscribeAdminAuth } from '../data/adminAuth.js'

function RequireAdminAuth({ children }) {
  const location = useLocation()
  const loggedIn = useSyncExternalStore(subscribeAdminAuth, isAdminLoggedIn, isAdminLoggedIn)
  useSyncExternalStore(subscribeAdminAuth, getAdminSession, getAdminSession)

  if (!loggedIn) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  }

  return children
}

export default RequireAdminAuth
