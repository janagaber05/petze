/** Service provider types and nav visibility (contact-only panel). */

export const PROVIDER_TYPES = ['vet', 'groomer', 'boarding', 'shelter', 'trainer']

const CATEGORY_TO_TYPE = {
  vets: 'vet',
  groomers: 'groomer',
  boarding: 'boarding',
  shelters: 'shelter',
  training: 'trainer',
}

const BASE_NAV = [
  'dashboard',
  'profile',
  'services',
  'hours',
  'reviews',
  'analytics',
  'notifications',
  'settings',
]

const TEAM_TYPES = new Set(['vet', 'groomer', 'trainer', 'boarding'])

export function resolveProviderType(provider) {
  if (!provider) return 'vet'
  if (provider.providerType) return provider.providerType
  return CATEGORY_TO_TYPE[provider.category] || 'vet'
}

export const PROVIDER_ROLES = ['Owner', 'Manager', 'Staff', 'Vet']

/** Roles a panel actor may assign. Managers: staff only. Owner: all. */
export function providerRolesForActor(actorRole) {
  const r = actorRole || 'Owner'
  if (r === 'Owner') return PROVIDER_ROLES
  if (r === 'Manager') return ['Staff']
  return []
}

export function navIdsForProviderType(providerType) {
  const nav = [...BASE_NAV]
  if (TEAM_TYPES.has(providerType)) {
    nav.splice(3, 0, 'team')
  }
  if (providerType === 'shelter') {
    nav.splice(4, 0, 'adoptions')
  }
  if (providerType === 'vet') {
    const hoursIdx = nav.indexOf('hours')
    nav.splice(hoursIdx >= 0 ? hoursIdx + 1 : nav.length, 0, 'medicalRequests')
  }
  return nav
}

/**
 * Owner / Manager: full type nav
 * Vet: Dashboard, Reviews, Hours, Verification requests
 * Staff: Dashboard, Reviews, Hours, Help (+ notifications for alerts)
 */
export function navIdsForProviderRole(providerType, role) {
  const base = navIdsForProviderType(providerType)
  const r = role || 'Owner'
  if (r === 'Owner' || r === 'Manager') return base
  if (r === 'Vet') {
    return base.filter((id) =>
      ['dashboard', 'reviews', 'hours', 'medicalRequests'].includes(id),
    )
  }
  // Staff: Dashboard, Reviews, Hours, Help (+ notifications via bell)
  return base.filter((id) => ['dashboard', 'reviews', 'hours'].includes(id))
}

export function canAccessProviderNavId(providerType, navId, role = 'Owner') {
  if (navId === 'help' || navId === 'verification' || navId === 'notifications') return true
  if (!navId) return true
  return navIdsForProviderRole(providerType, role).includes(navId)
}

export function canManageProviderTeam(role) {
  return role === 'Owner' || role === 'Manager'
}

/** Map a provider pathname to its primary nav id (or special ids). */
export function pathToProviderNavId(pathname) {
  const path = String(pathname || '')
  if (path === '/provider' || path === '/provider/') return 'dashboard'
  if (path.startsWith('/provider/help')) return 'help'
  if (path.startsWith('/provider/verification')) return 'verification'
  if (path.startsWith('/provider/medical-requests')) return 'medicalRequests'
  const ids = [
    'profile',
    'services',
    'team',
    'hours',
    'reviews',
    'analytics',
    'adoptions',
    'notifications',
    'settings',
  ]
  for (const id of ids) {
    if (path.startsWith(`/provider/${id}`)) return id
  }
  return null
}

export function typeLabelKey(providerType) {
  return `provider.type.${providerType}`
}

/** Doc ids per type. Labels via provider.signup.docs.*; optional marked in SIGNUP_DOC_OPTIONAL. */
export const SIGNUP_DOCS = {
  vet: ['clinicLicense', 'vetSyndicate'],
  groomer: ['commercialRegister'],
  boarding: ['commercialRegister', 'facilityPhotos', 'vetOnCall'],
  shelter: ['ngoRegistration'],
  trainer: ['nationalId', 'trainingCert'],
}

export const SIGNUP_DOC_OPTIONAL = new Set(['vetOnCall', 'trainingCert'])

export function requiredSignupDocs(providerType) {
  return (SIGNUP_DOCS[providerType] || []).filter((id) => !SIGNUP_DOC_OPTIONAL.has(id))
}

export const PROFILE_TAG_OPTS = [
  'homeVisits',
  'emergency',
  'arabic',
  'english',
  'certifiedTrainer',
]

export const SHELTER_HELP_OPTS = ['volunteer', 'foster', 'donate']

export const RESTRICTED_WHILE_UNVERIFIED = new Set([
  'publish-profile',
  'toggle-emergency',
  'reply-review',
  'publish-adoption',
])

export function isProviderVerified(status) {
  return status === 'approved'
}

export function canProviderAct(status, action) {
  if (isProviderVerified(status)) return true
  return !RESTRICTED_WHILE_UNVERIFIED.has(action)
}
