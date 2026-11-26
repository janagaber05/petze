import { useNavigate } from 'react-router-dom'
import { CheckIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import SubHeader from '../components/SubHeader.jsx'
import './Language.css'

const options = [
  {
    id: 'en',
    label: 'English',
    sample: 'Find vets, food and lost pets near you',
  },
  {
    id: 'ar',
    label: 'العربية',
    sample: 'اعثر على عيادات وطعام وحيوانات مفقودة بالقرب منك',
  },
]

function Language() {
  const navigate = useNavigate()
  const { locale, setLocale, t } = useLocale()

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile/settings')
  }

  return (
    <div className="lang-set-page">
      <SubHeader
        title={t('language.title')}
        onBack={goBack}
      />

      <p className="caption lang-set-lead">{t('language.lead')}</p>

      <div className="lang-set-cards" role="radiogroup" aria-label={t('language.title')}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={locale === option.id}
            className={`lang-set-card${locale === option.id ? ' on' : ''}`}
            onClick={() => setLocale(option.id)}
          >
            <span className="lang-set-copy" dir={option.id === 'ar' ? 'rtl' : 'ltr'}>
              <strong>{option.label}</strong>
              <span>{option.sample}</span>
            </span>
            <span className="lang-set-check" aria-hidden="true">
              <CheckIcon />
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default Language
