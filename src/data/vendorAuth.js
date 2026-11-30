/**
 * Vendor panel auth facade.
 * Mock: demo account + localStorage. Live: email/password + verification_applications.
 */
import { useLiveBackend } from '../lib/env.js'
import * as AuthService from '../services/auth.service.js'

const STORAGE_KEY = 'petze.vendor.auth'
const listeners = new Set()

export const vendorDemoAccount = {
  email: 'kitchen@pawskitchen.eg',
  phone: '01001234567',
  password: 'petze123',
  otp: '1234',
  name: 'Sara Hassan',
  role: 'Owner',
  avatar: '/photos/seller1.jpg',
  storeIds: ['nile-pharmacy', 'paws-kitchen', 'pet-mart', 'nilegold-kennel'],
  defaultStoreId: 'nile-pharmacy',
  verificationStatus: 'approved',
}

const defaultSession = {
  loggedIn: false,
  email: '',
  phone: '',
  name: '',
  role: '',
  avatar: '',
  storeIds: [],
  activeStoreId: null,
  remember: true,
  verificationStatus: 'approved',
}

function readSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...defaultSession }
    return { ...defaultSession, ...JSON.parse(raw) }
  } catch {
    return { ...defaultSession }
  }
}

let session = readSession()
let pendingOtp = null
let signupDraft = null
let liveBound = false

function writeSession() {
  try {
    if (session.remember) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    /* ignore */
  }
}

function notify() {
  listeners.forEach((listener) => listener())
}

async function hydrateLiveVendor() {
  const { user, profile, ready, profileReady } = AuthService.getAuthState()
  if (!ready || !profileReady) return
  if (!user || !profile) {
    session = { ...defaultSession, remember: session.remember }
    notify()
    return
  }

  const roleOk = profile.role === 'vendor'
  const requested = profile.requested_role === 'vendor'
  let storeIds = []
  try {
    storeIds = await AuthService.listStoreMemberships(user.id)
  } catch {
    storeIds = []
  }
  let verificationStatus = 'approved'
  let rejectionReason = null
  let businessName = ''
  try {
    const app =
      (await AuthService.fetchLatestVerification(user.id, 'vendor')) ||
      (await AuthService.fetchLatestVerification(user.id, 'kennel'))
    if (app) {
      verificationStatus = app.status === 'approved' ? 'approved' : app.status
      rejectionReason = app.reject_reason || null
      businessName = app.business_name || ''
    } else if (!roleOk) {
      verificationStatus = requested ? 'pending' : 'pending'
    }
  } catch {
    /* ignore */
  }

  const allowed =
    roleOk ||
    requested ||
    verificationStatus === 'pending' ||
    verificationStatus === 'rejected'

  if (!allowed && !roleOk) {
    session = { ...defaultSession, remember: session.remember }
    notify()
    return
  }

  session = {
    loggedIn: true,
    email: profile.email || user.email || '',
    phone: AuthService.toLocalEgypt(profile.phone || ''),
    name:
      profile.display_name ||
      [profile.first_name, profile.last_name].filter(Boolean).join(' ') ||
      businessName ||
      'Partner',
    role: roleOk ? 'Owner' : 'Owner',
    avatar: profile.avatar_url || '/photos/avatar.jpg',
    storeIds,
    activeStoreId: storeIds[0] || null,
    remember: true,
    verificationStatus: roleOk && storeIds.length ? 'approved' : verificationStatus,
    rejectionReason,
    businessName,
    userId: user.id,
    profileRole: profile.role,
  }
  notify()
}

function bindLive() {
  if (liveBound || !useLiveBackend()) return
  liveBound = true
  AuthService.subscribeAuthState(() => {
    hydrateLiveVendor()
  })
  hydrateLiveVendor()
}

export function subscribeVendorAuth(listener) {
  listeners.add(listener)
  if (useLiveBackend()) bindLive()
  return () => listeners.delete(listener)
}

export function getVendorSession() {
  return session
}

export function isVendorLoggedIn() {
  return Boolean(session.loggedIn)
}

export function getVendorVerificationStatus() {
  return session.verificationStatus || 'approved'
}

export function setVendorVerificationStatus(status) {
  session = { ...session, verificationStatus: status }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

function applyDemoSession(remember, overrides = {}) {
  session = {
    loggedIn: true,
    email: vendorDemoAccount.email,
    phone: vendorDemoAccount.phone,
    name: vendorDemoAccount.name,
    role: vendorDemoAccount.role,
    avatar: vendorDemoAccount.avatar,
    storeIds: [...vendorDemoAccount.storeIds],
    activeStoreId: vendorDemoAccount.defaultStoreId,
    remember: Boolean(remember),
    verificationStatus: vendorDemoAccount.verificationStatus,
    ...overrides,
  }
  writeSession()
  notify()
  return { ok: true, session }
}

export async function vendorLogin({ identifier, password, remember = true }) {
  if (!useLiveBackend()) {
    const id = String(identifier || '').trim().toLowerCase()
    const pass = String(password || '')
    const emailMatch = id === vendorDemoAccount.email.toLowerCase()
    const phoneMatch = id.replace(/\D/g, '') === vendorDemoAccount.phone.replace(/\D/g, '')
    if ((!emailMatch && !phoneMatch) || pass !== vendorDemoAccount.password) {
      return { ok: false, error: 'invalid' }
    }
    return applyDemoSession(remember)
  }

  const email = String(identifier || '').trim().toLowerCase()
  if (!email.includes('@')) return { ok: false, error: 'invalid' }
  const result = await AuthService.signInWithEmail({ email, password })
  if (!result.ok) return { ok: false, error: 'invalid' }

  const profile = result.profile
  const roleOk = profile?.role === 'vendor'
  const requested = profile?.requested_role === 'vendor'
  const storeIds = await AuthService.listStoreMemberships(result.session.user.id).catch(() => [])
  const app =
    (await AuthService.fetchLatestVerification(result.session.user.id, 'vendor').catch(() => null)) ||
    (await AuthService.fetchLatestVerification(result.session.user.id, 'kennel').catch(() => null))

  if (!roleOk && !requested && !app) {
    await AuthService.signOut()
    return { ok: false, error: 'invalid' }
  }

  await hydrateLiveVendor()
  session = { ...session, remember: Boolean(remember) }
  return { ok: true, session }
}

/** Step 1 of OTP login — mock only; live uses email/password */
export function vendorRequestOtp(identifier) {
  if (useLiveBackend()) {
    return { ok: false, error: 'use_password' }
  }
  const id = String(identifier || '').trim().toLowerCase()
  const emailMatch = id === vendorDemoAccount.email.toLowerCase()
  const phoneMatch = id.replace(/\D/g, '') === vendorDemoAccount.phone.replace(/\D/g, '')
  if (!emailMatch && !phoneMatch) {
    return { ok: false, error: 'invalid' }
  }
  pendingOtp = {
    identifier: id,
    code: vendorDemoAccount.otp,
    sentAt: Date.now(),
  }
  return { ok: true, demoCode: vendorDemoAccount.otp }
}

export function vendorVerifyOtp({ code, remember = true }) {
  if (useLiveBackend()) return { ok: false, error: 'use_password' }
  if (!pendingOtp) return { ok: false, error: 'expired' }
  if (String(code || '').trim() !== pendingOtp.code) {
    return { ok: false, error: 'invalid' }
  }
  pendingOtp = null
  return applyDemoSession(remember)
}

export function getSignupDraft() {
  return signupDraft
}

export function setSignupDraft(draft) {
  signupDraft = { ...(signupDraft || {}), ...draft }
  return signupDraft
}

export function clearSignupDraft() {
  signupDraft = null
}

/** Completes signup → pending verification (no role elevation on client). */
export async function vendorCompleteSignup(draft) {
  const data = { ...(signupDraft || {}), ...draft }
  signupDraft = null

  if (!useLiveBackend()) {
    session = {
      loggedIn: true,
      email: data.email || '',
      phone: data.phone || '',
      name: data.contactName || data.businessName || 'Partner',
      role: 'Owner',
      avatar: '/photos/avatar.jpg',
      storeIds: ['nilegold-kennel'],
      activeStoreId: 'nilegold-kennel',
      remember: true,
      verificationStatus: 'pending',
      businessType: data.businessType || 'kennel',
      businessName: data.businessName || '',
    }
    writeSession()
    notify()
    return { ok: true, session }
  }

  const password = data.password || data.pass || ''
  if (!data.email || !password) {
    return { ok: false, error: 'missing_credentials' }
  }

  const kind = data.businessType === 'kennel' ? 'kennel' : 'vendor'
  const signUp = await AuthService.signUpWithEmail({
    email: data.email,
    password,
    metadata: {
      first_name: String(data.contactName || '').split(' ')[0] || '',
      last_name: String(data.contactName || '').split(' ').slice(1).join(' ') || '',
      phone: data.phone || '',
      requested_role: 'vendor',
    },
  })
  if (!signUp.ok) return { ok: false, error: signUp.error || 'signup_failed' }

  const userId = signUp.user.id
  await AuthService.updateProfile(userId, {
    first_name: String(data.contactName || '').split(' ')[0] || null,
    last_name: String(data.contactName || '').split(' ').slice(1).join(' ') || null,
    display_name: data.contactName || data.businessName || null,
  }).catch(() => null)

  await AuthService.createVerificationApplication({
    kind,
    subtype: data.businessType || null,
    business_name: data.businessName || 'Business',
    contact_name: data.contactName || null,
    email: data.email || null,
    phone: data.phone || null,
    area_label: data.area || null,
    address_line: data.address || null,
    payload: {
      businessNameAr: data.businessNameAr || null,
      zones: data.zones || [],
      docs: data.docs || {},
    },
  })

  await hydrateLiveVendor()
  return { ok: true, session }
}

export function vendorResubmitVerification(reasonNote) {
  session = {
    ...session,
    verificationStatus: 'pending',
    rejectionReason: null,
    resubmitNote: reasonNote || '',
  }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

export function vendorMarkRejected(reason) {
  session = {
    ...session,
    verificationStatus: 'rejected',
    rejectionReason: reason || 'Documents unclear — please re-upload trade license.',
  }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

export async function vendorLogout() {
  if (useLiveBackend()) await AuthService.signOut()
  session = { ...defaultSession, remember: session.remember }
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  notify()
}

export function setVendorActiveStore(storeId) {
  if (!session.storeIds.includes(storeId)) return session
  session = { ...session, activeStoreId: storeId }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

export function setVendorDemoRole(role) {
  const next = String(role || 'Owner')
  session = { ...session, role: next }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}
