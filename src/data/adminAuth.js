/**
 * Admin panel auth facade.
 * Mock: demo account. Live: email/password; profiles.role must be admin|moderator.
 */
import { useLiveBackend } from '../lib/env.js'
import * as AuthService from '../services/auth.service.js'
import { DEMO_STORAGE_KEYS, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'

const listeners = new Set()

export const ADMIN_ROLES = [
  { id: 'super', labelKey: 'admin.roles.super' },
  { id: 'operations', labelKey: 'admin.roles.operations' },
  { id: 'support', labelKey: 'admin.roles.support' },
  { id: 'finance', labelKey: 'admin.roles.finance' },
]

export const adminDemoAccount = {
  email: 'admin@petze.eg',
  password: 'petze123',
  otp: '482916',
  name: 'Petze Admin',
  role: 'super',
  avatar: '/photos/avatar.jpg',
}

const defaultSession = {
  loggedIn: false,
  email: '',
  name: '',
  role: 'super',
  avatar: '',
  remember: true,
}

function seedSession() {
  return { ...defaultSession }
}

let session = loadDemo(DEMO_STORAGE_KEYS.adminAuth, seedSession())
if (!session || typeof session !== 'object') session = seedSession()
let pendingOtp = null
let liveBound = false

function persist() {
  if (!useLiveBackend()) saveDemo(DEMO_STORAGE_KEYS.adminAuth, session)
}

function notify() {
  persist()
  listeners.forEach((l) => l())
}

function mapStaffRole(profileRole) {
  if (profileRole === 'admin') return 'super'
  if (profileRole === 'moderator') return 'support'
  return 'support'
}

async function hydrateLiveAdmin() {
  const { user, profile, ready, profileReady } = AuthService.getAuthState()
  if (!ready || !profileReady) return
  if (!user || !profile) {
    session = { ...defaultSession, remember: session.remember }
    notify()
    return
  }
  if (!['admin', 'moderator'].includes(profile.role)) {
    session = { ...defaultSession, remember: session.remember }
    notify()
    return
  }
  session = {
    loggedIn: true,
    email: profile.email || user.email || '',
    name:
      profile.display_name ||
      [profile.first_name, profile.last_name].filter(Boolean).join(' ') ||
      'Admin',
    role: mapStaffRole(profile.role),
    avatar: profile.avatar_url || '',
    remember: true,
    userId: user.id,
    profileRole: profile.role,
  }
  notify()
}

function bindLive() {
  if (liveBound || !useLiveBackend()) return
  liveBound = true
  AuthService.subscribeAuthState(() => {
    hydrateLiveAdmin()
  })
  hydrateLiveAdmin()
}

export function subscribeAdminAuth(listener) {
  listeners.add(listener)
  if (useLiveBackend()) bindLive()
  return () => listeners.delete(listener)
}

export function getAdminSession() {
  return session
}

export function isAdminLoggedIn() {
  return Boolean(session.loggedIn)
}

function applyDemoSession(remember, overrides = {}) {
  session = {
    loggedIn: true,
    email: adminDemoAccount.email,
    name: adminDemoAccount.name,
    role: adminDemoAccount.role,
    avatar: adminDemoAccount.avatar,
    remember: Boolean(remember),
    ...overrides,
  }
  notify()
  return { ok: true, session }
}

/** Password step — live signs in; mock only validates. OTP verify creates mock session. */
export async function adminLogin({ email, password, remember = true }) {
  const id = String(email || '').trim().toLowerCase()
  const pass = String(password || '')

  if (!useLiveBackend()) {
    if (id !== adminDemoAccount.email.toLowerCase() || pass !== adminDemoAccount.password) {
      return { ok: false, error: 'invalid' }
    }
    return { ok: true }
  }

  const result = await AuthService.signInWithEmail({ email: id, password: pass })
  if (!result.ok) return { ok: false, error: 'invalid' }
  const role = result.profile?.role
  if (!['admin', 'moderator'].includes(role)) {
    await AuthService.signOut()
    return { ok: false, error: 'invalid' }
  }
  await hydrateLiveAdmin()
  session = { ...session, remember: Boolean(remember) }
  // Live: password login is enough (no second OTP factor yet)
  return { ok: true, session, liveSignedIn: true }
}

export function adminRequestOtp(email) {
  if (useLiveBackend()) {
    // Live admin uses email/password only for Phase 3
    return { ok: true, skipped: true }
  }
  const id = String(email || '').trim().toLowerCase()
  if (id !== adminDemoAccount.email.toLowerCase()) {
    return { ok: false, error: 'invalid' }
  }
  pendingOtp = { email: id, code: adminDemoAccount.otp, sentAt: Date.now() }
  return { ok: true, demoCode: adminDemoAccount.otp }
}

export async function adminVerifyOtp({ code, remember = true }) {
  if (useLiveBackend()) {
    // Already signed in via adminLogin
    if (session.loggedIn) return { ok: true, session }
    return { ok: false, error: 'expired' }
  }
  if (!pendingOtp) return { ok: false, error: 'expired' }
  if (String(code || '').trim() !== pendingOtp.code) {
    return { ok: false, error: 'invalid' }
  }
  pendingOtp = null
  return applyDemoSession(remember)
}

export async function adminLogout() {
  if (useLiveBackend()) await AuthService.signOut()
  session = { ...defaultSession, remember: session.remember }
  notify()
}

export function setAdminDemoRole(role) {
  const next = ADMIN_ROLES.some((r) => r.id === role) ? role : 'super'
  session = { ...session, role: next }
  notify()
  return session
}

registerDemoReload(DEMO_STORAGE_KEYS.adminAuth, (data) => {
  if (useLiveBackend()) return
  if (!data || typeof data !== 'object') return
  session = { ...defaultSession, ...data }
  listeners.forEach((l) => l())
})
