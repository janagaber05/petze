/**
 * Phase 4h — Pharmacy vendor tools (live Supabase).
 * Pharmacists, prescription queue (review_prescription RPC), batches with expiry.
 */
import { getSupabase } from '../lib/supabase.js'
import { isUuid, pickLocale } from './providers.service.js'
import { resolveStoreId, assertMember } from './vendor.service.js'

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

function mapPharmacist(row) {
  const verified = Boolean(row.is_license_verified)
  const licenseStatus = !verified
    ? 'pending'
    : row.license_status || (row.license_expires_on ? 'valid' : 'unknown')
  return {
    id: row.id,
    storeId: row.store_id,
    profileId: row.profile_id || null,
    name: row.name,
    licenseNumber: row.license_number || '',
    licenseExpiry: row.license_expires_on || '',
    licenseStatus,
    licenseVerified: verified,
    pendingVerification: !verified,
    onShift: Boolean(row.is_on_shift),
    phone: row.phone || '',
    role: 'Pharmacist',
    approvalsCount: 0,
    live: true,
  }
}

function mapBatch(row, productName = '') {
  return {
    id: row.id,
    storeId: row.store_id,
    productId: row.product_id,
    productName,
    batchNo: row.batch_code || '',
    expiry: row.expires_on || '',
    quantity: Number(row.qty) || 0,
    expired: Boolean(row.is_expired),
    location: '',
    live: true,
  }
}

function mapPrescription(row, storeSlug) {
  return {
    id: row.id,
    storeId: storeSlug || row.store_id,
    orderId: row.order_id,
    customerId: row.customer_id,
    status: row.status,
    images: Array.isArray(row.image_urls) ? row.image_urls : [],
    image: row.image_urls?.[0] || '/photos/clinic1.jpg',
    items: Array.isArray(row.items)
      ? row.items.map((it) => ({
          productId: it.product_id || it.productId,
          name: it.name || it.name_en || 'Item',
          qty: it.qty || 1,
          requiresRx: Boolean(it.requires_rx ?? it.requiresRx ?? true),
        }))
      : [],
    vetName: row.vet_name || '',
    vetClinic: row.vet_clinic || '',
    notes: row.notes || '',
    requestInfo: row.request_info || '',
    rejectReason: row.reject_reason || '',
    checklist: row.checklist || {},
    log: Array.isArray(row.review_log) ? row.review_log : [],
    uploadedAtMs: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    reviewedAt: row.reviewed_at,
    reviewedByPharmacistId: row.reviewed_by_pharmacist_id,
    live: true,
  }
}

export async function listPharmacists(storeIdOrSlug) {
  const { storeId } = await assertMember(storeIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pharmacists_with_license_status')
    .select('*')
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('name', { ascending: true })
  if (error) throw new Error(error.message)
  return (data || []).map(mapPharmacist)
}

export async function addPharmacist(storeIdOrSlug, draft = {}) {
  const { storeId } = await assertMember(storeIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pharmacists')
    .insert({
      store_id: storeId,
      name: String(draft.name || '').trim() || 'Pharmacist',
      license_number: draft.licenseNumber || null,
      license_expires_on: draft.licenseExpiry || null,
      is_license_verified: false,
      is_on_shift: Boolean(draft.onShift),
      phone: draft.phone || null,
      profile_id: draft.profileId && isUuid(draft.profileId) ? draft.profileId : null,
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapPharmacist({ ...data, license_status: 'unknown' })
}

export async function updatePharmacist(pharmacistId, patch = {}) {
  await requireUserId()
  const supabase = getSupabase()
  const { data: existing, error: ge } = await supabase
    .from('pharmacists')
    .select('id, store_id')
    .eq('id', pharmacistId)
    .maybeSingle()
  if (ge) throw new Error(ge.message)
  if (!existing) throw new Error('pharmacist_not_found')
  await assertMember(existing.store_id)

  const row = {}
  if (patch.name != null) row.name = String(patch.name).trim()
  if (patch.licenseNumber != null) row.license_number = patch.licenseNumber
  if (patch.licenseExpiry != null) row.license_expires_on = patch.licenseExpiry
  if (patch.onShift != null) row.is_on_shift = Boolean(patch.onShift)
  if (patch.phone != null) row.phone = patch.phone
  // is_license_verified is staff-only — never set from client

  const { data, error } = await supabase
    .from('pharmacists')
    .update(row)
    .eq('id', pharmacistId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapPharmacist(data)
}

export async function setPharmacistOnShift(pharmacistId, onShift) {
  return updatePharmacist(pharmacistId, { onShift: Boolean(onShift) })
}

/** Verified, unexpired pharmacists row linked to the signed-in user for this store. */
export async function getMyLicensedPharmacist(storeIdOrSlug) {
  const uid = await requireUserId()
  const { storeId } = await assertMember(storeIdOrSlug)
  const supabase = getSupabase()
  const today = new Date().toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from('pharmacists')
    .select('*')
    .eq('store_id', storeId)
    .eq('profile_id', uid)
    .eq('is_license_verified', true)
    .gte('license_expires_on', today)
    .is('deleted_at', null)
    .order('is_on_shift', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data ? mapPharmacist(data) : null
}

export async function canCurrentUserApprovePrescriptions(storeIdOrSlug) {
  const row = await getMyLicensedPharmacist(storeIdOrSlug)
  return Boolean(row)
}

export async function listPrescriptions(storeIdOrSlug, { status } = {}) {
  const { storeId } = await assertMember(storeIdOrSlug)
  const supabase = getSupabase()
  let q = supabase
    .from('prescriptions')
    .select('*')
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
  if (status) q = q.eq('status', status)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data || []).map((r) => mapPrescription(r, storeIdOrSlug))
}

export async function getPrescription(id) {
  await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('prescriptions')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  await assertMember(data.store_id)
  return mapPrescription(data)
}

export async function reviewPrescription(prescriptionId, status, reason = null) {
  await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('review_prescription', {
    p_prescription_id: prescriptionId,
    p_status: status,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
  return mapPrescription(data)
}

export async function listBatches(storeIdOrSlug, { expiringSoonDays = null, productId = null } = {}) {
  const { storeId } = await assertMember(storeIdOrSlug)
  const supabase = getSupabase()
  let q = supabase
    .from('pharmacy_batches_with_expiry')
    .select('*')
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('expires_on', { ascending: true, nullsFirst: false })
  if (productId) q = q.eq('product_id', productId)
  if (expiringSoonDays != null) {
    const until = new Date()
    until.setDate(until.getDate() + Number(expiringSoonDays))
    q = q
      .not('expires_on', 'is', null)
      .lte('expires_on', until.toISOString().slice(0, 10))
  }
  const { data, error } = await q
  if (error) throw new Error(error.message)

  const productIds = [...new Set((data || []).map((b) => b.product_id).filter(Boolean))]
  let names = new Map()
  if (productIds.length) {
    const { data: products } = await supabase
      .from('products')
      .select('id, name_en, name_ar, slug')
      .in('id', productIds)
    names = new Map(
      (products || []).map((p) => [p.id, pickLocale(p.name_en, p.name_ar, 'en') || p.slug]),
    )
  }
  return (data || []).map((b) => mapBatch(b, names.get(b.product_id) || ''))
}

export async function addBatch(storeIdOrSlug, draft = {}) {
  const { storeId } = await assertMember(storeIdOrSlug)
  const supabase = getSupabase()
  let productId = draft.productId
  if (productId && !isUuid(productId)) {
    const { data: found } = await supabase
      .from('products')
      .select('id')
      .eq('store_id', storeId)
      .eq('slug', productId)
      .maybeSingle()
    productId = found?.id
  }
  if (!productId) throw new Error('product_not_found')
  const { data, error } = await supabase
    .from('pharmacy_batches')
    .insert({
      store_id: storeId,
      product_id: productId,
      batch_code: draft.batchNo || draft.batchCode || null,
      qty: Math.max(0, Number(draft.quantity ?? draft.qty) || 0),
      expires_on: draft.expiry || draft.expiresOn || null,
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapBatch({ ...data, is_expired: false })
}

export async function adjustBatch(batchId, qtyDelta) {
  await requireUserId()
  const supabase = getSupabase()
  const { data: existing, error: ge } = await supabase
    .from('pharmacy_batches')
    .select('*')
    .eq('id', batchId)
    .maybeSingle()
  if (ge) throw new Error(ge.message)
  if (!existing) throw new Error('batch_not_found')
  await assertMember(existing.store_id)
  const next = Math.max(0, (Number(existing.qty) || 0) + Number(qtyDelta || 0))
  const { data, error } = await supabase
    .from('pharmacy_batches')
    .update({ qty: next })
    .eq('id', batchId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapBatch(data)
}

export { resolveStoreId }
