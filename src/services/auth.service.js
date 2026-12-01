/**
 * Phase 3 — Supabase Auth service.
 * Phone OTP (customers, +20) + email/password (vendor / provider / admin).
 * Data modules call these; screens keep using src/data/* exports.
 */
import { getSupabase } from '../lib/supabase.js'

/** @typedef {import('@supabase/supabase-js').Session} Session */
/** @typedef {import('@supabase/supabase-js').User} User */

/**
 * @typedef {object} ProfileRow
 * @property {string} id
 * @property {string} role
 * @property {string|null} [requested_role]
 * @property {string|null} [first_name]
 * @property {string|null} [last_name]
 * @property {string|null} [display_name]
 * @property {string|null} [email]
 * @property {string|null} [phone]
 * @property {string|null} [avatar_url]
 * @property {boolean} [language_chosen]
 * @property {boolean} [welcome_done]
 * @property {boolean} [onboarding_done]
 * @property {boolean|null} [location_allowed]
 * @property {boolean|null} [notifications_allowed]
 * @property {boolean} [is_verified]
 * @property {string|null} [suspended_at]
 * @property {string|null} [suspend_reason]
 */

const listeners = new Set()

/**
 * @type {{
 *   session: Session | null,
 *   user: User | null,
 *   profile: ProfileRow | null,
 *   ready: boolean,
 *   profileReady: boolean,
 * }}
 */
let state = {
  session: null,
  user: null,
  profile: null,
  ready: false,
  /** False while a profile fetch is in flight; true after resolve/fail or when signed out. */
  profileReady: false,
}

let subscribed = false

function notify() {
  listeners.forEach((l) => l())
}

/**
 * Subscribe to auth state changes (session / profile).
 * @param {() => void} listener
 * @returns {() => void}
 */
export function subscribeAuthState(listener) {
  listeners.add(listener)
  ensureAuthListener()
  return () => listeners.delete(listener)
}

export function getAuthState() {
  return state
}

export function isAuthReady() {
  return state.ready
}

/** Session hydrated and profile fetch finished (or no user). */
export function isAuthHydrated() {
  return state.ready && state.profileReady
}

function setState(patch) {
  state = { ...state, ...patch }
  notify()
}

function ensureAuthListener() {
  if (subscribed) return
  subscribed = true
  const supabase = getSupabase()

  supabase.auth.getSession().then(async ({ data }) => {
    const session = data.session ?? null
    if (!session?.user) {
      setState({
        session: null,
        user: null,
        profile: null,
        ready: true,
        profileReady: true,
      })
      return
    }
    const profile = await fetchProfile(session.user.id).catch(() => null)
    setState({
      session,
      user: session.user,
      profile,
      ready: true,
      profileReady: true,
    })
  })

  // Do not await Supabase calls inside onAuthStateChange — known deadlock with the client lock.
  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session?.user) {
      setState({
        session: null,
        user: null,
        profile: null,
        ready: true,
        profileReady: true,
      })
      return
    }

    const userId = session.user.id
    const prev = getAuthState()
    const keepProfile =
      prev.user?.id === userId && prev.profileReady

    setState({
      session,
      user: session.user,
      ready: true,
      profileReady: keepProfile,
    })

    setTimeout(() => {
      fetchProfile(userId)
        .then((profile) => {
          if (getAuthState().user?.id === userId) {
            setState({ profile, profileReady: true })
          }
        })
        .catch(() => {
          if (getAuthState().user?.id === userId) {
            setState({ profile: null, profileReady: true })
          }
        })
    }, 0)
  })
}

/** Local 01xxxxxxxxx → E.164 +201xxxxxxxxx */
export function toE164Egypt(localPhone) {
  const digits = String(localPhone || '').replace(/\D/g, '')
  if (digits.startsWith('20') && digits.length >= 12) return `+${digits.slice(0, 12)}`
  if (digits.startsWith('01') && digits.length >= 11) return `+20${digits.slice(1, 11)}`
  if (digits.startsWith('1') && digits.length >= 10) return `+20${digits.slice(0, 10)}`
  return digits.startsWith('+') ? digits : `+${digits}`
}

/** E.164 / any → local 01xxxxxxxxx when possible */
export function toLocalEgypt(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.startsWith('20') && digits.length >= 12) return `0${digits.slice(2, 12)}`
  if (digits.startsWith('01')) return digits.slice(0, 11)
  return digits
}

/**
 * @param {string} localOrE164
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function requestPhoneOtp(localOrE164) {
  const phone = toE164Egypt(localOrE164)
  const supabase = getSupabase()
  const { error } = await supabase.auth.signInWithOtp({ phone })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

/**
 * @param {string} localOrE164
 * @param {string} token
 * @returns {Promise<{ ok: true, session: Session, profile: ProfileRow | null } | { ok: false, error: string }>}
 */
export async function verifyPhoneOtp(localOrE164, token) {
  const phone = toE164Egypt(localOrE164)
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.verifyOtp({
    phone,
    token: String(token || '').trim(),
    type: 'sms',
  })
  if (error || !data.session) {
    return { ok: false, error: error?.message || 'invalid' }
  }
  const profile = await fetchProfile(data.session.user.id).catch(() => null)
  setState({
    session: data.session,
    user: data.session.user,
    profile,
    ready: true,
    profileReady: true,
  })
  return { ok: true, session: data.session, profile }
}

/**
 * @param {{ email: string, password: string, metadata?: Record<string, unknown> }} opts
 */
export async function signUpWithEmail({ email, password, metadata = {} }) {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.signUp({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
    options: { data: metadata },
  })
  if (error || !data.user) {
    return { ok: false, error: error?.message || 'signup_failed' }
  }
  const profile = data.session
    ? await fetchProfile(data.user.id).catch(() => null)
    : null
  if (data.session) {
    setState({
      session: data.session,
      user: data.user,
      profile,
      ready: true,
      profileReady: true,
    })
  }
  return { ok: true, user: data.user, session: data.session, profile }
}

/**
 * @param {{ email: string, password: string }} opts
 */
export async function signInWithEmail({ email, password }) {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
  })
  if (error || !data.session) {
    return { ok: false, error: error?.message || 'invalid' }
  }
  const profile = await fetchProfile(data.session.user.id).catch(() => null)
  setState({
    session: data.session,
    user: data.session.user,
    profile,
    ready: true,
    profileReady: true,
  })
  return { ok: true, session: data.session, profile }
}

export async function signOut() {
  const supabase = getSupabase()
  await supabase.auth.signOut()
  setState({
    session: null,
    user: null,
    profile: null,
    ready: true,
    profileReady: true,
  })
}

/**
 * @param {string} userId
 * @returns {Promise<ProfileRow | null>}
 */
export async function fetchProfile(userId) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, role, requested_role, first_name, last_name, display_name, email, phone, avatar_url, language_chosen, welcome_done, onboarding_done, location_allowed, notifications_allowed, is_verified, suspended_at, suspend_reason',
    )
    .eq('id', userId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

/**
 * Profile columns the client may update. Never include role / requested_role /
 * is_verified (DB guard). Phone/email go through updateAuthUser, not profiles.
 * @param {string} userId
 * @param {Partial<ProfileRow> & Record<string, unknown>} patch
 */
export async function updateProfile(userId, patch) {
  const supabase = getSupabase()
  const allowed = {
    first_name: patch.first_name,
    last_name: patch.last_name,
    display_name: patch.display_name,
    avatar_url: patch.avatar_url,
    language_chosen: patch.language_chosen,
    welcome_done: patch.welcome_done,
    onboarding_done: patch.onboarding_done,
    location_allowed: patch.location_allowed,
    notifications_allowed: patch.notifications_allowed,
    city_id: patch.city_id,
    locale: patch.locale,
  }
  const body = Object.fromEntries(
    Object.entries(allowed).filter(([, v]) => v !== undefined),
  )
  const { data, error } = await supabase
    .from('profiles')
    .update(body)
    .eq('id', userId)
    .select(
      'id, role, requested_role, first_name, last_name, display_name, email, phone, avatar_url, language_chosen, welcome_done, onboarding_done, location_allowed, notifications_allowed, is_verified, suspended_at, suspend_reason',
    )
    .single()
  if (error) throw new Error(error.message)
  if (state.user?.id === userId) {
    setState({ profile: data })
  }
  return data
}

/**
 * Change auth phone and/or email via Supabase Auth (not profiles table).
 * @param {{ phone?: string, email?: string, password?: string, data?: Record<string, unknown> }} attrs
 */
export async function updateAuthUser(attrs) {
  const supabase = getSupabase()
  const payload = {}
  if (attrs.phone !== undefined) payload.phone = toE164Egypt(attrs.phone)
  if (attrs.email !== undefined) payload.email = String(attrs.email || '').trim().toLowerCase()
  if (attrs.password !== undefined) payload.password = attrs.password
  if (attrs.data !== undefined) payload.data = attrs.data
  const { data, error } = await supabase.auth.updateUser(payload)
  if (error) throw new Error(error.message)
  if (data.user) {
    setState({ user: data.user, session: data.session ?? state.session })
  }
  return data
}

/** @returns {Promise<string[]>} store ids */
export async function listStoreMemberships(userId) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('store_members')
    .select('store_id, stores:store_id ( id, slug )')
    .eq('profile_id', userId)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  // Prefer slug for UI/mock parity; fall back to uuid.
  return (data || []).map((r) => r.stores?.slug || r.store_id)
}

/** @returns {Promise<string[]>} provider slugs (or uuids) */
export async function listProviderMemberships(userId) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('provider_members')
    .select('provider_id, service_providers:provider_id ( id, slug )')
    .eq('profile_id', userId)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  return (data || []).map((r) => r.service_providers?.slug || r.provider_id)
}

/**
 * Latest verification application for the applicant.
 * @param {string} userId
 * @param {'vendor'|'provider'|'kennel'|'pharmacist'|'sos_partner'} [kind]
 */
export async function fetchLatestVerification(userId, kind) {
  const supabase = getSupabase()
  let query = supabase
    .from('verification_applications')
    .select(
      'id, kind, subtype, business_name, contact_name, email, phone, status, reject_reason, payload, created_at',
    )
    .eq('applicant_id', userId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
  if (kind) query = query.eq('kind', kind)
  const { data, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

/**
 * Create a pending verification application (no role elevation).
 * @param {object} input
 */
export async function createVerificationApplication(input) {
  const supabase = getSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('not authenticated')

  const row = {
    applicant_id: user.id,
    kind: input.kind,
    subtype: input.subtype || null,
    business_name: input.business_name,
    contact_name: input.contact_name || null,
    email: input.email || null,
    phone: input.phone || null,
    area_label: input.area_label || null,
    address_line: input.address_line || null,
    status: 'pending',
    payload: input.payload || {},
  }

  const { data, error } = await supabase
    .from('verification_applications')
    .insert(row)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

/**
 * Map profile → customer SPA session fields.
 * @param {ProfileRow | null} profile
 * @param {User | null} user
 */
export function profileToCustomerSession(profile, user) {
  const phone = toLocalEgypt(profile?.phone || user?.phone || '')
  const firstName = profile?.first_name || ''
  const lastName = profile?.last_name || ''
  return {
    loggedIn: Boolean(user),
    onboardingDone: Boolean(profile?.onboarding_done),
    languageChosen: Boolean(profile?.language_chosen),
    welcomeDone: Boolean(profile?.welcome_done),
    isExistingUser: Boolean(profile?.onboarding_done || profile?.first_name),
    phone,
    phoneDisplay: phone
      ? `+20 ${phone.slice(1, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`
      : '',
    firstName,
    lastName,
    email: profile?.email || user?.email || '',
    avatar: profile?.avatar_url || '',
    locationAllowed: Boolean(profile?.location_allowed),
    notificationsAllowed: Boolean(profile?.notifications_allowed),
    role: profile?.role || 'customer',
    userId: user?.id || profile?.id || null,
  }
}
