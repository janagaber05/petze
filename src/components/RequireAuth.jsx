import { Navigate, useLocation } from 'react-router-dom'
import { getResumeOnboardingPath, isLoggedIn, isOnboardingDone } from '../data/auth.js'

export default function RequireAuth({ children }) {
  const location = useLocation()

  if (!isLoggedIn()) {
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
