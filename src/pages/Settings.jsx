import { useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BellIcon,
  CardIcon,
  ChevronIcon,
  DocIcon,
  GlobeIcon,
  HelpIcon,
  InfoIcon,
  LogoutIcon,
  PersonIcon,
  PinIcon,
  ShieldIcon,
  TrashIcon,
} from '../components/Icons.jsx'
import { logout as logoutSession } from '../data/auth.js'
import {
  blockedUsers,
  getAppSettings,
  subscribeProfile,
  updateAppSettings,
} from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './Profile.css'
import './Settings.css'

function getSettingsSnap() {
  return getAppSettings()
}

function Settings() {
  const navigate = useNavigate()
  const { t } = useLocale()
  const settings = useSyncExternalStore(subscribeProfile, getSettingsSnap, getSettingsSnap)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function confirmLogout() {
    setLogoutOpen(false)
    logoutSession()
    navigate('/auth/phone', { replace: true })
  }

  function confirmDelete() {
    setDeleteOpen(false)
    logoutSession()
    navigate('/auth/phone', { replace: true, state: { deleted: true } })
  }

  return (
    <div className="set-page">
      <SubHeader
        title={t('settings.title')}
        onBack={goBack}
      />

      <section className="set-group">
        <h2>{t('profile.account')}</h2>
        <div className="list-card card">
          <Link to="/profile/edit" className="list-row">
            <span className="list-icon">
              <PersonIcon />
            </span>
            <span className="list-label">{t('profile.editProfile')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
          <Link to="/profile/addresses" className="list-row">
            <span className="list-icon">
              <PinIcon />
            </span>
            <span className="list-label">{t('profile.rows.addresses')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
          <Link to="/profile/payments" className="list-row">
            <span className="list-icon">
              <CardIcon />
            </span>
            <span className="list-label">{t('profile.rows.payments')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
        </div>
      </section>

      <section className="set-group">
        <h2>{t('settings.preferences')}</h2>
        <div className="list-card card">
          <Link to="/profile/language" className="list-row">
            <span className="list-icon">
              <GlobeIcon />
            </span>
            <span className="list-label">{t('language.title')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
          <Link to="/notifications/settings" className="list-row">
            <span className="list-icon">
              <BellIcon />
            </span>
            <span className="list-label">{t('notifications.title')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
        </div>
      </section>

      <section className="set-group">
        <h2>{t('settings.privacy')}</h2>
        <div className="list-card card">
          <div className="list-row set-privacy-row">
            <div>
              <span className="list-label">{t('settings.showPhone')}</span>
              <p className="caption">{t('settings.showPhoneText')}</p>
            </div>
            <button
              type="button"
              className={`toggle${settings.showPhoneOnListings ? ' on' : ''}`}
              aria-pressed={settings.showPhoneOnListings}
              aria-label={t('settings.showPhone')}
              onClick={() =>
                updateAppSettings({ showPhoneOnListings: !settings.showPhoneOnListings })
              }
            >
              <span className="toggle-knob" />
            </button>
          </div>
          <div className="set-blocked">
            <p className="label">{t('settings.blocked')}</p>
            {blockedUsers.length ? (
              blockedUsers.map((user) => (
                <div key={user.id} className="set-blocked-row">
                  <img src={user.avatar} alt="" />
                  <div>
                    <strong>{user.name}</strong>
                    <p className="caption">{user.reason}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="caption">{t('settings.noBlocked')}</p>
            )}
          </div>
        </div>
      </section>

      <section className="set-group">
        <h2>{t('profile.support')}</h2>
        <div className="list-card card">
          <Link to="/profile/help" className="list-row">
            <span className="list-icon">
              <HelpIcon />
            </span>
            <span className="list-label">{t('settings.help')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
          <Link to="/profile/safety" className="list-row">
            <span className="list-icon">
              <ShieldIcon />
            </span>
            <span className="list-label">{t('profile.rows.safety')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
          <Link to="/profile/terms" className="list-row">
            <span className="list-icon">
              <DocIcon />
            </span>
            <span className="list-label">{t('settings.terms')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
          <Link to="/profile/about" className="list-row">
            <span className="list-icon">
              <InfoIcon />
            </span>
            <span className="list-label">{t('settings.about')}</span>
            <span className="list-chev" aria-hidden="true">
              <ChevronIcon />
            </span>
          </Link>
        </div>
      </section>

      <section className="set-group set-danger">
        <h2>{t('settings.danger')}</h2>
        <div className="list-card card">
          <button type="button" className="list-row set-danger-btn" onClick={() => setLogoutOpen(true)}>
            <span className="list-icon">
              <LogoutIcon />
            </span>
            <span className="list-label">{t('profile.logOut')}</span>
          </button>
          <button type="button" className="list-row set-danger-btn delete" onClick={() => setDeleteOpen(true)}>
            <span className="list-icon">
              <TrashIcon />
            </span>
            <span className="list-label">{t('settings.deleteAccount')}</span>
          </button>
        </div>
      </section>

      <BottomSheet open={logoutOpen} title={t('profile.logOutQ')} onClose={() => setLogoutOpen(false)}>
        <p className="caption set-sheet-copy">{t('settings.logOutCopy')}</p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setLogoutOpen(false)}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmLogout}>
            {t('profile.logOut')}
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={deleteOpen} title={t('settings.deleteQ')} onClose={() => setDeleteOpen(false)}>
        <p className="caption set-sheet-copy">
          {t('settings.deleteCopy')}
        </p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setDeleteOpen(false)}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmDelete}>
            {t('settings.deleteAccount')}
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default Settings
