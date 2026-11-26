const STORAGE_KEY = 'petze.auth'
const DRAFT_KEY = 'petze.auth.draft'
const listeners = new Set()

const defaultSession = {
  loggedIn: false,
  onboardingDone: false,
  languageChosen: false,
  welcomeDone: false,
  isExistingUser: false,
  phone: '',
  phoneDisplay: '',
  firstName: '',
  lastName: '',
  email: '',
  avatar: '',
  locationAllowed: false,
  notificationsAllowed: false,
  knownPhones: [],
}

const defaultDraft = {
  phoneLocal: '',
  otp: '',
  firstName: '',
  lastName: '',
  email: '',
  avatar: '',
  locationAllowed: false,
  notificationsAllowed: false,
  pet: null,
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { ...fallback }
    return { ...fallback, ...JSON.parse(raw) }
  } catch {
    return { ...fallback }
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

let session = readJson(STORAGE_KEY, defaultSession)
let draft = readJson(DRAFT_KEY, defaultDraft)

function notify() {
  listeners.forEach((listener) => listener())
}

export function subscribeAuth(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAuthSession() {
  return session
}

export function getAuthDraft() {
  return draft
}

export function isLoggedIn() {
  return Boolean(session.loggedIn)
}

export function isOnboardingDone() {
  return Boolean(session.onboardingDone)
}

export function updateAuthSession(patch) {
  session = { ...session, ...patch }
  writeJson(STORAGE_KEY, session)
  notify()
  return session
}

export function updateAuthDraft(patch) {
  draft = { ...draft, ...patch }
  writeJson(DRAFT_KEY, draft)
  notify()
  return draft
}

export function clearAuthDraft() {
  draft = { ...defaultDraft }
  writeJson(DRAFT_KEY, draft)
  notify()
  return draft
}

export function normalizeEgyptPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (digits.startsWith('20') && digits.length >= 12) return `0${digits.slice(2, 12)}`
  if (digits.startsWith('01') && digits.length >= 11) return digits.slice(0, 11)
  if (digits.startsWith('1') && digits.length >= 10) return `0${digits.slice(0, 10)}`
  return digits
}

export function isValidEgyptPhone(raw) {
  return /^01[0125]\d{8}$/.test(normalizeEgyptPhone(raw))
}

export function formatPhoneDisplay(local) {
  const normalized = normalizeEgyptPhone(local)
  if (normalized.length !== 11) return `+20 ${normalized}`
  return `+20 ${normalized.slice(1, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`
}

export function maskPhoneDisplay(local) {
  const normalized = normalizeEgyptPhone(local)
  if (normalized.length !== 11) return formatPhoneDisplay(normalized)
  return `+20 ${normalized.slice(1, 4)} *** ${normalized.slice(7)}`
}

export function loginWithPhone(localPhone) {
  const phone = normalizeEgyptPhone(localPhone)
  const known = session.knownPhones || []
  const isExistingUser = known.includes(phone)
  session = {
    ...session,
    loggedIn: true,
    phone,
    phoneDisplay: formatPhoneDisplay(phone),
    isExistingUser,
    onboardingDone: isExistingUser ? true : session.onboardingDone,
  }
  writeJson(STORAGE_KEY, session)
  notify()
  return session
}

export function completeProfile(profile) {
  session = {
    ...session,
    firstName: profile.firstName || '',
    lastName: profile.lastName || '',
    email: profile.email || '',
    avatar: profile.avatar || '',
  }
  writeJson(STORAGE_KEY, session)
  notify()
  return session
}

export function completePermissions({ locationAllowed, notificationsAllowed }) {
  session = {
    ...session,
    locationAllowed: Boolean(locationAllowed),
    notificationsAllowed: Boolean(notificationsAllowed),
  }
  writeJson(STORAGE_KEY, session)
  notify()
  return session
}

export function markLanguageChosen() {
  return updateAuthSession({ languageChosen: true })
}

export function markWelcomeDone() {
  return updateAuthSession({ welcomeDone: true })
}

export function markOnboardingDone() {
  const phone = session.phone
  const known = new Set(session.knownPhones || [])
  if (phone) known.add(phone)
  session = {
    ...session,
    onboardingDone: true,
    knownPhones: [...known],
    isExistingUser: true,
  }
  writeJson(STORAGE_KEY, session)
  clearAuthDraft()
  notify()
  return session
}

export function logout() {
  session = {
    ...session,
    loggedIn: false,
  }
  writeJson(STORAGE_KEY, session)
  clearAuthDraft()
  notify()
  return session
}

export const OTP_CODE = '123456'

export const onboardingSlides = [
  {
    id: 'market',
    title: 'Buy, adopt & swap safely',
    caption: 'Verified sellers and vet-checked pets',
    photo: '/photos/feature-pup.jpg',
  },
  {
    id: 'order',
    title: 'Order to your door',
    caption: 'Food, meals and supplies in 30 min',
    photo: '/photos/food.jpg',
  },
  {
    id: 'help',
    title: 'Help when it matters',
    caption: 'Emergency vets and lost pet alerts near you',
    photo: '/photos/max.jpg',
  },
]

export const petTypeOptions = [
  { id: 'dog', label: 'Dog' },
  { id: 'cat', label: 'Cat' },
  { id: 'bird', label: 'Bird' },
  { id: 'other', label: 'Other' },
]

export const breedSuggestions = [
  'Siberian Husky',
  'Golden Retriever',
  'German Shepherd',
  'Labrador Retriever',
  'Beagle',
  'Mixed breed',
  'Persian',
  'Siamese',
  'British Shorthair',
  'Maine Coon',
  'Budgerigar',
  'Cockatiel',
  'African Grey',
]

export const allergyChips = [
  'Chicken',
  'Beef',
  'Dairy',
  'Wheat',
  'Fish',
  'Pollen',
  'Dust',
  'None',
]

export function getResumeOnboardingPath() {
  if (!session.languageChosen) return '/welcome/language'
  if (!session.welcomeDone) return '/welcome'
  if (!session.loggedIn) return '/auth/phone'
  if (session.onboardingDone) return '/'
  if (!session.firstName) return '/auth/name'
  if (!draft.permissionsSeen) return '/auth/permissions'
  return '/pets/new?onboarding=1'
}

export function getSplashNextPath() {
  if (session.loggedIn && session.onboardingDone) return '/'
  return getResumeOnboardingPath()
}
