import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { markWelcomeDone, onboardingSlides } from '../data/auth.js'
import './Onboarding.css'

function WelcomeOnboarding() {
  const navigate = useNavigate()
  const trackRef = useRef(null)
  const [index, setIndex] = useState(0)
  const last = index >= onboardingSlides.length - 1

  function onScroll() {
    const node = trackRef.current
    if (!node) return
    const width = node.clientWidth || 1
    setIndex(Math.round(node.scrollLeft / width))
  }

  function goNext() {
    if (last) {
      markWelcomeDone()
      navigate('/auth/phone')
      return
    }
    const node = trackRef.current
    if (!node) return
    node.scrollTo({ left: (index + 1) * node.clientWidth, behavior: 'smooth' })
  }

  function skip() {
    markWelcomeDone()
    navigate('/auth/phone')
  }

  return (
    <div className="ob-page welcome-page">
      <button type="button" className="btn btn-sm welcome-skip" onClick={skip}>
        Skip
      </button>

      <div className="welcome-track" ref={trackRef} onScroll={onScroll}>
        {onboardingSlides.map((slide) => (
          <article key={slide.id} className="welcome-slide">
            <img src={slide.photo} alt="" className="welcome-photo" />
            <span className="welcome-scrim" aria-hidden="true" />
            <div className="welcome-copy">
              <p className="ob-brand">Petze</p>
              <h1>{slide.title}</h1>
              <p className="ob-caption">{slide.caption}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="welcome-footer">
        <div className="welcome-dots" aria-hidden="true">
          {onboardingSlides.map((slide, i) => (
            <span key={slide.id} className={i === index ? 'on' : ''} />
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={goNext}>
          {last ? 'Get started' : 'Next'}
        </button>
      </div>
    </div>
  )
}

export default WelcomeOnboarding
