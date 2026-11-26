/** Nav ACL for Super Admin roles. */

export const ADMIN_NAV_IDS = [
  'dashboard',
  'approvals',
  'users',
  'vendors',
  'providers',
  'orders',
  'issues',
  'reports',
  'marketplace',
  'lostFound',
  'sos',
  'finance',
  'payouts',
  'reviews',
  'content',
  'broadcasts',
  'settings',
]

/** All admin pages are live after Part 3. */
export const ADMIN_LIVE_NAV = new Set(ADMIN_NAV_IDS)

const ROLE_NAV = {
  super: ADMIN_NAV_IDS,
  operations: [
    'dashboard',
    'approvals',
    'vendors',
    'providers',
    'orders',
    'issues',
    'marketplace',
    'lostFound',
    'sos',
    'content',
    'broadcasts',
  ],
  support: [
    'dashboard',
    'users',
    'issues',
    'reports',
    'marketplace',
    'lostFound',
    'reviews',
  ],
  finance: ['dashboard', 'finance', 'payouts', 'vendors', 'providers'],
}

export function navIdsForAdminRole(role) {
  return ROLE_NAV[role] || ROLE_NAV.super
}

export function canAccessAdminNav(role, navId) {
  if (!navId) return true
  return navIdsForAdminRole(role).includes(navId)
}

export function pathToAdminNavId(pathname) {
  if (!pathname?.startsWith('/admin')) return null
  if (pathname === '/admin' || pathname === '/admin/') return 'dashboard'
  const seg = pathname.split('/')[2]
  const map = {
    approvals: 'approvals',
    users: 'users',
    vendors: 'vendors',
    providers: 'providers',
    orders: 'orders',
    issues: 'issues',
    reports: 'reports',
    marketplace: 'marketplace',
    'lost-found': 'lostFound',
    sos: 'sos',
    finance: 'finance',
    payouts: 'payouts',
    reviews: 'reviews',
    content: 'content',
    broadcasts: 'broadcasts',
    settings: 'settings',
  }
  return map[seg] || null
}
