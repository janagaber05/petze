import { Link } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import { getVendorVerificationStatus } from '../data/vendorAuth.js'
import './VendorChrome.css'

function VendorUnverifiedBanner() {
  const { t } = useLocale()
  const status = getVendorVerificationStatus()
  if (status === 'approved') return null

  const rejected = status === 'rejected'
  return (
    <div className={`vub${rejected ? ' rejected' : ''}`} role="status">
      <div>
        <strong>
          {rejected ? t('vendor.verify.bannerRejected') : t('vendor.verify.bannerPending')}
        </strong>
        <p className="muted">
          {rejected ? t('vendor.verify.bannerRejectedText') : t('vendor.verify.bannerPendingText')}
        </p>
      </div>
      <Link to="/vendor/verification" className="btn btn-sm btn-secondary">
        {t('vendor.verify.viewStatus')}
      </Link>
    </div>
  )
}

export default VendorUnverifiedBanner
