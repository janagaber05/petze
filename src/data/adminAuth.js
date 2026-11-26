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

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.adminAuth, session)
}

function notify() {
  persist()
  listeners.forEach((l) => l())
}

function emit() {
  listeners.forEach((l) => l())
}

export function subscribeAdminAuth(listener) {
  listeners.add(listener)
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

/** Password step only — does not create a session; OTP verify does. */
export function adminLogin({ email, password }) {
  const id = String(email || '').trim().toLowerCase()
  const pass = String(password || '')
  if (id !== adminDemoAccount.email.toLowerCase() || pass !== adminDemoAccount.password) {
    return { ok: false, error: 'invalid' }
  }
  return { ok: true }
}

export function adminRequestOtp(email) {
  const id = String(email || '').trim().toLowerCase()
  if (id !== adminDemoAccount.email.toLowerCase()) {
    return { ok: false, error: 'invalid' }
  }
  pendingOtp = { email: id, code: adminDemoAccount.otp, sentAt: Date.now() }
  return { ok: true, demoCode: adminDemoAccount.otp }
}

export function adminVerifyOtp({ code, remember = true }) {
  if (!pendingOtp) return { ok: false, error: 'expired' }
  if (String(code || '').trim() !== pendingOtp.code) {
    return { ok: false, error: 'invalid' }
  }
  pendingOtp = null
  return applyDemoSession(remember)
}

export function adminLogout() {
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
  if (!data || typeof data !== 'object') return
  session = { ...defaultSession, ...data }
  emit()
})
