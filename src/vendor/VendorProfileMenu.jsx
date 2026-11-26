import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import { useVendorDirty } from '../context/VendorDirtyContext.jsx'
import { resetDemoData } from '../data/demoPersist.js'
import { setVendorDemoRole, vendorLogout } from '../data/vendorAuth.js'
import { VENDOR_ROLES } from '../data/vendorTypes.js'
import { useToast } from '../components/Toast.jsx'

function VendorProfileMenu({ session, vendorType }) {
  const { t, tOr, locale, setLocale } = useLocale()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const { dirty, requestNavigate, clearDirty } = useVendorDirty()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const demoRoles = VENDOR_ROLES.filter(
    (role) => role !== 'Pharmacist' || vendorType === 'pharmacy',
  )

  useEffect(() => {
    function onDoc(e) {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  function go(to) {
    setOpen(false)
    if (!dirty) {
      navigate(to)
      return
    }
    requestNavigate(to)
  }

  function onLogout() {
    setOpen(false)
    requestNavigate('/vendor/login', {
      replace: true,
      onConfirm: () => {
        clearDirty()
        vendorLogout()
      },
    })
  }

  function onRole(role) {
    setVendorDemoRole(role)
  }

  return (
    <div className="vendor-profile-wrap" ref={wrapRef}>
      <button
        type="button"
        className="vendor-profile"
        aria-expanded={open}
        aria-haspopup="menu"
        title={session.name}
        onClick={() => setOpen((v) => !v)}
      >
        <img src={session.avatar || '/photos/avatar.jpg'} alt="" />
        <span>
          <strong>{session.name}</strong>
          <em>{tOr(`vendor.role.${session.role}`, session.role)}</em>
        </span>
      </button>

      {open ? (
        <div className="vendor-dd vendor-profile-dd" role="menu">
          <button type="button" className="vendor-dd-item" role="menuitem" onClick={() => go('/vendor/settings')}>
            {t('vendor.profile.account')}
          </button>
          <div className="vendor-dd-lang" role="group" aria-label={t('vendor.profile.demoRole')}>
            <span className="vendor-dd-label">{t('vendor.profile.demoRole')}</span>
            <div className="vendor-lang-switch">
              {demoRoles.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={session.role === role ? 'on' : undefined}
                  onClick={() => onRole(role)}
                >
                  {tOr(`vendor.role.${role}`, role)}
                </button>
              ))}
            </div>
          </div>
          <div className="vendor-dd-lang" role="group" aria-label={t('vendor.profile.language')}>
            <span className="vendor-dd-label">{t('vendor.profile.language')}</span>
            <div className="vendor-lang-switch">
              <button
                type="button"
                className={locale === 'en' ? 'on' : undefined}
                onClick={() => setLocale('en')}
              >
                English
              </button>
              <button
                type="button"
                className={locale === 'ar' ? 'on' : undefined}
                onClick={() => setLocale('ar')}
              >
                العربية
              </button>
            </div>
          </div>
          <button type="button" className="vendor-dd-item" role="menuitem" onClick={() => go('/vendor/help')}>
            {t('vendor.help')}
          </button>
          <button
            type="button"
            className="vendor-dd-item"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              showToast(t('demo.resetToast'))
              window.setTimeout(() => resetDemoData(), 350)
            }}
          >
            {t('demo.reset')}
          </button>
          <button type="button" className="vendor-dd-item danger" role="menuitem" onClick={onLogout}>
            {t('vendor.logout')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default VendorProfileMenu
