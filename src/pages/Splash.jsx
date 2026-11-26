import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { getSplashNextPath } from '../data/auth.js'
import './Onboarding.css'

function Splash() {
  const navigate = useNavigate()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      navigate(getSplashNextPath(), { replace: true })
    }, 1600)
    return () => window.clearTimeout(timer)
  }, [navigate])

  return (
    <div className="splash" aria-label="Petze">
      <img className="splash-photo" src="/photos/feature-pup.jpg" alt="" />
      <span className="splash-scrim" aria-hidden="true" />
      <div className="splash-brand">
        <PetzeLogo size={72} className="splash-petze-logo" />
        <p className="splash-tag">Everything your pet needs</p>
      </div>
    </div>
  )
}

export default Splash
