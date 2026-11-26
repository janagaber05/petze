import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProviderDirty } from '../context/ProviderDirtyContext.jsx'
import { providerLogout, setProviderDemoRole } from '../data/providerAuth.js'
import { PROVIDER_ROLES } from '../data/providerTypes.js'

function ProviderProfileMenu({ session }) {
  const { t, tOr, locale, setLocale } = useLocale()
  const { dirty, requestNavigate, clearDirty } = useProviderDirty()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    function onDoc(e) {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  function go(to) {
    setOpen(false)
    requestNavigate(to)
  }

  function onRole(role) {
    setProviderDemoRole(role)
  }

  function onLogout() {
    setOpen(false)
    requestNavigate('/provider/login', {
      replace: true,
      onConfirm: () => {
        clearDirty()
        providerLogout()
      },
    })
  }

  return (
    <div className="vendor-profile-wrap" ref={wrapRef}>
      <button
        type="button"
        className="vendor-profile"
        aria-expanded={open}
        aria-haspopup="menu"
        title={session.name}
        onClick={() => setOpen((o) => !o)}
      >
        <img src={session.avatar || '/photos/avatar.jpg'} alt="" />
        <span>
          <strong>{session.name}</strong>
          <em>{tOr(`provider.role.${session.role}`, session.role)}</em>
        </span>
      </button>
      {open ? (
        <div className="vendor-dd vendor-profile-dd" role="menu">
          <button type="button" className="vendor-dd-item" role="menuitem" onClick={() => go('/provider/settings')}>
            {t('provider.nav.settings')}
          </button>
          <div className="vendor-dd-lang" role="group" aria-label={t('provider.profile.demoRole')}>
            <span className="vendor-dd-label">{t('provider.profile.demoRole')}</span>
            <div className="vendor-lang-switch">
              {PROVIDER_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={session.role === role ? 'on' : undefined}
                  onClick={() => onRole(role)}
                >
                  {tOr(`provider.role.${role}`, role)}
                </button>
              ))}
            </div>
          </div>
          <div className="vendor-dd-lang" role="group" aria-label={t('provider.settings.language')}>
            <span className="vendor-dd-label">{t('provider.settings.language')}</span>
            <div className="vendor-lang-switch">
              <button type="button" className={locale === 'en' ? 'on' : undefined} onClick={() => setLocale('en')}>
                EN
              </button>
              <button type="button" className={locale === 'ar' ? 'on' : undefined} onClick={() => setLocale('ar')}>
                ع
              </button>
            </div>
          </div>
          <button type="button" className="vendor-dd-item" role="menuitem" onClick={() => go('/provider/help')}>
            {t('provider.help')}
          </button>
          {dirty ? <p className="vendor-dd-empty muted">{t('provider.unsaved')}</p> : null}
          <button type="button" className="vendor-dd-item danger" role="menuitem" onClick={onLogout}>
            {t('provider.logout')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default ProviderProfileMenu
