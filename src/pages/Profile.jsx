import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import {
  BagIcon,
  BellIcon,
  CameraIcon,
  CardIcon,
  ChevronIcon,
  DocIcon,
  GearIcon,
  GlobeIcon,
  HeartIcon,
  HelpIcon,
  ImageIcon,
  InfoIcon,
  LogoutIcon,
  PencilIcon,
  PersonIcon,
  PinIcon,
  PlusIcon,
  SearchPetIcon,
  ShieldIcon,
  StarIcon,
  StethoscopeIcon,
  StoreIcon,
  TrashIcon,
  VerifiedIcon,
  WalletIcon,
} from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { useToast } from '../components/Toast.jsx'
import { uploadFile } from '../services/storage.service.js'
import * as AuthService from '../services/auth.service.js'
import {
  getAuthSession,
  isLoggedIn,
  logout as logoutSession,
  subscribeAuth,
} from '../data/auth.js'
import { petzeWallet } from '../data/checkout.js'
import {
  activityRows,
  businessPromo,
  fullName,
  getAccountRows,
  getMyPets,
  getProfile,
  subscribeProfile,
  supportRows,
} from '../data/profile.js'
import {
  fetchPetSummaries,
  petRouteId,
  petsQueryKey,
} from '../data/pets.js'
import { formatAge } from '../utils/localeFormat.js'
import './Profile.css'

function getLoggedInSnap() {
  return isLoggedIn()
}

function getSessionSnap() {
  return getAuthSession()
}

function getProfileSnap() {
  return getProfile()
}

function getAccountRowsSnap() {
  return getAccountRows()
}

const rowIcons = {
  bag: BagIcon,
  store: StoreIcon,
  heart: HeartIcon,
  search: SearchPetIcon,
  star: StarIcon,
  pin: PinIcon,
  card: CardIcon,
  wallet: WalletIcon,
  bell: BellIcon,
  globe: GlobeIcon,
  help: HelpIcon,
  shield: ShieldIcon,
  doc: DocIcon,
  info: InfoIcon,
}

function Profile() {
  const navigate = useNavigate()
  const { locale, toggleLocale, t, tOr } = useLocale()
  const loggedIn = useSyncExternalStore(subscribeAuth, getLoggedInSnap, getLoggedInSnap)
  const session = useSyncExternalStore(subscribeAuth, getSessionSnap, getSessionSnap)
  const profileUser = useSyncExternalStore(subscribeProfile, getProfileSnap, getProfileSnap)
  const accountRows = useSyncExternalStore(subscribeProfile, getAccountRowsSnap, getAccountRowsSnap)
  const [avatar, setAvatar] = useState(session.avatar || profileUser.avatar)
  const [notificationsOn, setNotificationsOn] = useState(true)
  const [avatarSheet, setAvatarSheet] = useState(false)
  const [logoutSheet, setLogoutSheet] = useState(false)
  const avatarInputRef = useRef(null)
  const { showToast } = useToast()
  const live = useLiveBackend()
  const petsQuery = useQuery({
    queryKey: petsQueryKey,
    queryFn: () => fetchPetSummaries(locale),
    enabled: loggedIn,
    initialData: live ? undefined : getMyPets(),
  })
  const myPets = petsQuery.data || []
  const displayName =
    [session.firstName, session.lastName].filter(Boolean).join(' ') || fullName(profileUser)

  useEffect(() => {
    setAvatar(session.avatar || profileUser.avatar)
  }, [session.avatar, profileUser.avatar])

  function handleAvatarAction(action) {
    if (action === 'remove') {
      setAvatar('')
      if (live && AuthService.getAuthState()?.user?.id) {
        AuthService.updateProfile(AuthService.getAuthState().user.id, { avatar_url: null }).catch(
          () => {},
        )
      }
      setAvatarSheet(false)
      return
    }
    if (action === 'gallery' || action === 'camera') {
      setAvatarSheet(false)
      avatarInputRef.current?.click()
    }
  }

  async function onAvatarFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const uploaded = await uploadFile('avatar', file)
      const url = uploaded.url || uploaded.key
      setAvatar(url)
      const uid = AuthService.getAuthState()?.user?.id
      if (live && uid && url) {
        await AuthService.updateProfile(uid, { avatar_url: url })
      }
    } catch (err) {
      showToast(err?.message || 'Upload failed')
    }
  }

  function confirmLogout() {
    setLogoutSheet(false)
    logoutSession()
    navigate('/auth/phone', { replace: true })
  }

  return (
    <div className="profile">
      <MainHeader
        title={t('nav.profile')}
        actions={
          <Link to="/profile/settings" className="icon-button" aria-label={t('settings.title')}>
            <GearIcon />
          </Link>
        }
      />

      {loggedIn ? (
        <section className="user-card">
          <div className="user-card-main">
            <button
              type="button"
              className="user-avatar-btn"
              aria-label={t('profile.changePhoto')}
              onClick={() => setAvatarSheet(true)}
            >
              {avatar ? (
                <img src={avatar} alt="" className="user-avatar" />
              ) : (
                <span className="user-avatar user-avatar-fallback" aria-hidden="true">
                  <PersonIcon />
                </span>
              )}
              <span className="avatar-edit" aria-hidden="true">
                <PencilIcon />
              </span>
            </button>

            <div className="user-id">
              <div className="user-name-row">
                <h2>{displayName}</h2>
                {profileUser.verified ? (
                  <span className="verified" aria-label={t('common.verified')}>
                    <VerifiedIcon />
                  </span>
                ) : null}
              </div>
              <p className="caption user-meta">
                {profileUser.phone}
                <span aria-hidden="true"> · </span>
                {t('profile.memberSince', { year: profileUser.memberSince })}
              </p>
            </div>
          </div>

          <div className="user-stats" role="list">
            {profileUser.stats.map((stat) => (
              <div className="user-stat" role="listitem" key={stat.label}>
                <strong>
                  {stat.value} {tOr(`profile.stats.${stat.label}`, stat.label)}
                </strong>
              </div>
            ))}
          </div>

          <Link to="/profile/edit" className="btn btn-sm user-edit-btn">
            {t('profile.editProfile')}
          </Link>
        </section>
      ) : (
        <section className="login-card card">
          <div className="login-icon" aria-hidden="true">
            <PersonIcon />
          </div>
          <h2>{t('profile.welcome')}</h2>
          <p className="caption">{t('profile.signInPrompt')}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/auth/phone', { state: { from: '/profile' } })}
          >
            {t('profile.logIn')}
          </button>
        </section>
      )}

      {loggedIn ? (
        <section className="profile-block">
          <Link to="/profile/wallet" className="wallet-card">
            <span className="wallet-card-icon" aria-hidden="true">
              <WalletIcon />
            </span>
            <div className="wallet-card-copy">
              <p className="caption">{t('profile.wallet')}</p>
              <strong>
                {petzeWallet.balance} {petzeWallet.currency}
              </strong>
            </div>
            <span className="wallet-card-action">{t('profile.topUp')}</span>
          </Link>
        </section>
      ) : null}

      {loggedIn ? (
        <section className="profile-block">
          <div className="block-head">
            <h2>{t('profile.myPets')}</h2>
            <button
              type="button"
              className="text-link"
              onClick={() => {
                if (myPets[0]) {
                  navigate(`/pets/${petRouteId(myPets[0])}`, { state: { from: '/profile' } })
                }
              }}
            >
              {t('profile.manage')}
            </button>
          </div>
          {petsQuery.isLoading ? (
            <p className="muted">Loading…</p>
          ) : petsQuery.isError ? (
            <p className="muted">Couldn’t load pets. Pull to refresh or try again.</p>
          ) : (
            <div className="pets-row">
              {myPets.map((pet) => {
                const ageLabel = formatAge(pet.ageMonths, locale) || pet.age || ''
                return (
                  <button
                    key={pet.id}
                    type="button"
                    className="pet-mini card"
                    aria-label={`${pet.name}, ${pet.breed}, ${ageLabel}`}
                    onClick={() =>
                      navigate(`/pets/${petRouteId(pet)}`, { state: { from: '/profile' } })
                    }
                  >
                    <img src={pet.photo} alt="" className="pet-mini-photo" />
                    <div className="pet-mini-copy">
                      <h3>{pet.name}</h3>
                      <p className="caption">
                        {pet.breed} · {ageLabel}
                      </p>
                      {pet.vaccinesOk ? (
                        <span className="vaccine-ok">
                          <span className="vaccine-dot" aria-hidden="true" />
                          {t('profile.vaccinesOk')}
                        </span>
                      ) : null}
                    </div>
                  </button>
                )
              })}
              <button
                type="button"
                className="pet-add"
                onClick={() => navigate('/pets/new', { state: { from: '/profile' } })}
              >
                <span className="pet-add-icon" aria-hidden="true">
                  <PlusIcon />
                </span>
                {t('profile.addPet')}
              </button>
            </div>
          )}
        </section>
      ) : null}

      {loggedIn ? (
        <section className="profile-block">
          <h2 className="block-title">{t('profile.activity')}</h2>
          <div className="list-card card">
            {activityRows.map((row) => {
              const Icon = rowIcons[row.icon]
              return (
                <Link key={row.id} to={row.to} className="list-row">
                  <span className="list-icon">
                    <Icon />
                  </span>
                  <span className="list-label">{tOr(`profile.rows.${row.id}`, row.label)}</span>
                  {row.value ? <span className="list-value">{row.value}</span> : null}
                  <span className="list-chev" aria-hidden="true">
                    <ChevronIcon />
                  </span>
                </Link>
              )
            })}
          </div>
        </section>
      ) : null}

      <section className="profile-block">
        <h2 className="block-title">{t('profile.account')}</h2>
        <div className="list-card card">
          {accountRows.map((row) => {
            const Icon = rowIcons[row.icon]
            if (row.control === 'toggle') {
              return (
                <div key={row.id} className="list-row">
                  <span className="list-icon">
                    <Icon />
                  </span>
                  <span className="list-label">{tOr(`profile.rows.${row.id}`, row.label)}</span>
                  <button
                    type="button"
                    className={`toggle${notificationsOn ? ' on' : ''}`}
                    aria-pressed={notificationsOn}
                    aria-label={t('profile.toggleNotifications')}
                    onClick={() => setNotificationsOn((v) => !v)}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>
              )
            }
            if (row.control === 'language') {
              return (
                <div key={row.id} className="list-row">
                  <span className="list-icon">
                    <Icon />
                  </span>
                  <span className="list-label">{tOr(`profile.rows.${row.id}`, row.label)}</span>
                  <button
                    type="button"
                    className="lang-switch"
                    onClick={toggleLocale}
                    aria-label={t('profile.switchLanguage')}
                  >
                    <span className={locale === 'en' ? 'on' : ''}>English</span>
                    <span className={locale === 'ar' ? 'on' : ''}>العربية</span>
                  </button>
                </div>
              )
            }
            const value =
              row.id === 'wallet'
                ? `${petzeWallet.balance} ${petzeWallet.currency}`
                : tOr(`profile.val.${row.value}`, row.value)
            return (
              <Link key={row.id} to={row.to} className="list-row">
                <span className="list-icon">
                  <Icon />
                </span>
                <span className="list-label">{tOr(`profile.rows.${row.id}`, row.label)}</span>
                {value ? <span className="list-value">{value}</span> : null}
                <span className="list-chev" aria-hidden="true">
                  <ChevronIcon />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="profile-block">
        <Link to={businessPromo.to} className="biz-card">
          <span className="biz-icon" aria-hidden="true">
            <StethoscopeIcon />
          </span>
          <div className="biz-copy" dir="auto">
            <h3>{t('profile.bizTitle')}</h3>
            <p className="caption">{t('profile.bizCaption')}</p>
          </div>
          <span className="btn btn-sm btn-primary biz-join">{t('profile.join')}</span>
        </Link>
      </section>

      <section className="profile-block">
        <h2 className="block-title">{t('profile.support')}</h2>
        <div className="list-card card">
          {supportRows.map((row) => {
            const Icon = rowIcons[row.icon]
            return (
              <Link key={row.id} to={row.to} className="list-row">
                <span className="list-icon">
                  <Icon />
                </span>
                <span className="list-label">{tOr(`profile.rows.${row.id}`, row.label)}</span>
                {row.value ? (
                  <span className="list-value muted">
                    {row.id === 'about' ? t('about.version', { version: '1.0.0' }) : row.value}
                  </span>
                ) : null}
                <span className="list-chev" aria-hidden="true">
                  <ChevronIcon />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {loggedIn ? (
        <button type="button" className="logout-btn" onClick={() => setLogoutSheet(true)}>
          <LogoutIcon />
          {t('profile.logOut')}
        </button>
      ) : null}

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        capture="user"
        hidden
        onChange={onAvatarFile}
      />

      <BottomSheet
        open={avatarSheet}
        title={t('profile.photoTitle')}
        onClose={() => setAvatarSheet(false)}
      >
        <button
          type="button"
          className="sheet-action"
          onClick={() => handleAvatarAction('camera')}
        >
          <CameraIcon />
          {t('profile.takePhoto')}
        </button>
        <button
          type="button"
          className="sheet-action"
          onClick={() => handleAvatarAction('gallery')}
        >
          <ImageIcon />
          {t('profile.gallery')}
        </button>
        <button
          type="button"
          className="sheet-action danger"
          onClick={() => handleAvatarAction('remove')}
        >
          <TrashIcon />
          {t('common.remove')}
        </button>
      </BottomSheet>

      <BottomSheet open={logoutSheet} title={t('profile.logOutQ')} onClose={() => setLogoutSheet(false)}>
        <p className="caption sheet-copy">{t('profile.logOutCopy')}</p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-secondary" onClick={() => setLogoutSheet(false)}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmLogout}>
            {t('profile.logOut')}
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default Profile
