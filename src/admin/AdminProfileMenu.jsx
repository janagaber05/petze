import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  ADMIN_ROLES,
  adminLogout,
  getAdminSession,
  setAdminDemoRole,
  subscribeAdminAuth,
} from '../data/adminAuth.js'

function AdminProfileMenu() {
  const { t } = useLocale()
  const navigate = useNavigate()
  const session = useSyncExternalStore(subscribeAdminAuth, getAdminSession, getAdminSession)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    function onDoc(e) {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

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
          <em>{t(`admin.roles.${session.role}`)}</em>
        </span>
      </button>

      {open ? (
        <div className="vendor-dd vendor-profile-dd" role="menu">
          <div className="vendor-dd-lang" role="group" aria-label={t('admin.profile.switchRole')}>
            <span className="vendor-dd-label">{t('admin.profile.switchRole')}</span>
            <div className="vendor-lang-switch">
              {ADMIN_ROLES.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  className={session.role === role.id ? 'on' : undefined}
                  onClick={() => {
                    setAdminDemoRole(role.id)
                    setOpen(false)
                  }}
                >
                  {t(role.labelKey)}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="vendor-dd-item danger"
            role="menuitem"
            onClick={() => {
              adminLogout()
              navigate('/admin/login')
            }}
          >
            {t('admin.profile.logout')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default AdminProfileMenu
