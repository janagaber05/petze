import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAuthSession, markLanguageChosen } from '../data/auth.js'
import './Onboarding.css'

const options = [
  {
    id: 'en',
    label: 'English',
    native: 'English',
    sample: 'Find vets, food and lost pets near you',
  },
  {
    id: 'ar',
    label: 'العربية',
    native: 'Arabic',
    sample: 'اعثر على عيادات وطعام وحيوانات مفقودة بالقرب منك',
  },
]

function WelcomeLanguage() {
  const navigate = useNavigate()
  const { locale, setLocale, t } = useLocale()
  const [selected, setSelected] = useState(locale === 'ar' ? 'ar' : 'en')
  const [loading, setLoading] = useState(false)

  function choose(id) {
    setSelected(id)
    setLocale(id)
  }

  function continueNext() {
    setLoading(true)
    markLanguageChosen()
    window.setTimeout(() => {
      const session = getAuthSession()
      navigate(session.welcomeDone ? '/auth/phone' : '/welcome', { replace: true })
    }, 250)
  }

  return (
    <div className="ob-page lang-page">
      <div className="lang-shell">
        <p className="ob-brand">{t('common.appName')}</p>
        <header className="lang-header">
          <p className="ob-eyebrow">{t('welcome.firstStep')}</p>
          <h1>{t('welcome.chooseLanguage')}</h1>
          <p className="ob-caption">
            {t('welcome.changeLater')}
          </p>
        </header>

        <div className="lang-cards" role="radiogroup" aria-label={t('language.title')}>
          {options.map((option) => {
            const on = selected === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`lang-card${on ? ' on' : ''}`}
                onClick={() => choose(option.id)}
              >
                <span className="lang-card-badge" aria-hidden="true">
                  {option.id === 'ar' ? 'ع' : 'En'}
                </span>
                <span className="lang-card-copy" dir={option.id === 'ar' ? 'rtl' : 'ltr'}>
                  <strong>{option.label}</strong>
                  <span>{option.sample}</span>
                </span>
                <span className="lang-check" aria-hidden="true">
                  {on ? <CheckIcon /> : null}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="ob-dock">
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={continueNext}
        >
          {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          {t('common.continue')}
        </button>
      </div>
    </div>
  )
}

export default WelcomeLanguage
