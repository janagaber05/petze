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

export function subscribeVendorAuth(listener) {
  listeners.add(listener)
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
  writeSession()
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

export function vendorLogin({ identifier, password, remember = true }) {
  const id = String(identifier || '').trim().toLowerCase()
  const pass = String(password || '')
  const emailMatch = id === vendorDemoAccount.email.toLowerCase()
  const phoneMatch = id.replace(/\D/g, '') === vendorDemoAccount.phone.replace(/\D/g, '')
  if ((!emailMatch && !phoneMatch) || pass !== vendorDemoAccount.password) {
    return { ok: false, error: 'invalid' }
  }
  return applyDemoSession(remember)
}

/** Step 1 of OTP login — sends mock code */
export function vendorRequestOtp(identifier) {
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

/** Completes signup → pending verification session */
export function vendorCompleteSignup(draft) {
  const data = { ...(signupDraft || {}), ...draft }
  signupDraft = null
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

export function vendorResubmitVerification(reasonNote) {
  session = {
    ...session,
    verificationStatus: 'pending',
    rejectionReason: null,
    resubmitNote: reasonNote || '',
  }
  writeSession()
  notify()
  return session
}

/** Demo helper: mark rejected with reason */
export function vendorMarkRejected(reason) {
  session = {
    ...session,
    verificationStatus: 'rejected',
    rejectionReason: reason || 'Documents unclear — please re-upload trade license.',
  }
  writeSession()
  notify()
  return session
}

export function vendorLogout() {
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
  writeSession()
  notify()
  return session
}

/** Demo helper: switch active role for permission testing */
export function setVendorDemoRole(role) {
  const next = String(role || 'Owner')
  session = { ...session, role: next }
  writeSession()
  notify()
  return session
}
