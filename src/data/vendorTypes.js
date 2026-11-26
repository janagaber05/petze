/** Vendor business types, nav visibility, and role permissions */

export const VENDOR_TYPES = ['kitchen', 'store', 'pharmacy', 'kennel']

export const VENDOR_ROLES = ['Owner', 'Manager', 'Staff', 'Pharmacist']

const ORDER_NAV = [
  'dashboard',
  'orders',
  'issues',
  'menu',
  'promotions',
  'inventory',
  'analytics',
  'payouts',
  'reviews',
  'settings',
]

const KENNEL_NAV = [
  'dashboard',
  'listings',
  'parents',
  'litters',
  'health',
  'chats',
  'requests',
  'analytics',
  'payouts',
  'reviews',
  'settings',
]

const PHARMACY_NAV = [
  'dashboard',
  'orders',
  'issues',
  'prescriptions',
  'menu',
  'inventory',
  'promotions',
  'reviews',
  'analytics',
  'payouts',
  'pharmacists',
  'settings',
]

/** Signup document ids per business type (labels via vendor.signup.docs.*) */
export const VENDOR_SIGNUP_DOCS = {
  store: ['commercialRegister', 'taxCard'],
  kitchen: ['commercialRegister', 'foodSafety'],
  pharmacy: ['pharmacyLicense', 'pharmacistLicense'],
  kennel: ['commercialRegister', 'vetInspection'],
}

export function resolveVendorType(store) {
  if (!store) return 'store'
  if (store.vendorType) return store.vendorType
  if (store.kind === 'kennel' || store.category === 'Kennel') return 'kennel'
  if (store.kind === 'pharmacy' || store.category === 'Pharmacy') return 'pharmacy'
  if (store.kind === 'kitchen' || store.category === 'Pet Kitchen') return 'kitchen'
  return 'store'
}

export function navIdsForType(vendorType) {
  if (vendorType === 'kennel') return KENNEL_NAV
  if (vendorType === 'pharmacy') return PHARMACY_NAV
  return ORDER_NAV
}

/**
 * Owner: everything for the type
 * Manager: everything except payouts (team managed inside settings)
 * Staff: dashboard, orders, chats (+ prescriptions only if Pharmacist)
 * Pharmacist: staff + prescriptions
 */
export function navIdsForRole(vendorType, role) {
  const base = navIdsForType(vendorType)
  const r = role || 'Owner'
  if (r === 'Owner') return base
  if (r === 'Manager') return base.filter((id) => id !== 'payouts')
  if (r === 'Pharmacist') {
    return base.filter((id) => ['dashboard', 'orders', 'prescriptions', 'chats'].includes(id))
  }
  // Staff
  return base.filter((id) => {
    if (id === 'prescriptions') return false
    return ['dashboard', 'orders', 'chats', 'requests'].includes(id)
  })
}

export function canManageTeam(role) {
  return role === 'Owner'
}

export function canAccessNavId(vendorType, role, navId) {
  if (navId === 'help' || navId === 'verification') return true
  if (!navId) return true
  return navIdsForRole(vendorType, role).includes(navId)
}

/** Map a vendor pathname to its primary nav id (or special ids). */
export function pathToNavId(pathname) {
  const path = String(pathname || '')
  if (path === '/vendor' || path === '/vendor/') return 'dashboard'
  if (path.startsWith('/vendor/help')) return 'help'
  if (path.startsWith('/vendor/verification')) return 'verification'
  const ids = [
    'orders',
    'issues',
    'menu',
    'promotions',
    'inventory',
    'prescriptions',
    'pharmacists',
    'listings',
    'parents',
    'litters',
    'health',
    'chats',
    'requests',
    'analytics',
    'payouts',
    'reviews',
    'settings',
  ]
  for (const id of ids) {
    if (path.startsWith(`/vendor/${id}`)) return id
  }
  return null
}

export function typeLabelKey(vendorType) {
  return `vendor.type.${vendorType}`
}

/** Actions blocked while verification is pending/rejected */
export const RESTRICTED_WHILE_UNVERIFIED = new Set([
  'accept-order',
  'publish-product',
  'create-promo',
  'request-payout',
  'publish-listing',
])

export function isVendorVerified(status) {
  return status === 'approved'
}

export function canVendorAct(status, action) {
  if (isVendorVerified(status)) return true
  return !RESTRICTED_WHILE_UNVERIFIED.has(action)
}
