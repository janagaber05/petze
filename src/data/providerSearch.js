/** Lightweight panel search — pages & pets filtered by caller ACL. */

const PAGE_ITEMS = [
  { id: 'dash', titleKey: 'provider.nav.dashboard', to: '/provider', navId: 'dashboard' },
  { id: 'profile', titleKey: 'provider.nav.profile', to: '/provider/profile', navId: 'profile' },
  { id: 'services', titleKey: 'provider.nav.services', to: '/provider/services', navId: 'services' },
  { id: 'team', titleKey: 'provider.nav.team', to: '/provider/team', navId: 'team' },
  { id: 'hours', titleKey: 'provider.nav.hours', to: '/provider/hours', navId: 'hours' },
  { id: 'reviews', titleKey: 'provider.nav.reviews', to: '/provider/reviews', navId: 'reviews' },
  { id: 'analytics', titleKey: 'provider.nav.analytics', to: '/provider/analytics', navId: 'analytics' },
  { id: 'adoptions', titleKey: 'provider.nav.adoptions', to: '/provider/adoptions', navId: 'adoptions' },
  {
    id: 'notifications',
    titleKey: 'provider.nav.notifications',
    to: '/provider/notifications',
    navId: 'notifications',
  },
  { id: 'settings', titleKey: 'provider.nav.settings', to: '/provider/settings', navId: 'settings' },
  { id: 'help', titleKey: 'provider.help', to: '/provider/help', navId: 'help' },
]

export function searchProviderPages(query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return []
  return PAGE_ITEMS.filter((item) => {
    const hay = `${item.id} ${item.to} ${item.navId}`.toLowerCase()
    return hay.includes(q) || item.titleKey.toLowerCase().includes(q)
  }).map((item) => ({
    id: item.id,
    titleKey: item.titleKey,
    to: item.to,
    navId: item.navId,
  }))
}
