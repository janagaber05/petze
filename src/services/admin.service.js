/**
 * Phase 4j — Admin panel (live Supabase).
 * Staff only (profiles.role admin|moderator). Amounts stay in piastres here;
 * the src/data facades convert to EGP. Never calls write_audit_log (server-side only).
 *
 * App role → panel role: admin → super, moderator → support (see adminAuth.js).
 */
import { getSupabase } from '../lib/supabase.js'
import * as AuthService from './auth.service.js'

const STAFF_ROLES = ['admin', 'moderator']

export function mapStaffRole(profileRole) {
  if (profileRole === 'admin') return 'super'
  if (profileRole === 'moderator') return 'support'
  return null
}

function fail(error) {
  throw new Error(error?.message || String(error))
}

async function rpc(name, args = {}) {
  const { data, error } = await getSupabase().rpc(name, args)
  if (error) fail(error)
  return data
}

/** Resolve the signed-in staff profile (admin|moderator) or throw. */
export async function requireStaff({ adminOnly = false } = {}) {
  let profile = AuthService.getAuthState()?.profile
  if (!profile) {
    const { data, error } = await getSupabase().auth.getSession()
    if (error) fail(error)
    const uid = data?.session?.user?.id
    if (!uid) throw new Error('not_authenticated')
    profile = await AuthService.fetchProfile(uid)
  }
  if (!profile || !STAFF_ROLES.includes(profile.role)) throw new Error('staff_only')
  if (adminOnly && profile.role !== 'admin') throw new Error('admin_only')
  return profile
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value) {
  return UUID_RE.test(String(value || ''))
}

/** Accept uuid or seed slug (stores, providers, kennels, listings, sos_partners). */
export async function resolveEntityId(table, idOrSlug) {
  if (!idOrSlug) throw new Error('id_required')
  if (isUuid(idOrSlug)) return idOrSlug
  const { data, error } = await getSupabase()
    .from(table)
    .select('id')
    .eq('slug', idOrSlug)
    .maybeSingle()
  if (error) fail(error)
  if (!data?.id) throw new Error('not_found')
  return data.id
}

async function from(table) {
  await requireStaff()
  return getSupabase().from(table)
}

/* ─── Selects ──────────────────────────────────────────────── */

export async function getDashboardCounts() {
  await requireStaff()
  return rpc('admin_dashboard_counts')
}

export async function listVerificationApplications({ status = 'pending', kind = null } = {}) {
  let q = (await from('verification_applications'))
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (status && status !== 'all') q = q.eq('status', status)
  if (kind) q = q.eq('kind', kind)
  const { data, error } = await q
  if (error) fail(error)
  return data || []
}

export async function listPharmacistsPending() {
  const { data, error } = await (await from('pharmacists'))
    .select('*, stores(id, name_en, name_ar)')
    .eq('is_license_verified', false)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) fail(error)
  return data || []
}

export async function searchUsers({ query = '', role = null, limit = 200 } = {}) {
  let q = (await from('profiles'))
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (role) q = q.eq('role', role)
  const term = String(query || '').trim().replace(/[%,()]/g, ' ')
  if (term) {
    q = q.or(
      `display_name.ilike.%${term}%,first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`,
    )
  }
  const { data, error } = await q
  if (error) fail(error)
  return data || []
}

export async function getUser(profileId) {
  const { data, error } = await (await from('profiles'))
    .select('*')
    .eq('id', profileId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) fail(error)
  return data
}

export async function listPendingListings({ limit = 200 } = {}) {
  const { data, error } = await (await from('listings'))
    .select('*')
    .eq('status', 'pending')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) fail(error)
  return data || []
}

export async function listOrders({ status = null, storeId = null, limit = 200 } = {}) {
  let q = (await from('orders'))
    .select('*, stores(id, slug, name_en, name_ar)')
    .is('deleted_at', null)
    .order('placed_at', { ascending: false })
    .limit(limit)
  if (status) q = q.eq('status', status)
  if (storeId) q = q.eq('store_id', await resolveEntityId('stores', storeId))
  const { data, error } = await q
  if (error) fail(error)
  return data || []
}

export async function listPayouts({ status = null, storeId = null, limit = 200 } = {}) {
  let q = (await from('payouts'))
    .select('*, stores(id, slug, name_en, name_ar)')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (status) q = q.eq('status', status)
  if (storeId) q = q.eq('store_id', await resolveEntityId('stores', storeId))
  const { data, error } = await q
  if (error) fail(error)
  return data || []
}

export async function listReports({ status = null, targetType = null, limit = 200 } = {}) {
  let q = (await from('reports'))
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (status) q = q.eq('status', status)
  if (targetType) q = q.eq('target_type', targetType)
  const { data, error } = await q
  if (error) fail(error)
  return data || []
}

export async function listBroadcasts({ limit = 100 } = {}) {
  const { data, error } = await (await from('broadcasts'))
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) fail(error)
  return data || []
}

export async function getPlatformFees() {
  const { data, error } = await (await from('platform_fee_settings'))
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) fail(error)
  return data
}

export async function listStoreCommissionOverrides() {
  const { data, error } = await (await from('store_commission_overrides')).select('*, stores(slug)')
  if (error) fail(error)
  return data || []
}

/** Staff team: profiles with role admin|moderator. */
export async function listTeam() {
  const { data, error } = await (await from('profiles'))
    .select('*')
    .in('role', STAFF_ROLES)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
  if (error) fail(error)
  return data || []
}

export async function listAuditLog({ limit = 100 } = {}) {
  await requireStaff()
  // audit_log is readable by staff via RLS (no client RPC needed).
  const { data, error } = await getSupabase()
    .from('audit_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) fail(error)
  return data || []
}

export async function listStoreFlags() {
  const { data, error } = await (await from('stores')).select('*').is('deleted_at', null)
  if (error) fail(error)
  return data || []
}

export async function listProviderFlags() {
  const { data, error } = await (await from('service_providers')).select('*').is('deleted_at', null)
  if (error) fail(error)
  return data || []
}

export async function listStrayReports({ limit = 200 } = {}) {
  const { data, error } = await (await from('stray_reports'))
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) fail(error)
  return data || []
}

export async function listSosPartners() {
  const { data, error } = await (await from('sos_partners'))
    .select('*')
    .is('deleted_at', null)
    .order('name_en', { ascending: true })
  if (error) fail(error)
  return data || []
}

/** Customer-side report (RLS: reporter = auth.uid()). Not staff-gated. */
export async function createReport({ targetType, targetId, reason, note = null, snapshot = {} }) {
  const supabase = getSupabase()
  const { data: sess, error: sErr } = await supabase.auth.getSession()
  if (sErr) fail(sErr)
  const uid = sess?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  const { data, error } = await supabase
    .from('reports')
    .insert({
      reporter_id: uid,
      target_type: targetType,
      target_id: targetId,
      reason,
      note: note || null,
      snapshot,
    })
    .select('*')
    .single()
  if (error) fail(error)
  return data
}

/* ─── Verification ─────────────────────────────────────────── */

export async function decideVerification(applicationId, status, reason = null) {
  await requireStaff()
  return rpc('decide_verification', {
    p_application_id: applicationId,
    p_status: status,
    p_reason: reason || null,
  })
}

export async function verifyPharmacistLicense(pharmacistId, verified, reason = null) {
  await requireStaff()
  return rpc('verify_pharmacist_license', {
    p_pharmacist_id: pharmacistId,
    p_verified: Boolean(verified),
    p_reason: reason || null,
  })
}

/* ─── Users / roles ────────────────────────────────────────── */

export async function setRole(profileId, role) {
  await requireStaff({ adminOnly: true })
  return rpc('admin_set_role', { p_profile_id: profileId, p_role: role })
}

async function invokeBanUser(userId, banned) {
  const { data, error } = await getSupabase().functions.invoke('admin-ban-user', {
    body: { userId, banned },
  })
  if (error) {
    // Soft-fail: DB suspend still applies if Edge Function is unavailable locally.
    console.warn('[petze] admin-ban-user', error.message)
    return null
  }
  if (data?.error) console.warn('[petze] admin-ban-user', data.error)
  return data
}

export async function suspendUser(profileId, reason = null) {
  await requireStaff()
  const row = await rpc('suspend_user', { p_profile_id: profileId, p_reason: reason || null })
  await invokeBanUser(profileId, true)
  return row
}

export async function restoreUser(profileId) {
  await requireStaff()
  const row = await rpc('restore_user', { p_profile_id: profileId })
  await invokeBanUser(profileId, false)
  return row
}

/* ─── Trust flags ──────────────────────────────────────────── */

/** Flags accept `isVerified|verified`, `isSuspended|suspended`, `isActive|active`. */
function flagArgs(idKey, id, flags = {}) {
  const { reason = null } = flags
  return {
    [idKey]: id,
    p_is_verified: flags.isVerified ?? flags.verified ?? null,
    p_is_suspended: flags.isSuspended ?? flags.suspended ?? null,
    p_reason: reason || null,
  }
}

export async function setStoreFlags(storeId, flags = {}) {
  await requireStaff()
  return rpc('admin_set_store_flags', flagArgs('p_store_id', await resolveEntityId('stores', storeId), flags))
}

export async function setProviderFlags(providerId, flags = {}) {
  await requireStaff()
  return rpc('admin_set_provider_flags', flagArgs('p_provider_id', await resolveEntityId('service_providers', providerId), flags))
}

export async function setKennelFlags(kennelId, flags = {}) {
  await requireStaff()
  return rpc('admin_set_kennel_flags', flagArgs('p_kennel_id', await resolveEntityId('kennels', kennelId), flags))
}

export async function setSosPartnerFlags(partnerId, flags = {}) {
  await requireStaff()
  return rpc('admin_set_sos_partner_flags', {
    ...flagArgs('p_partner_id', await resolveEntityId('sos_partners', partnerId), flags),
    p_is_active: flags.isActive ?? flags.active ?? null,
  })
}

/** Existing RPC: stray report assign / status (partnerId optional). */
export async function transitionStrayReport(reportId, toStatus, partnerId = null) {
  await requireStaff()
  return rpc('transition_stray_report', {
    p_report_id: reportId,
    p_to_status: toStatus,
    p_partner_id: partnerId,
  })
}

/* ─── Content moderation ───────────────────────────────────── */

/** status: 'available' (approve) | 'hidden' (reject/hide/remove). */
export async function moderateListing(listingId, status, reason = null) {
  await requireStaff()
  return rpc('moderate_listing', {
    p_listing_id: await resolveEntityId('listings', listingId),
    p_status: status,
    p_reason: reason || null,
  })
}

export async function setReviewHidden(reviewId, hidden, reason = null) {
  await requireStaff()
  return rpc('set_review_hidden', {
    p_review_id: reviewId,
    p_hidden: Boolean(hidden),
    p_reason: reason || null,
  })
}

export async function setLostFoundHidden(postId, hidden, reason = null) {
  await requireStaff()
  return rpc('set_lost_found_hidden', {
    p_post_id: postId,
    p_hidden: Boolean(hidden),
    p_reason: reason || null,
  })
}

/** status: new | in_review | resolved | dismissed */
export async function resolveReport(reportId, status, action, note = null) {
  await requireStaff()
  return rpc('resolve_report', {
    p_report_id: reportId,
    p_status: status,
    p_action: action,
    p_note: note || null,
  })
}

/* ─── Orders / refunds ─────────────────────────────────────── */

export async function requestRefund(orderId, amountPiastres, reason = null, { issueId = null, destination = 'wallet' } = {}) {
  await requireStaff()
  return rpc('request_refund', {
    p_order_id: orderId,
    p_amount: Math.round(Number(amountPiastres)),
    p_reason: reason || null,
    p_issue_id: issueId,
    p_destination: destination,
  })
}

export async function processRefund(refundId, approve, reason = null) {
  await requireStaff()
  return rpc('process_refund', {
    p_refund_id: refundId,
    p_approve: Boolean(approve),
    p_reason: reason || null,
  })
}

export async function transitionOrderStatus(orderId, toStatus, note = null) {
  await requireStaff()
  const args = { p_order_id: orderId, p_to_status: toStatus, p_note: note || null }
  // Staff wrapper audit-logs; fall back to the base RPC if the migration isn't applied.
  const { data, error } = await getSupabase().rpc('staff_transition_order', args)
  if (!error) return data
  if (error.code !== 'PGRST202' && !/could not find the function/i.test(error.message || '')) {
    fail(error)
  }
  return rpc('transition_order_status', args)
}

/* ─── Finance ──────────────────────────────────────────────── */

export async function decidePayout(payoutId, status, { reference = null, reason = null } = {}) {
  await requireStaff()
  return rpc('decide_payout', {
    p_payout_id: payoutId,
    p_status: status,
    p_reference: reference || null,
    p_reason: reason || null,
  })
}

/** Admin only. Amounts in piastres. */
export async function updatePlatformFees({ serviceFee, deliveryFeeDefault, commissionByType }) {
  await requireStaff({ adminOnly: true })
  return rpc('update_platform_fees', {
    p_service_fee: Math.round(Number(serviceFee)),
    p_delivery_fee_default: Math.round(Number(deliveryFeeDefault)),
    p_commission_by_type: commissionByType || {},
  })
}

export async function setStoreCommission(storeId, percent, note = null) {
  await requireStaff()
  return rpc('set_store_commission', {
    p_store_id: await resolveEntityId('stores', storeId),
    p_percent: percent,
    p_note: note || null,
  })
}

/* ─── Broadcasts ───────────────────────────────────────────── */

export async function upsertBroadcast(input = {}) {
  await requireStaff()
  return rpc('upsert_broadcast', {
    p_id: input.id || null,
    p_title_en: input.titleEn ?? null,
    p_title_ar: input.titleAr ?? null,
    p_message_en: input.messageEn ?? null,
    p_message_ar: input.messageAr ?? null,
    p_audience: input.audience ?? null,
    p_audience_label: input.audienceLabel ?? null,
    p_audience_size: input.audienceSize ?? null,
    p_link_path: input.link || input.linkPath || null,
    p_scheduled_for: input.scheduledFor || null,
  })
}

export async function sendBroadcast(id) {
  await requireStaff()
  return rpc('send_broadcast', { p_id: id })
}

export async function cancelBroadcast(id) {
  await requireStaff()
  return rpc('cancel_broadcast', { p_id: id })
}
