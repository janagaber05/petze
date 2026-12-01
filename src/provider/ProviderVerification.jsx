import { useQuery } from '@tanstack/react-query'
import { useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  getProviderSession,
  getProviderVerificationStatus,
  isProviderLoggedIn,
  providerMarkRejected,
  providerResubmitVerification,
  setProviderVerificationStatus,
  subscribeProviderAuth,
} from '../data/providerAuth.js'
import {
  fetchProviderVerification,
  providerVerificationQueryKey,
} from '../data/providerPanel.js'
import '../vendor/VendorLogin.css'
import '../vendor/VendorVerification.css'

function ProviderVerification() {
  const { t, locale, setLocale } = useLocale()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderAuth, getProviderSession, getProviderSession)
  const loggedIn = isProviderLoggedIn()
  const status = getProviderVerificationStatus()
  const session = getProviderSession()
  const [params] = useSearchParams()
  const demoAllowed =
    import.meta.env.DEV || params.get('demo') === '1' || params.get('demo') === 'true'
  const [demoOpen, setDemoOpen] = useState(false)
  useQuery({
    queryKey: providerVerificationQueryKey(),
    queryFn: () => fetchProviderVerification(),
    enabled: live && loggedIn,
  })

  if (!loggedIn) return <Navigate to="/provider/login" replace />

  return (
    <div className="vendor-login" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand">
        <PetzeLogo size={64} />
        <p>{t('provider.verify.tagline')}</p>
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
            <h1>{t('provider.verify.title')}</h1>
            <p className="muted">{session.businessName || session.name}</p>
          </header>

          <div className={`vv-status ${status}`}>
            <strong>{t(`provider.verify.status.${status}`)}</strong>
            <p className="muted">{t(`provider.verify.statusText.${status}`)}</p>
            {status === 'rejected' && session.rejectionReason ? (
              <p className="vv-reason">{session.rejectionReason}</p>
            ) : null}
          </div>

          {status === 'pending' ? <p className="muted">{t('provider.verify.pendingHint')}</p> : null}

          {status === 'rejected' ? (
            <button
              type="button"
              className="btn btn-primary vendor-login-submit"
              onClick={() => providerResubmitVerification()}
            >
              {t('provider.verify.resubmit')}
            </button>
          ) : null}

          {status === 'approved' ? (
            <Link to="/provider" className="btn btn-primary vendor-login-submit">
              {t('provider.verify.goDashboard')}
            </Link>
          ) : (
            <Link to="/provider" className="btn btn-ghost vendor-login-submit">
              {t('provider.verify.continueLimited')}
            </Link>
          )}

          {demoAllowed ? (
            <div className="vv-demo">
              <button type="button" className="text-link" onClick={() => setDemoOpen((o) => !o)}>
                {t('provider.verify.demoControls')}
              </button>
              {demoOpen ? (
                <>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setProviderVerificationStatus('approved')}
                  >
                    {t('provider.verify.status.approved')}
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setProviderVerificationStatus('pending')}
                  >
                    {t('provider.verify.status.pending')}
                  </button>
                  <button type="button" className="text-link" onClick={() => providerMarkRejected()}>
                    {t('provider.verify.status.rejected')}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

export default ProviderVerification
