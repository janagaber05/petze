import { Link } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import { getProviderVerificationStatus } from '../data/providerAuth.js'
import '../vendor/VendorChrome.css'

function ProviderUnverifiedBanner() {
  const { t } = useLocale()
  const status = getProviderVerificationStatus()
  if (status === 'approved') return null

  const rejected = status === 'rejected'
  return (
    <div className={`vub${rejected ? ' rejected' : ''}`} role="status">
      <div>
        <strong>
          {rejected ? t('provider.verify.bannerRejected') : t('provider.verify.bannerPending')}
        </strong>
        <p className="muted">
          {rejected
            ? t('provider.verify.bannerRejectedText')
            : t('provider.verify.bannerPendingText')}
        </p>
      </div>
      <Link to="/provider/verification" className="btn btn-sm btn-secondary">
        {t('provider.verify.viewStatus')}
      </Link>
    </div>
  )
}

export default ProviderUnverifiedBanner
