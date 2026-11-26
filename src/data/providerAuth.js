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

export function subscribeProviderAuth(listener) {
  listeners.add(listener)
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
  writeSession()
  notify()
  if (prev !== status) {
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
  writeSession()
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
  writeSession()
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

export function providerLogin({ identifier, password, remember = true }) {
  const id = String(identifier || '').trim().toLowerCase()
  const pass = String(password || '')
  const emailMatch = id === providerDemoAccount.email.toLowerCase()
  const phoneMatch = id.replace(/\D/g, '') === providerDemoAccount.phone.replace(/\D/g, '')
  if ((!emailMatch && !phoneMatch) || pass !== providerDemoAccount.password) {
    return { ok: false, error: 'invalid' }
  }
  return applyDemoSession(remember)
}

export function providerRequestOtp(identifier) {
  const id = String(identifier || '').trim().toLowerCase()
  const emailMatch = id === providerDemoAccount.email.toLowerCase()
  const phoneMatch = id.replace(/\D/g, '') === providerDemoAccount.phone.replace(/\D/g, '')
  if (!emailMatch && !phoneMatch) return { ok: false, error: 'invalid' }
  pendingOtp = { identifier: id, code: providerDemoAccount.otp, sentAt: Date.now() }
  return { ok: true, demoCode: providerDemoAccount.otp }
}

export function providerVerifyOtp({ code, remember = true }) {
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

export function providerCompleteSignup(draft) {
  const data = { ...(signupDraft || {}), ...draft }
  signupDraft = null
  const type = data.providerType || 'vet'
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

export function providerResubmitVerification(reasonNote) {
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

export function providerMarkRejected(reason) {
  session = {
    ...session,
    verificationStatus: 'rejected',
    rejectionReason: reason || 'Documents unclear — please re-upload your license.',
  }
  writeSession()
  notify()
  return session
}

export function providerLogout() {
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
  writeSession()
  notify()
  return session
}
