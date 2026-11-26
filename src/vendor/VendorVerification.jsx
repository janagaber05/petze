import { useSyncExternalStore } from 'react'
import { Link, Navigate } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getVendorSession,
  getVendorVerificationStatus,
  isVendorLoggedIn,
  subscribeVendorAuth,
  vendorMarkRejected,
  vendorResubmitVerification,
  setVendorVerificationStatus,
} from '../data/vendorAuth.js'
import './VendorLogin.css'
import './VendorVerification.css'

function VendorVerification() {
  const { t, locale, setLocale } = useLocale()
  useSyncExternalStore(subscribeVendorAuth, getVendorSession, getVendorSession)
  const loggedIn = isVendorLoggedIn()
  const status = getVendorVerificationStatus()
  const session = getVendorSession()

  if (!loggedIn) return <Navigate to="/vendor/login" replace />

  return (
    <div className="vendor-login" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand">
        <PetzeLogo size={64} />
        <p>{t('vendor.verify.tagline')}</p>
      </section>
      <section className="vendor-login-panel">
        <div className="vendor-login-lang">
          <button type="button" className={locale === 'en' ? 'on' : undefined} onClick={() => setLocale('en')}>
            EN
          </button>
          <button type="button" className={locale === 'ar' ? 'on' : undefined} onClick={() => setLocale('ar')}>
            ع
          </button>
        </div>

        <div className="vendor-login-form vv-card">
          <header>
            <h1>{t('vendor.verify.title')}</h1>
            <p className="muted">{session.businessName || session.name}</p>
          </header>

          <div className={`vv-status ${status}`}>
            <strong>{t(`vendor.verify.status.${status}`)}</strong>
            <p className="muted">{t(`vendor.verify.statusText.${status}`)}</p>
            {status === 'rejected' && session.rejectionReason ? (
              <p className="vv-reason">{session.rejectionReason}</p>
            ) : null}
          </div>

          {status === 'pending' ? (
            <p className="muted">{t('vendor.verify.pendingHint')}</p>
          ) : null}

          {status === 'rejected' ? (
            <button
              type="button"
              className="btn btn-primary vendor-login-submit"
              onClick={() => vendorResubmitVerification()}
            >
              {t('vendor.verify.resubmit')}
            </button>
          ) : null}

          {status === 'approved' ? (
            <Link to="/vendor" className="btn btn-primary vendor-login-submit">
              {t('vendor.verify.goDashboard')}
            </Link>
          ) : (
            <Link to="/vendor" className="btn btn-ghost vendor-login-submit">
              {t('vendor.verify.continueLimited')}
            </Link>
          )}

          {/* Demo controls for QA */}
          <div className="vv-demo">
            <span className="muted">{t('vendor.verify.demo')}</span>
            <button type="button" className="text-link" onClick={() => setVendorVerificationStatus('pending')}>
              Pending
            </button>
            <button type="button" className="text-link" onClick={() => setVendorVerificationStatus('approved')}>
              Approved
            </button>
            <button type="button" className="text-link" onClick={() => vendorMarkRejected()}>
              Rejected
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default VendorVerification
