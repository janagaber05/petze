import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import {
  BellIcon,
  CloseIcon,
  DocIcon,
  DogIcon,
  GearIcon,
  HelpIcon,
  LogoutIcon,
  MenuIcon,
  StarIcon,
  StethoscopeIcon,
  StoreIcon,
  ClockIcon,
} from '../components/Icons.jsx'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAdminModerationRevision,
  isProviderSuspended,
  subscribeAdminModeration,
} from '../data/adminModeration.js'
import {
  getProviderSession,
  getProviderVerificationStatus,
  providerLogout,
  setProviderActiveId,
  subscribeProviderAuth,
} from '../data/providerAuth.js'
import { ProviderDirtyProvider, useProviderDirty } from '../context/ProviderDirtyContext.jsx'
import {
  checkEmergencyReminder,
  checkProviderDocExpiryNotifications,
  cycleProviderStatus,
  fetchProviderBranches,
  getNewAdoptionAppCount,
  getProviderBranches,
  getProviderNotifications,
  getProviderPanelRevision,
  getProviderStatus,
  markProviderNotifRead,
  providerBranchesQueryKey,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import { listMySosPartners } from '../services/sos.service.js'
import { subscribeChannel } from '../services/realtime.service.js'
import {
  canAccessProviderNavId,
  navIdsForProviderRole,
  pathToProviderNavId,
  resolveProviderType,
  typeLabelKey,
} from '../data/providerTypes.js'
import ProviderProfileMenu from './ProviderProfileMenu.jsx'
import ProviderSearch from './ProviderSearch.jsx'
import ProviderUnverifiedBanner from './ProviderUnverifiedBanner.jsx'
import '../admin/AdminPanel.css'
import '../vendor/VendorLayout.css'
import '../vendor/VendorChrome.css'
import './ProviderPanel.css'

const NAV_META = {
  dashboard: { to: '/provider', end: true, icon: StoreIcon, labelKey: 'provider.nav.dashboard' },
  profile: { to: '/provider/profile', icon: StethoscopeIcon, labelKey: 'provider.nav.profile' },
  services: { to: '/provider/services', icon: DocIcon, labelKey: 'provider.nav.services' },
  team: { to: '/provider/team', icon: StarIcon, labelKey: 'provider.nav.team' },
  hours: { to: '/provider/hours', icon: ClockIcon, labelKey: 'provider.nav.hours' },
  medicalRequests: {
    to: '/provider/medical-requests',
    icon: StethoscopeIcon,
    labelKey: 'provider.nav.medicalRequests',
  },
  reviews: { to: '/provider/reviews', icon: StarIcon, labelKey: 'provider.nav.reviews' },
  analytics: { to: '/provider/analytics', icon: DocIcon, labelKey: 'provider.nav.analytics' },
  adoptions: { to: '/provider/adoptions', icon: DogIcon, labelKey: 'provider.nav.adoptions' },
  notifications: {
    to: '/provider/notifications',
    icon: BellIcon,
    labelKey: 'provider.nav.notifications',
    badge: true,
  },
  settings: { to: '/provider/settings', icon: GearIcon, labelKey: 'provider.nav.settings' },
}

const titles = {
  '/provider': 'provider.nav.dashboard',
  '/provider/profile': 'provider.nav.profile',
  '/provider/services': 'provider.nav.services',
  '/provider/team': 'provider.nav.team',
  '/provider/hours': 'provider.nav.hours',
  '/provider/medical-requests': 'provider.nav.medicalRequests',
  '/provider/reviews': 'provider.nav.reviews',
  '/provider/analytics': 'provider.nav.analytics',
  '/provider/adoptions': 'provider.nav.adoptions',
  '/provider/notifications': 'provider.nav.notifications',
  '/provider/settings': 'provider.nav.settings',
  '/provider/help': 'provider.help',
  '/provider/verification': 'provider.verify.title',
}

function ProviderLayoutInner() {
  const { t, locale, setLocale } = useLocale()
  const { showToast } = useToast()
  const { requestNavigate } = useProviderDirty()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const session = useSyncExternalStore(
    subscribeProviderAuth,
    getProviderSession,
    getProviderSession,
  )
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useSyncExternalStore(subscribeAdminModeration, getAdminModerationRevision, getAdminModerationRevision)
  const verification = getProviderVerificationStatus()
  const role = session.role || 'Owner'
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

  useQuery({
    queryKey: providerBranchesQueryKey(session.providerIds || []),
    queryFn: () => fetchProviderBranches(session.providerIds || []),
    enabled: live && Boolean(session.loggedIn),
  })

  const branches = useMemo(
    () => getProviderBranches(session.providerIds),
    [session.providerIds, live],
  )
  const active = branches.find((b) => b.id === session.activeProviderId) || branches[0]
  const suspended = active ? isProviderSuspended(active.id) : false
  const providerType = resolveProviderType(active)
  const status = active ? getProviderStatus(active.id) : 'closed'
  const unread = getProviderNotifications().filter((n) => n.unread).length
  const newApps = active && providerType === 'shelter' ? getNewAdoptionAppCount(active.id) : 0
  const navItems = navIdsForProviderRole(providerType, role)
    .map((id) => ({ id, ...NAV_META[id] }))
    .filter((item) => item.to)

  const routeNavId = pathToProviderNavId(pathname)
  const routeAllowed = canAccessProviderNavId(providerType, routeNavId, role)
  const routeBlocked =
    Boolean(routeNavId) &&
    routeNavId !== 'help' &&
    routeNavId !== 'verification' &&
    !routeAllowed

  const titleKey = titles[pathname] || 'provider.nav.dashboard'

  useEffect(() => {
    if (!routeBlocked) return
    showToast(t('provider.routeBlocked'))
  }, [routeBlocked, pathname, providerType, role, showToast, t])

  useEffect(() => {
    setNavOpen(false)
    setSwitcherOpen(false)
    setNotifOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!active?.id) return
    checkProviderDocExpiryNotifications(active.id)
    checkEmergencyReminder(active.id)
  }, [active?.id])

  // SOS partner live feed: city topic (nearby new reports) + assigned partner topic
  useEffect(() => {
    if (!live || !session.loggedIn) return undefined
    let cancelled = false
    const unsubs = []
    const track = (fn) => {
      if (cancelled) {
        try {
          fn()
        } catch {
          /* ignore */
        }
        return
      }
      unsubs.push(fn)
    }
    ;(async () => {
      try {
        const partners = await listMySosPartners()
        if (cancelled || !partners.length) return
        const cityIds = new Set()
        for (const p of partners) {
          track(
            subscribeChannel(`sos:${p.id}`, {
              privateChannel: true,
              onBroadcast: () => {},
            }),
          )
          for (const cityId of p.cityIds || []) {
            if (!cityId || cityIds.has(cityId)) continue
            cityIds.add(cityId)
            track(
              subscribeChannel(`sos:city:${cityId}`, {
                privateChannel: true,
                onBroadcast: () => {},
              }),
            )
          }
        }
      } catch {
        /* ignore — membership may be empty in mock */
      }
    })()
    return () => {
      cancelled = true
      while (unsubs.length) {
        const fn = unsubs.pop()
        try {
          fn()
        } catch {
          /* ignore */
        }
      }
    }
  }, [live, session.loggedIn, session.activeProviderId])

  if (routeBlocked) {
    return <Navigate to="/provider" replace />
  }

  function onCycleStatus() {
    if (!active) return
    cycleProviderStatus(active.id)
  }

  function openNotif(n) {
    markProviderNotifRead(n.id)
    setNotifOpen(false)
    navigate(n.to || '/provider/notifications')
  }

  return (
    <div className={`vendor-shell${navOpen ? ' nav-open' : ''}`}>
      <button
        type="button"
        className="vendor-nav-scrim"
        aria-label={t('common.close')}
        onClick={() => setNavOpen(false)}
      />
      <aside className="vendor-sidebar" aria-label={t('provider.sidebar')}>
        <div className="vendor-sidebar-top">
          <div className="vendor-brand">
            <PetzeLogo size={40} />
            <span className="vendor-brand-tag">{t('provider.forProviders')}</span>
          </div>
          <button
            type="button"
            className="vendor-sidebar-close"
            aria-label={t('common.close')}
            onClick={() => setNavOpen(false)}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="vendor-sidebar-search">
          <ProviderSearch providerType={providerType} role={role} />
        </div>

        <div className="vendor-store-switch">
          <button
            type="button"
            className="vendor-store-btn"
            aria-expanded={switcherOpen}
            onClick={() => setSwitcherOpen((o) => !o)}
          >
            <img src={active?.photo} alt="" />
            <span>
              <strong>{active?.name || session.businessName}</strong>
              <em className="vendor-type-badge">{t(typeLabelKey(providerType))}</em>
            </span>
          </button>
          {switcherOpen ? (
            <div className="vendor-store-menu" role="listbox">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="option"
                  aria-selected={b.id === active?.id}
                  onClick={() => {
                    setProviderActiveId(b.id)
                    setSwitcherOpen(false)
                  }}
                >
                  <img src={b.photo} alt="" />
                  <span>
                    {b.name}
                    <em>{t(typeLabelKey(resolveProviderType(b)))}</em>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <nav className="vendor-nav">
          {navItems.map((item) => {
            const Icon = item.icon
            const badgeCount =
              item.id === 'adoptions' ? newApps : item.badge ? unread : 0
            return (
              <NavLink
                key={item.id}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `vendor-nav-link${isActive ? ' active' : ''}`}
              >
                <Icon />
                <span>{t(item.labelKey)}</span>
                {badgeCount > 0 ? <em className="vendor-badge">{badgeCount}</em> : null}
              </NavLink>
            )
          })}
        </nav>

        <div className="vendor-sidebar-foot">
          <Link to="/provider/help" className="vendor-nav-link">
            <HelpIcon />
            <span>{t('provider.help')}</span>
          </Link>
          <button
            type="button"
            className="vendor-nav-link"
            onClick={() =>
              requestNavigate('/provider/login', {
                replace: true,
                onConfirm: () => providerLogout(),
              })
            }
          >
            <LogoutIcon />
            <span>{t('provider.logout')}</span>
          </button>
        </div>
      </aside>

      <div className="vendor-main">
        <header className="vendor-topbar">
          <button
            type="button"
            className="vendor-menu-btn"
            aria-label={t('provider.openMenu')}
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
          >
            <MenuIcon />
          </button>
          <div className="vendor-topbar-heading">
            <h1>{t(titleKey)}</h1>
            <button
              type="button"
              className={`vendor-open-toggle status-${status === 'emergency' ? 'emergency' : status}`}
              aria-label={t('provider.statusCycle')}
              onClick={onCycleStatus}
            >
              <span className="vendor-open-dot" aria-hidden="true" />
              <span className="vendor-open-label">
                <span className="vendor-status-full">{t(`provider.status.${status}`)}</span>
                <span className="vendor-status-phone">{t(`provider.statusPhone.${status}`)}</span>
              </span>
            </button>
          </div>
          <ProviderSearch providerType={providerType} role={role} />
          <div className="vendor-lang-top" role="group" aria-label={t('provider.settings.language')}>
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
          <div className="pp-notif-wrap">
            <button
              type="button"
              className="vendor-icon-btn"
              aria-label={t('provider.nav.notifications')}
              onClick={() => setNotifOpen((o) => !o)}
            >
              <BellIcon />
              {unread > 0 ? <em className="vendor-badge">{unread}</em> : null}
            </button>
            {notifOpen ? (
              <div className="pp-notif-drop card">
                {getProviderNotifications()
                  .slice(0, 5)
                  .map((n) => (
                    <button key={n.id} type="button" className="pp-notif-item" onClick={() => openNotif(n)}>
                      <strong>{n.titleKey ? t(n.titleKey) : n.title}</strong>
                      <span className="muted">{n.body}</span>
                    </button>
                  ))}
                <Link to="/provider/notifications" className="text-link" onClick={() => setNotifOpen(false)}>
                  {t('provider.notifs.viewAll')}
                </Link>
              </div>
            ) : null}
          </div>
          <ProviderProfileMenu session={session} />
        </header>

        <div className="vendor-content">
          {suspended ? (
            <div className="admin-coming card" role="alert">
              <h2>{t('admin.providerSuspended.title')}</h2>
              <p className="muted">{t('admin.providerSuspended.text')}</p>
            </div>
          ) : (
            <>
              <ProviderUnverifiedBanner />
              <Outlet context={{ provider: active, session, providerType, verification, role }} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function ProviderLayout() {
  return (
    <ProviderDirtyProvider>
      <ProviderLayoutInner />
    </ProviderDirtyProvider>
  )
}

export default ProviderLayout
