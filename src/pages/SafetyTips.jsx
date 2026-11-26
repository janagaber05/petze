import { useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  HeartIcon,
  PinIcon,
  ShieldIcon,
  VerifiedIcon,
  WalletIcon,
} from '../components/Icons.jsx'
import {
  getAdminSettingsRevision,
  getPolicies,
  subscribeAdminSettings,
} from '../data/adminSettings.js'
import { safetyTips } from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './SafetyTips.css'

const icons = {
  pin: PinIcon,
  shield: ShieldIcon,
  heart: HeartIcon,
  verified: VerifiedIcon,
  wallet: WalletIcon,
}

function SafetyTips() {
  const navigate = useNavigate()
  const { t, locale } = useLocale()
  useSyncExternalStore(subscribeAdminSettings, getAdminSettingsRevision, getAdminSettingsRevision)
  const override = getPolicies()[locale === 'ar' ? 'safetyAr' : 'safetyEn']
  const tips = safetyTips.map((tip, i) => (i === 0 && override ? { ...tip, text: override } : tip))

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  return (
    <div className="safe-page">
      <SubHeader
        title={t('profile.rows.safety')}
        onBack={goBack}
      />

      <p className="caption safe-lead">
        {t('safety.lead')}
      </p>

      <div className="safe-list">
        {tips.map((tip) => {
          const Icon = icons[tip.icon] || ShieldIcon
          return (
            <article key={tip.id} className="card safe-card">
              <span className="safe-icon" aria-hidden="true">
                <Icon />
              </span>
              <div>
                <h2>{tip.title}</h2>
                <p className="caption">{tip.text}</p>
              </div>
            </article>
          )
        })}
      </div>

      <div className="safe-bar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigate('/profile/help')}
        >
          {t('safety.reportUser')}
        </button>
      </div>
    </div>
  )
}

export default SafetyTips
