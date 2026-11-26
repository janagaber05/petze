import { useEffect, useState, useSyncExternalStore } from 'react'
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import {
  BagIcon,
  BellIcon,
  CloseIcon,
  DocIcon,
  DogIcon,
  GearIcon,
  HeartIcon,
  InfoIcon,
  MenuIcon,
  OfferIcon,
  PawIcon,
  PhoneIcon,
  ReceiptIcon,
  StarIcon,
  StoreIcon,
  VerifiedIcon,
  WalletIcon,
} from '../components/Icons.jsx'
import PetzeLogo from '../components/PetzeLogo.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAdminSession, subscribeAdminAuth } from '../data/adminAuth.js'
import { getApprovalCounts, subscribeAdminApprovals, getAdminApprovalsRevision } from '../data/adminApprovals.js'
import {
  getAdminSettingsRevision,
  isMaintenanceMode,
  subscribeAdminSettings,
} from '../data/adminSettings.js'
import { canAccessAdminNav, navIdsForAdminRole, pathToAdminNavId } from '../data/adminRoles.js'
import AdminProfileMenu from './AdminProfileMenu.jsx'
import AdminSearch from './AdminSearch.jsx'
import '../vendor/VendorLayout.css'
import '../vendor/VendorChrome.css'
import './AdminPanel.css'

const NAV_META = {
  dashboard: { to: '/admin', end: true, icon: StoreIcon, labelKey: 'admin.nav.dashboard' },
  approvals: { to: '/admin/approvals', icon: VerifiedIcon, labelKey: 'admin.nav.approvals', badge: true },
  users: { to: '/admin/users', icon: PawIcon, labelKey: 'admin.nav.users' },
  vendors: { to: '/admin/vendors', icon: BagIcon, labelKey: 'admin.nav.vendors' },
  providers: { to: '/admin/providers', icon: HeartIcon, labelKey: 'admin.nav.providers' },
  orders: { to: '/admin/orders', icon: ReceiptIcon, labelKey: 'admin.nav.orders' },
  issues: { to: '/admin/issues', icon: InfoIcon, labelKey: 'admin.nav.issues' },
  reports: { to: '/admin/reports', icon: DocIcon, labelKey: 'admin.nav.reports' },
  marketplace: { to: '/admin/marketplace', icon: DogIcon, labelKey: 'admin.nav.marketplace' },
  lostFound: { to: '/admin/lost-found', icon: PawIcon, labelKey: 'admin.nav.lostFound' },
  sos: { to: '/admin/sos', icon: PhoneIcon, labelKey: 'admin.nav.sos' },
  finance: { to: '/admin/finance', icon: WalletIcon, labelKey: 'admin.nav.finance' },
  payouts: { to: '/admin/payouts', icon: WalletIcon, labelKey: 'admin.nav.payouts' },
  reviews: { to: '/admin/reviews', icon: StarIcon, labelKey: 'admin.nav.reviews' },
  content: { to: '/admin/content', icon: OfferIcon, labelKey: 'admin.nav.content' },
  broadcasts: { to: '/admin/broadcasts', icon: BellIcon, labelKey: 'admin.nav.broadcasts' },
  settings: { to: '/admin/settings', icon: GearIcon, labelKey: 'admin.nav.settings' },
}

const titles = Object.fromEntries(
  Object.entries(NAV_META).map(([, meta]) => [meta.to, meta.labelKey]),
)

function AdminLayout() {
  const { t, locale, setLocale } = useLocale()
  const { pathname } = useLocation()
  const { showToast } = useToast()
  const session = useSyncExternalStore(subscribeAdminAuth, getAdminSession, getAdminSession)
  useSyncExternalStore(subscribeAdminApprovals, getAdminApprovalsRevision, getAdminApprovalsRevision)
  useSyncExternalStore(subscribeAdminSettings, getAdminSettingsRevision, getAdminSettingsRevision)
  const role = session.role || 'super'
  const navId = pathToAdminNavId(pathname)
  const allowed = canAccessAdminNav(role, navId)
  const approvalCount = Object.values(getApprovalCounts()).reduce((s, n) => s + n, 0)
  const [navOpen, setNavOpen] = useState(false)

  useEffect(() => {
    if (allowed || !navId) return
    showToast(t('admin.routeBlocked'))
  }, [allowed, navId, pathname, showToast, t])

  useEffect(() => {
    setNavOpen(false)
  }, [pathname])

  if (navId && !allowed) {
    return <Navigate to="/admin" replace />
  }

  const titleKey = titles[pathname] || (navId && NAV_META[navId]?.labelKey) || 'admin.nav.dashboard'
  const navItems = navIdsForAdminRole(role)
    .map((id) => ({ id, ...NAV_META[id] }))
    .filter((item) => item.to)

  return (
    <div className={`vendor-shell admin-shell${navOpen ? ' nav-open' : ''}`}>
      <button
        type="button"
        className="vendor-nav-scrim"
        aria-label={t('common.close')}
        onClick={() => setNavOpen(false)}
      />
      <aside className="vendor-sidebar" aria-label={t('admin.nav.label')}>
        <div className="vendor-sidebar-top">
          <div className="vendor-brand">
            <PetzeLogo size={36} className="vendor-logo" />
            <span className="vendor-brand-tag">{t('admin.brand')}</span>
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
        <nav className="vendor-nav">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink key={item.id} to={item.to} end={item.end} className="vendor-nav-link">
                <Icon />
                <span>{t(item.labelKey)}</span>
                {item.badge && approvalCount > 0 ? (
                  <em className="vendor-badge">{approvalCount}</em>
                ) : null}
              </NavLink>
            )
          })}
        </nav>
      </aside>

      <div className="vendor-main">
        <header className="vendor-topbar">
          <button
            type="button"
            className="vendor-menu-btn"
            aria-label={t('admin.nav.label')}
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
          >
            <MenuIcon />
          </button>
          <h1>{t(titleKey)}</h1>
          <AdminSearch />
          <div className="vendor-lang-top" role="group" aria-label={t('admin.nav.settings')}>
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
          <button type="button" className="vendor-icon-btn" aria-label={t('admin.notifs')}>
            <BellIcon />
          </button>
          <AdminProfileMenu />
        </header>

        <main className="vendor-content">
          {isMaintenanceMode() ? (
            <div className="admin-maint-banner" role="status">
              {t('admin.settings.maintBanner')}
            </div>
          ) : null}
          <Outlet context={{ session, role }} />
        </main>
      </div>
    </div>
  )
}

export default AdminLayout
