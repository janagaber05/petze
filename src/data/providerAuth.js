/**
 * Provider panel auth facade.
 * Mock: demo account + localStorage. Live: email/password + verification_applications.
 */
import { useLiveBackend } from '../lib/env.js'
import * as AuthService from '../services/auth.service.js'

const STORAGE_KEY = 'petze.provider.auth'
const listeners = new Set()

export const providerDemoAccount = {
  email: 'clinic@pawsandclaws.eg',
  phone: '01001112233',
  password: 'petze123',
  otp: '1234',
  name: 'Dr. Hana Karim',
  role: 'Owner',
  avatar: '/photos/vet-hana.jpg',
  providerIds: ['vet-paws', 'groom-fluff', 'board-happy', 'shelter-hope', 'train-sit'],
  defaultProviderId: 'vet-paws',
  verificationStatus: 'approved',
}

const defaultSession = {
  loggedIn: false,
  email: '',
  phone: '',
  name: '',
  role: '',
  avatar: '',
  providerIds: [],
  activeProviderId: null,
  remember: true,
  verificationStatus: 'approved',
  providerType: 'vet',
  businessName: '',
  rejectionReason: null,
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
    if (session.remember) localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

function notify() {
  listeners.forEach((l) => l())
}

async function hydrateLiveProvider() {
  const { user, profile, ready, profileReady } = AuthService.getAuthState()
  if (!ready || !profileReady) return
  if (!user || !profile) {
    session = { ...defaultSession, remember: session.remember }
    notify()
    return
  }

  const roleOk = profile.role === 'service_provider'
  const requested = profile.requested_role === 'service_provider'
  let providerIds = []
  try {
    providerIds = await AuthService.listProviderMemberships(user.id)
  } catch {
    providerIds = []
  }

  let verificationStatus = roleOk && providerIds.length ? 'approved' : 'pending'
  let rejectionReason = null
  let businessName = ''
  let providerType = 'vet'
  try {
    const app = await AuthService.fetchLatestVerification(user.id, 'provider')
    if (app) {
      verificationStatus = app.status === 'approved' ? 'approved' : app.status
      rejectionReason = app.reject_reason || null
      businessName = app.business_name || ''
      providerType = app.subtype || 'vet'
    }
  } catch {
    /* ignore */
  }

  const allowed = roleOk || requested || Boolean(verificationStatus)
  if (!allowed) {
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
    role: 'Owner',
    avatar: profile.avatar_url || '/photos/avatar.jpg',
    providerIds,
    activeProviderId: providerIds[0] || null,
    remember: true,
    verificationStatus,
    providerType,
    businessName,
    rejectionReason,
    userId: user.id,
    profileRole: profile.role,
  }
  notify()
}

function bindLive() {
  if (liveBound || !useLiveBackend()) return
  liveBound = true
  AuthService.subscribeAuthState(() => {
    hydrateLiveProvider()
  })
  hydrateLiveProvider()
}

export function subscribeProviderAuth(listener) {
  listeners.add(listener)
  if (useLiveBackend()) bindLive()
  return () => listeners.delete(listener)
}

export function getProviderSession() {
  return session
}

export function isProviderLoggedIn() {
  return Boolean(session.loggedIn)
}

export function getProviderVerificationStatus() {
  return session.verificationStatus || 'approved'
}

export function setProviderVerificationStatus(status) {
  const prev = session.verificationStatus
  session = { ...session, verificationStatus: status }
  if (!useLiveBackend()) writeSession()
  notify()
  if (prev !== status && !useLiveBackend()) {
    import('./providerPanel.js').then(({ pushProviderNotification }) => {
      pushProviderNotification({
        type: 'verification',
        titleKey: 'provider.notifs.verification',
        title: 'Verification updated',
        body: status,
        to: '/provider/verification',
        providerId: session.activeProviderId,
      })
    })
  }
  return session
}

export function setProviderDemoRole(role) {
  session = { ...session, role: role || 'Owner' }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

export function updateProviderAccount(patch) {
  session = {
    ...session,
    name: patch.name != null ? patch.name : session.name,
    email: patch.email != null ? patch.email : session.email,
    phone: patch.phone != null ? patch.phone : session.phone,
  }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

function applyDemoSession(remember, overrides = {}) {
  session = {
    loggedIn: true,
    email: providerDemoAccount.email,
    phone: providerDemoAccount.phone,
    name: providerDemoAccount.name,
    role: providerDemoAccount.role,
    avatar: providerDemoAccount.avatar,
    providerIds: [...providerDemoAccount.providerIds],
    activeProviderId: providerDemoAccount.defaultProviderId,
    remember: Boolean(remember),
    verificationStatus: providerDemoAccount.verificationStatus,
    providerType: 'vet',
    businessName: 'Paws & Claws Clinic',
    ...overrides,
  }
  writeSession()
  notify()
  return { ok: true, session }
}

export async function providerLogin({ identifier, password, remember = true }) {
  if (!useLiveBackend()) {
    const id = String(identifier || '').trim().toLowerCase()
    const pass = String(password || '')
    const emailMatch = id === providerDemoAccount.email.toLowerCase()
    const phoneMatch = id.replace(/\D/g, '') === providerDemoAccount.phone.replace(/\D/g, '')
    if ((!emailMatch && !phoneMatch) || pass !== providerDemoAccount.password) {
      return { ok: false, error: 'invalid' }
    }
    return applyDemoSession(remember)
  }

  const email = String(identifier || '').trim().toLowerCase()
  if (!email.includes('@')) return { ok: false, error: 'invalid' }
  const result = await AuthService.signInWithEmail({ email, password })
  if (!result.ok) return { ok: false, error: 'invalid' }

  const profile = result.profile
  const roleOk = profile?.role === 'service_provider'
  const requested = profile?.requested_role === 'service_provider'
  const app = await AuthService.fetchLatestVerification(
    result.session.user.id,
    'provider',
  ).catch(() => null)

  if (!roleOk && !requested && !app) {
    await AuthService.signOut()
    return { ok: false, error: 'invalid' }
  }

  await hydrateLiveProvider()
  session = { ...session, remember: Boolean(remember) }
  return { ok: true, session }
}

export function providerRequestOtp(identifier) {
  if (useLiveBackend()) return { ok: false, error: 'use_password' }
  const id = String(identifier || '').trim().toLowerCase()
  const emailMatch = id === providerDemoAccount.email.toLowerCase()
  const phoneMatch = id.replace(/\D/g, '') === providerDemoAccount.phone.replace(/\D/g, '')
  if (!emailMatch && !phoneMatch) return { ok: false, error: 'invalid' }
  pendingOtp = { identifier: id, code: providerDemoAccount.otp, sentAt: Date.now() }
  return { ok: true, demoCode: providerDemoAccount.otp }
}

export function providerVerifyOtp({ code, remember = true }) {
  if (useLiveBackend()) return { ok: false, error: 'use_password' }
  if (!pendingOtp) return { ok: false, error: 'expired' }
  if (String(code || '').trim() !== pendingOtp.code) return { ok: false, error: 'invalid' }
  pendingOtp = null
  return applyDemoSession(remember)
}

export function getProviderSignupDraft() {
  return signupDraft
}

export function setProviderSignupDraft(draft) {
  signupDraft = { ...(signupDraft || {}), ...draft }
  return signupDraft
}

export function clearProviderSignupDraft() {
  signupDraft = null
}

const TYPE_TO_PROVIDER = {
  vet: 'vet-paws',
  groomer: 'groom-fluff',
  boarding: 'board-happy',
  shelter: 'shelter-hope',
  trainer: 'train-sit',
}

export async function providerCompleteSignup(draft) {
  const data = { ...(signupDraft || {}), ...draft }
  signupDraft = null
  const type = data.providerType || 'vet'

  if (!useLiveBackend()) {
    const pid = TYPE_TO_PROVIDER[type] || 'vet-paws'
    session = {
      loggedIn: true,
      email: data.email || '',
      phone: data.phone || '',
      name: data.contactName || data.businessName || 'Partner',
      role: 'Owner',
      avatar: '/photos/avatar.jpg',
      providerIds: [pid],
      activeProviderId: pid,
      remember: true,
      verificationStatus: 'pending',
      providerType: type,
      businessName: data.businessName || '',
      rejectionReason: null,
    }
    writeSession()
    notify()
    return { ok: true, session }
  }

  const password = data.password || data.pass || ''
  if (!data.email || !password) return { ok: false, error: 'missing_credentials' }

  const signUp = await AuthService.signUpWithEmail({
    email: data.email,
    password,
    metadata: {
      first_name: String(data.contactName || '').split(' ')[0] || '',
      last_name: String(data.contactName || '').split(' ').slice(1).join(' ') || '',
      phone: data.phone || '',
      requested_role: 'service_provider',
    },
  })
  if (!signUp.ok) return { ok: false, error: signUp.error || 'signup_failed' }

  await AuthService.updateProfile(signUp.user.id, {
    first_name: String(data.contactName || '').split(' ')[0] || null,
    last_name: String(data.contactName || '').split(' ').slice(1).join(' ') || null,
    display_name: data.contactName || data.businessName || null,
  }).catch(() => null)

  await AuthService.createVerificationApplication({
    kind: 'provider',
    subtype: type,
    business_name: data.businessName || 'Business',
    contact_name: data.contactName || null,
    email: data.email || null,
    phone: data.phone || null,
    area_label: data.area || null,
    address_line: data.address || null,
    payload: { docs: data.docs || {} },
  })

  await hydrateLiveProvider()
  return { ok: true, session }
}

export function providerResubmitVerification(reasonNote) {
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

export function providerMarkRejected(reason) {
  session = {
    ...session,
    verificationStatus: 'rejected',
    rejectionReason: reason || 'Documents unclear — please re-upload your license.',
  }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}

export async function providerLogout() {
  if (useLiveBackend()) await AuthService.signOut()
  session = { ...defaultSession, remember: session.remember }
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  notify()
}

export function setProviderActiveId(providerId) {
  if (!session.providerIds.includes(providerId)) return session
  session = { ...session, activeProviderId: providerId }
  if (!useLiveBackend()) writeSession()
  notify()
  return session
}
