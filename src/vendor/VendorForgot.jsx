import { useState } from 'react'
import { Link } from 'react-router-dom'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './VendorLogin.css'

function VendorForgot() {
  const { t, locale, setLocale } = useLocale()
  const [identifier, setIdentifier] = useState('')
  const [sent, setSent] = useState(false)

  function onSubmit(e) {
    e.preventDefault()
    if (!identifier.trim()) return
    setSent(true)
  }

  return (
    <div className="vendor-login" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <section className="vendor-login-brand" aria-label={t('common.appName')}>
        <PetzeLogo size={72} />
        <p>{t('vendor.login.tagline')}</p>
      </section>

      <section className="vendor-login-panel">
        <div className="vendor-login-lang">
          <button
            type="button"
            className={locale === 'en' ? 'on' : undefined}
            onClick={() => setLocale('en')}
          >
            EN
          </button>
          <button
            type="button"
            className={locale === 'ar' ? 'on' : undefined}
            onClick={() => setLocale('ar')}
          >
            ع
          </button>
        </div>

        {sent ? (
          <div className="vendor-login-form">
            <header>
              <h1>{t('vendor.forgot.sentTitle')}</h1>
              <p className="muted">{t('vendor.forgot.sentText', { id: identifier })}</p>
            </header>
            <Link to="/vendor/login" className="btn btn-primary vendor-login-submit">
              {t('vendor.forgot.backLogin')}
            </Link>
          </div>
        ) : (
          <form className="vendor-login-form" onSubmit={onSubmit}>
            <header>
              <h1>{t('vendor.forgot.title')}</h1>
              <p className="muted">{t('vendor.forgot.subtitle')}</p>
            </header>

            <label className="vendor-field">
              <span>{t('vendor.login.identifier')}</span>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t('vendor.login.identifierPlaceholder')}
                required
              />
            </label>

            <button type="submit" className="btn btn-primary vendor-login-submit">
              {t('vendor.forgot.submit')}
            </button>

            <p className="vendor-login-apply">
              <Link to="/vendor/login">{t('vendor.forgot.backLogin')}</Link>
            </p>
          </form>
        )}
      </section>
    </div>
  )
}

export default VendorForgot
