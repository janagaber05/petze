import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import {
  BagIcon,
  BowlIcon,
  ChatIcon,
  CloseIcon,
  DocIcon,
  DogIcon,
  GearIcon,
  HeartIcon,
  HelpIcon,
  InfoIcon,
  LogoutIcon,
  MenuIcon,
  OfferIcon,
  PillIcon,
  ReceiptIcon,
  StarIcon,
  StoreIcon,
  SyringeIcon,
  VerifiedIcon,
  WalletIcon,
} from '../components/Icons.jsx'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { VendorDirtyProvider, useVendorDirty } from '../context/VendorDirtyContext.jsx'
import {
  getVendorSession,
  getVendorVerificationStatus,
  setVendorActiveStore,
  setVendorDemoRole,
  subscribeVendorAuth,
  vendorLogout,
} from '../data/vendorAuth.js'
import { getOpenIssueCount, subscribeOrderIssues, getOrderIssuesRevision } from '../data/orderIssues.js'
import {
  getAdminModerationRevision,
  isVendorSuspended,
  subscribeAdminModeration,
} from '../data/adminModeration.js'
import {
  fetchVendorOrders,
  fetchVendorStores,
  getVendorNewOrdersCount,
  getVendorRevision,
  getVendorStoreStatus,
  getVendorStores,
  processVendorAutoRejects,
  subscribeVendor,
  toggleVendorStoreOpen,
  vendorOrdersQueryKey,
  vendorStoresQueryKey,
} from '../data/vendor.js'
import {
  getOpenKennelRequestCount,
  getVendorKennelRevision,
  subscribeVendorKennel,
} from '../data/vendorKennel.js'
import { getPendingPrescriptionCount, isPharmacistOnShift } from '../data/vendorPharmacy.js'
import {
  canAccessNavId,
  navIdsForRole,
  pathToNavId,
  resolveVendorType,
  typeLabelKey,
} from '../data/vendorTypes.js'
import VendorNotifPanel from './VendorNotifPanel.jsx'
import VendorProfileMenu from './VendorProfileMenu.jsx'
import VendorSearch from './VendorSearch.jsx'
import VendorUnverifiedBanner from './VendorUnverifiedBanner.jsx'
import '../admin/AdminPanel.css'
import './VendorLayout.css'
import './VendorMenu.css'
import './VendorChrome.css'

const NAV_META = {
  dashboard: { to: '/vendor', end: true, icon: StoreIcon, labelKey: 'vendor.nav.dashboard' },
  orders: { to: '/vendor/orders', icon: BagIcon, labelKey: 'vendor.nav.orders', badge: true },
  issues: { to: '/vendor/issues', icon: InfoIcon, labelKey: 'vendor.nav.issues', badge: true },
  menu: { to: '/vendor/menu', icon: BowlIcon, labelKey: 'vendor.nav.menu' },
  promotions: { to: '/vendor/promotions', icon: OfferIcon, labelKey: 'vendor.nav.promotions' },
  inventory: { to: '/vendor/inventory', icon: ReceiptIcon, labelKey: 'vendor.nav.inventory' },
  prescriptions: {
    to: '/vendor/prescriptions',
    icon: PillIcon,
    labelKey: 'vendor.nav.prescriptions',
    badge: true,
  },
  pharmacists: {
    to: '/vendor/pharmacists',
    icon: SyringeIcon,
    labelKey: 'vendor.nav.pharmacists',
  },
  listings: { to: '/vendor/listings', icon: DogIcon, labelKey: 'vendor.nav.listings' },
  parents: { to: '/vendor/parents', icon: HeartIcon, labelKey: 'vendor.nav.parents' },
  litters: { to: '/vendor/litters', icon: DogIcon, labelKey: 'vendor.nav.litters' },
  health: { to: '/vendor/health', icon: SyringeIcon, labelKey: 'vendor.nav.health' },
  chats: { to: '/vendor/chats', icon: ChatIcon, labelKey: 'vendor.nav.chats' },
  requests: { to: '/vendor/requests', icon: DocIcon, labelKey: 'vendor.nav.requests', badge: true },
  analytics: { to: '/vendor/analytics', icon: DocIcon, labelKey: 'vendor.nav.analytics' },
  payouts: { to: '/vendor/payouts', icon: WalletIcon, labelKey: 'vendor.nav.payouts' },
  reviews: { to: '/vendor/reviews', icon: StarIcon, labelKey: 'vendor.nav.reviews' },
  settings: { to: '/vendor/settings', icon: GearIcon, labelKey: 'vendor.nav.settings' },
}

const titles = {
  '/vendor': 'vendor.nav.dashboard',
  '/vendor/orders': 'vendor.nav.orders',
  '/vendor/issues': 'vendor.nav.issues',
  '/vendor/menu': 'vendor.nav.menu',
  '/vendor/promotions': 'vendor.nav.promotions',
  '/vendor/inventory': 'vendor.nav.inventory',
  '/vendor/prescriptions': 'vendor.nav.prescriptions',
  '/vendor/pharmacists': 'vendor.nav.pharmacists',
  '/vendor/listings': 'vendor.nav.listings',
  '/vendor/parents': 'vendor.nav.parents',
  '/vendor/litters': 'vendor.nav.litters',
  '/vendor/health': 'vendor.nav.health',
  '/vendor/chats': 'vendor.nav.chats',
  '/vendor/requests': 'vendor.nav.requests',
  '/vendor/analytics': 'vendor.nav.analytics',
  '/vendor/payouts': 'vendor.nav.payouts',
  '/vendor/reviews': 'vendor.nav.reviews',
  '/vendor/settings': 'vendor.nav.settings',
  '/vendor/help': 'vendor.help',
  '/vendor/verification': 'vendor.verify.title',
}

function VendorLayoutInner() {
  const { t, tOr, locale, setLocale } = useLocale()
  const { pathname } = useLocation()
  const { showToast } = useToast()
  const { dirty, requestNavigate, clearDirty } = useVendorDirty()
  const session = useSyncExternalStore(subscribeVendorAuth, getVendorSession, getVendorSession)
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  useSyncExternalStore(subscribeOrderIssues, getOrderIssuesRevision, getOrderIssuesRevision)
  useSyncExternalStore(subscribeVendorKennel, getVendorKennelRevision, getVendorKennelRevision)
  useSyncExternalStore(subscribeAdminModeration, getAdminModerationRevision, getAdminModerationRevision)
  const live = useLiveBackend()
  const verification = getVendorVerificationStatus()
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)

  const storesQuery = useQuery({
    queryKey: vendorStoresQueryKey,
    queryFn: fetchVendorStores,
    enabled: live && session.loggedIn,
  })
  const stores = useMemo(() => {
    if (live) return storesQuery.data || []
    return getVendorStores(session.storeIds)
  }, [live, storesQuery.data, session.storeIds])
  const activeStore = stores.find((s) => s.id === session.activeStoreId) || stores[0]

  useQuery({
    queryKey: vendorOrdersQueryKey(activeStore?.id, { tab: 'live' }),
    queryFn: () => fetchVendorOrders(activeStore.id, { tab: 'live' }),
    enabled: live && Boolean(activeStore?.id),
    refetchInterval: live ? 15_000 : false,
  })
  const suspended = activeStore ? isVendorSuspended(activeStore.id) : false
  const vendorType = resolveVendorType(activeStore)
  const role = session.role || 'Owner'
  const storeStatus = activeStore ? getVendorStoreStatus(activeStore.id) : 'closed'
  const newOrders = activeStore && vendorType !== 'kennel' ? getVendorNewOrdersCount(activeStore.id) : 0
  const openIssues =
    activeStore && vendorType !== 'kennel' ? getOpenIssueCount(activeStore.id) : 0
  const openRequests =
    activeStore && vendorType === 'kennel' ? getOpenKennelRequestCount(activeStore.id) : 0
  const rxPending =
    activeStore && vendorType === 'pharmacy' ? getPendingPrescriptionCount(activeStore.id) : 0
  const pharmacistOnShift =
    activeStore && vendorType === 'pharmacy' ? isPharmacistOnShift(activeStore.id) : true
  const navItems = navIdsForRole(vendorType, role)
    .map((id) => {
      const meta = { id, ...NAV_META[id] }
      if (!meta.to) return meta
      if (vendorType === 'pharmacy') {
        if (id === 'menu') meta.labelKey = 'vendor.nav.catalog'
        if (id === 'inventory') meta.labelKey = 'vendor.nav.inventoryExpiry'
        if (id === 'promotions') meta.labelKey = 'vendor.nav.offers'
        if (id === 'payouts') meta.labelKey = 'vendor.nav.finances'
        if (id === 'settings') meta.labelKey = 'vendor.nav.storeSettings'
      }
      return meta
    })
    .filter((item) => item.to)

  const routeNavId = pathToNavId(pathname)
  const routeAllowed = canAccessNavId(vendorType, role, routeNavId)
  const routeBlocked =
    Boolean(routeNavId) &&
    routeNavId !== 'help' &&
    routeNavId !== 'verification' &&
    !routeAllowed

  const titleKey =
    titles[pathname] ||
    (pathname.startsWith('/vendor/orders')
      ? 'vendor.nav.orders'
      : pathname.startsWith('/vendor/menu')
        ? 'vendor.nav.menu'
        : pathname.startsWith('/vendor/promotions')
          ? 'vendor.nav.promotions'
          : pathname.startsWith('/vendor/listings')
            ? 'vendor.nav.listings'
            : null) ||
    'vendor.nav.dashboard'

  useEffect(() => {
    if (!routeBlocked) return
    showToast(t('vendor.routeBlocked'))
  }, [routeBlocked, pathname, vendorType, role, showToast, t])

  useEffect(() => {
    if (vendorType !== 'pharmacy' && role === 'Pharmacist') {
      setVendorDemoRole('Staff')
    }
  }, [vendorType, role])

  useEffect(() => {
    setNavOpen(false)
    setSwitcherOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!activeStore?.id || vendorType === 'kennel') return undefined
    processVendorAutoRejects(activeStore.id)
    const id = window.setInterval(() => processVendorAutoRejects(activeStore.id), 1000)
    return () => window.clearInterval(id)
  }, [activeStore?.id, vendorType])

  useEffect(() => {
    function onResize() {
      if (window.matchMedia('(min-width: 1100px)').matches) setNavOpen(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!navOpen) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [navOpen])

  function onToggleOpen() {
    if (!activeStore) return
    toggleVendorStoreOpen(activeStore.id)
  }

  function onLogout() {
    requestNavigate('/vendor/login', {
      replace: true,
      onConfirm: () => {
        clearDirty()
        vendorLogout()
      },
    })
  }

  function guardNav(event, to) {
    if (!dirty) {
      setNavOpen(false)
      return
    }
    event.preventDefault()
    requestNavigate(to)
  }

  function switchStore(storeId) {
    const next = stores.find((s) => s.id === storeId)
    const nextType = resolveVendorType(next)
    setVendorActiveStore(storeId)
    if (nextType !== 'pharmacy' && role === 'Pharmacist') {
      setVendorDemoRole('Staff')
    }
    setSwitcherOpen(false)
  }

  if (routeBlocked) {
    return <Navigate to="/vendor" replace />
  }

  return (
    <div
      className={`vendor-shell${navOpen ? ' nav-open' : ''}`}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
    >
      <button
        type="button"
        className="vendor-nav-scrim"
        aria-label={t('common.close')}
        tabIndex={navOpen ? 0 : -1}
        onClick={() => setNavOpen(false)}
      />

      <aside className="vendor-sidebar" aria-label={t('vendor.sidebar')}>
        <div className="vendor-sidebar-top">
          <div className="vendor-brand">
            <PetzeLogo size={36} className="vendor-logo" />
            <span className="vendor-brand-tag">{t('vendor.forBusiness')}</span>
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
          <VendorSearch storeId={activeStore?.id} vendorType={vendorType} role={role} />
        </div>

        {activeStore ? (
          <div className="vendor-store-switch">
            <button
              type="button"
              className="vendor-store-btn"
              aria-expanded={switcherOpen}
              onClick={() => setSwitcherOpen((v) => !v)}
            >
              <img src={activeStore.logo} alt="" />
              <span className="vendor-store-meta">
                <strong>
                  {activeStore.name}
                  {activeStore.verified || verification === 'approved' ? (
                    <span className="verified" aria-label={t('common.verified')}>
                      <VerifiedIcon />
                    </span>
                  ) : null}
                </strong>
                <span className="vendor-type-badge">{t(typeLabelKey(vendorType))}</span>
              </span>
            </button>
            {switcherOpen ? (
              <div className="vendor-store-menu" role="listbox">
                {stores.map((store) => (
                  <button
                    key={store.id}
                    type="button"
                    role="option"
                    aria-selected={store.id === activeStore.id}
                    className={store.id === activeStore.id ? 'on' : undefined}
                    onClick={() => switchStore(store.id)}
                  >
                    <img src={store.logo} alt="" />
                    <span>
                      {store.name}
                      <em className="vendor-type-badge">
                        {t(typeLabelKey(resolveVendorType(store)))}
                      </em>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <nav className="vendor-nav">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.id}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `vendor-nav-link${isActive ? ' active' : ''}`}
                onClick={(e) => guardNav(e, item.to)}
              >
                <Icon />
                <span>{t(item.labelKey)}</span>
                {item.id === 'orders' && item.badge && newOrders > 0 ? (
                  <em className="vendor-badge">{newOrders}</em>
                ) : null}
                {item.id === 'issues' && item.badge && openIssues > 0 ? (
                  <em className="vendor-badge">{openIssues}</em>
                ) : null}
                {item.id === 'requests' && item.badge && openRequests > 0 ? (
                  <em className="vendor-badge">{openRequests}</em>
                ) : null}
                {item.id === 'prescriptions' && rxPending > 0 ? (
                  <em className="vendor-badge">{rxPending}</em>
                ) : null}
              </NavLink>
            )
          })}
        </nav>

        <div className="vendor-sidebar-foot">
          <Link
            to="/vendor/help"
            className="vendor-nav-link"
            onClick={(e) => guardNav(e, '/vendor/help')}
          >
            <HelpIcon />
            <span>{t('vendor.help')}</span>
          </Link>
          <button type="button" className="vendor-nav-link" onClick={onLogout}>
            <LogoutIcon />
            <span>{t('vendor.logout')}</span>
          </button>
        </div>
      </aside>

      <div className="vendor-main">
        <header className="vendor-topbar">
          <button
            type="button"
            className="vendor-menu-btn"
            aria-label={t('vendor.openMenu')}
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
          >
            <MenuIcon />
          </button>
          <div className="vendor-topbar-heading">
            <h1>{t(titleKey)}</h1>
            <button
              type="button"
              className={`vendor-open-toggle status-${storeStatus}`}
              aria-label={t('vendor.storeStatusCycle')}
              onClick={onToggleOpen}
            >
              <span className="vendor-open-dot" aria-hidden="true" />
              <span className="vendor-open-label">{t(`vendor.status.${storeStatus}`)}</span>
            </button>
          </div>
          <VendorSearch storeId={activeStore?.id} vendorType={vendorType} role={role} />
          <div className="vendor-lang-top" role="group" aria-label={t('vendor.profile.language')}>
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
          <VendorNotifPanel storeId={activeStore?.id} />
          <VendorProfileMenu session={session} vendorType={vendorType} />
        </header>

        <div className="vendor-content">
          {suspended ? (
            <div className="admin-coming card" role="alert">
              <h2>{t('admin.vendorSuspended.title')}</h2>
              <p className="muted">{t('admin.vendorSuspended.text')}</p>
            </div>
          ) : (
            <>
              <VendorUnverifiedBanner />
              {vendorType === 'pharmacy' && !pharmacistOnShift ? (
                <div className="vub rejected" role="status">
                  <div>
                    <strong>{t('vendor.pharmacy.pausedTitle')}</strong>
                    <p className="muted">{t('vendor.pharmacy.pausedText')}</p>
                  </div>
                  <Link to="/vendor/pharmacists" className="btn btn-sm btn-secondary">
                    {t('vendor.nav.pharmacists')}
                  </Link>
                </div>
              ) : null}
              <Outlet
                context={{
                  store: activeStore,
                  session,
                  clearDirty,
                  vendorType,
                  verification,
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function VendorLayout() {
  return (
    <VendorDirtyProvider>
      <VendorLayoutInner />
    </VendorDirtyProvider>
  )
}

export default VendorLayout
