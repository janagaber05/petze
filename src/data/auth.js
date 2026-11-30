/**
 * Customer auth facade.
 * VITE_USE_MOCK=true → localStorage demo (unchanged).
 * Live → Supabase phone OTP via src/services/auth.service.js
 */
import { useLiveBackend } from '../lib/env.js'
import * as AuthService from '../services/auth.service.js'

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
let liveBound = false

function notify() {
  listeners.forEach((listener) => listener())
}

function applyLiveSession(profile, user) {
  const mapped = AuthService.profileToCustomerSession(profile, user)
  session = {
    ...defaultSession,
    ...mapped,
    knownPhones: session.knownPhones || [],
  }
  // Live session lives in Supabase; don't persist mock storage as source of truth
  notify()
  return session
}

function syncLiveFromAuth() {
  const { user, profile, ready, profileReady } = AuthService.getAuthState()
  if (!ready || !profileReady) return
  if (!user) {
    session = { ...defaultSession, knownPhones: session.knownPhones || [] }
    notify()
    return
  }
  applyLiveSession(profile, user)
}

function bindLiveAuth() {
  if (liveBound || !useLiveBackend()) return
  liveBound = true
  AuthService.subscribeAuthState(() => {
    syncLiveFromAuth()
  })
  syncLiveFromAuth()
}

export function subscribeAuth(listener) {
  listeners.add(listener)
  if (useLiveBackend()) bindLiveAuth()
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
  if (!useLiveBackend()) writeJson(STORAGE_KEY, session)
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

/** Send SMS OTP (live) or no-op success (mock). */
export async function requestCustomerOtp(localPhone) {
  const phone = normalizeEgyptPhone(localPhone)
  if (!isValidEgyptPhone(phone)) return { ok: false, error: 'invalid' }
  updateAuthDraft({ phoneLocal: phone })
  if (!useLiveBackend()) return { ok: true, demoCode: OTP_CODE }
  return AuthService.requestPhoneOtp(phone)
}

/** Mock-only instant login; live path uses verifyCustomerOtp. */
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

/** Verify SMS OTP and hydrate session (live). Mock checks OTP_CODE. */
export async function verifyCustomerOtp(localPhone, code) {
  const phone = normalizeEgyptPhone(localPhone)
  if (!useLiveBackend()) {
    if (String(code || '').trim() !== OTP_CODE) return { ok: false, error: 'invalid' }
    const next = loginWithPhone(phone)
    return { ok: true, session: next }
  }
  const result = await AuthService.verifyPhoneOtp(phone, code)
  if (!result.ok) return result
  const next = applyLiveSession(result.profile, result.session.user)
  return { ok: true, session: next }
}

export async function completeProfile(profile) {
  session = {
    ...session,
    firstName: profile.firstName || '',
    lastName: profile.lastName || '',
    email: profile.email || '',
    avatar: profile.avatar || '',
  }
  if (!useLiveBackend()) {
    writeJson(STORAGE_KEY, session)
    notify()
    return session
  }
  const userId = AuthService.getAuthState().user?.id || session.userId
  if (!userId) {
    notify()
    return session
  }
  const display = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim()
  const updated = await AuthService.updateProfile(userId, {
    first_name: profile.firstName || null,
    last_name: profile.lastName || null,
    display_name: display || null,
    email: profile.email || null,
    avatar_url: profile.avatar || null,
  })
  return applyLiveSession(updated, AuthService.getAuthState().user)
}

export async function completePermissions({ locationAllowed, notificationsAllowed }) {
  session = {
    ...session,
    locationAllowed: Boolean(locationAllowed),
    notificationsAllowed: Boolean(notificationsAllowed),
  }
  if (!useLiveBackend()) {
    writeJson(STORAGE_KEY, session)
    notify()
    return session
  }
  const userId = AuthService.getAuthState().user?.id || session.userId
  if (!userId) {
    notify()
    return session
  }
  const updated = await AuthService.updateProfile(userId, {
    location_allowed: Boolean(locationAllowed),
    notifications_allowed: Boolean(notificationsAllowed),
  })
  return applyLiveSession(updated, AuthService.getAuthState().user)
}

export async function markLanguageChosen() {
  if (!useLiveBackend()) return updateAuthSession({ languageChosen: true })
  const userId = AuthService.getAuthState().user?.id || session.userId
  session = { ...session, languageChosen: true }
  if (!userId) {
    notify()
    return session
  }
  const updated = await AuthService.updateProfile(userId, { language_chosen: true })
  return applyLiveSession(updated, AuthService.getAuthState().user)
}

export async function markWelcomeDone() {
  if (!useLiveBackend()) return updateAuthSession({ welcomeDone: true })
  const userId = AuthService.getAuthState().user?.id || session.userId
  session = { ...session, welcomeDone: true }
  if (!userId) {
    notify()
    return session
  }
  const updated = await AuthService.updateProfile(userId, { welcome_done: true })
  return applyLiveSession(updated, AuthService.getAuthState().user)
}

export async function markOnboardingDone() {
  const phone = session.phone
  const known = new Set(session.knownPhones || [])
  if (phone) known.add(phone)
  session = {
    ...session,
    onboardingDone: true,
    knownPhones: [...known],
    isExistingUser: true,
  }
  clearAuthDraft()
  if (!useLiveBackend()) {
    writeJson(STORAGE_KEY, session)
    notify()
    return session
  }
  const userId = AuthService.getAuthState().user?.id || session.userId
  if (!userId) {
    notify()
    return session
  }
  const updated = await AuthService.updateProfile(userId, { onboarding_done: true })
  return applyLiveSession(updated, AuthService.getAuthState().user)
}

export async function logout() {
  if (useLiveBackend()) {
    await AuthService.signOut()
  }
  session = {
    ...session,
    loggedIn: false,
  }
  if (!useLiveBackend()) writeJson(STORAGE_KEY, session)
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
