import { useNavigate } from 'react-router-dom'
import { ChevronIcon, StarIcon } from '../components/Icons.jsx'
import PetzeLogo from '../components/PetzeLogo.jsx'
import SubHeader from '../components/SubHeader.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { resetDemoData } from '../data/demoPersist.js'
import { aboutLinks } from '../data/profile.js'
import './AboutPetze.css'
import './Profile.css'

function AboutPetze() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t } = useLocale()

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  return (
    <div className="about-page">
      <SubHeader
        title={t('profile.rows.about')}
        onBack={goBack}
      />

      <section className="about-hero card">
        <PetzeLogo size={72} />
        <p className="caption">{t('about.version', { version: aboutLinks.version })}</p>
        <p className="about-mission">{t('about.mission')}</p>
      </section>

      <section className="list-card card about-list">
        <button
          type="button"
          className="list-row"
          onClick={() => showToast(t('about.rateToast'))}
        >
          <span className="list-icon">
            <StarIcon />
          </span>
          <span className="list-label">{t('about.rate')}</span>
          <span className="list-chev" aria-hidden="true">
            <ChevronIcon />
          </span>
        </button>
        {aboutLinks.social.map((item) => (
          <a
            key={item.id}
            className="list-row"
            href={item.href}
            target="_blank"
            rel="noreferrer"
          >
            <span className="list-label">{t('about.follow', { name: item.label })}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </a>
        ))}
        <button
          type="button"
          className="list-row"
          onClick={() => showToast(t('about.licensesToast'))}
        >
          <span className="list-label">{t('about.licenses')}</span>
          <span className="list-chev" aria-hidden="true">
            <ChevronIcon />
          </span>
        </button>
        <button
          type="button"
          className="list-row"
          onClick={() => {
            showToast(t('demo.resetToast'))
            window.setTimeout(() => resetDemoData(), 350)
          }}
        >
          <span className="list-label">{t('demo.reset')}</span>
          <span className="list-chev" aria-hidden="true">
            <ChevronIcon />
          </span>
        </button>
      </section>
    </div>
  )
}

export default AboutPetze
