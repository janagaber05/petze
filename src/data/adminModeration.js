import * as AdminService from '../services/admin.service.js'
import { hydrateOnce, liveFire, useLiveBackend } from './adminLive.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { notifyVendor, pushVendorNotification } from './vendor.js'
import { pushProviderNotification } from './providerPanel.js'

const listeners = new Set()
let revision = 0

const seed = {
  vendorStatus: {}, // storeId → active | suspended
  providerStatus: {}, // providerId → active | suspended
  featuredStores: [],
  featuredProviders: [],
  featuredKennels: [],
  commissionOverrides: {}, // storeId → %
  sosExcludedVets: [],
  verificationOverrides: {}, // approvalId or partner key → { status, note }
}

let state = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminModeration, null)
if (!state || typeof state !== 'object') state = cloneDemo(seed)
state = { ...cloneDemo(seed), ...state }

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminModeration, state)
}

function notify() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
  try {
    notifyVendor()
  } catch {
    /* ignore */
  }
}

function emit() {
  revision += 1
  listeners.forEach((l) => l())
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

async function loadLiveFlags() {
  const [stores, providers] = await Promise.all([
    AdminService.listStoreFlags(),
    AdminService.listProviderFlags(),
  ])
  const vendorStatus = {}
  const providerStatus = {}
  const verificationOverrides = { ...state.verificationOverrides }
  const flagged = (row) => Boolean(row.is_suspended ?? row.suspended_at)
  stores.forEach((r) => {
    const status = flagged(r) ? 'suspended' : 'active'
    vendorStatus[r.id] = status
    if (r.slug) vendorStatus[r.slug] = status
    if (r.is_verified != null) {
      const ov = { status: r.is_verified ? 'approved' : 'rejected', at: Date.now() }
      verificationOverrides[`store:${r.id}`] = ov
      if (r.slug) verificationOverrides[`store:${r.slug}`] = ov
    }
  })
  providers.forEach((r) => {
    const status = flagged(r) ? 'suspended' : 'active'
    providerStatus[r.id] = status
    if (r.slug) providerStatus[r.slug] = status
  })
  state = { ...state, vendorStatus, providerStatus, verificationOverrides }
  emit()
}

export function refreshAdminModeration(force = true) {
  return hydrateOnce('moderation', loadLiveFlags, { force })
}

function liveFlags(task) {
  if (!useLiveBackend()) return null
  return liveFire(task, { onError: () => refreshAdminModeration(true) })
}

export function subscribeAdminModeration(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminModeration(false)
  return () => listeners.delete(listener)
}

export function getAdminModerationRevision() {
  return revision
}

export function isVendorSuspended(storeId) {
  return state.vendorStatus[storeId] === 'suspended'
}

export function isProviderSuspended(providerId) {
  return state.providerStatus[providerId] === 'suspended'
}

export function isStoreFeatured(storeId) {
  return state.featuredStores.includes(storeId) || state.featuredKennels.includes(storeId)
}

export function isProviderFeatured(providerId) {
  return state.featuredProviders.includes(providerId)
}

export function getCommissionOverride(storeId) {
  return state.commissionOverrides[storeId] ?? null
}

export function isVetSosExcluded(providerId) {
  return state.sosExcludedVets.includes(providerId)
}

export function setPartnerVerificationOverride(key, status, note = '') {
  state.verificationOverrides = {
    ...state.verificationOverrides,
    [key]: { status, note, at: Date.now() },
  }
  notify()
}

export function getPartnerVerificationOverride(key) {
  return state.verificationOverrides[key] || null
}

export function suspendVendor(storeId, reason = '') {
  const live = liveFlags(() => AdminService.setStoreFlags(storeId, { isSuspended: true, reason }))
  state.vendorStatus = { ...state.vendorStatus, [storeId]: 'suspended' }
  notify()
  pushVendorNotification({
    storeId,
    type: 'system',
    title: 'Account suspended',
    titleAr: 'تم إيقاف الحساب',
    body: reason || 'Your store was suspended by Petze Admin.',
    bodyAr: reason || 'تم إيقاف متجرك بواسطة إدارة بيتزي.',
    to: '/vendor',
  })
  logAdminAction({
    admin: adminName(),
    action: 'vendor.suspend',
    targetType: 'vendor',
    targetId: storeId,
    note: reason,
  })
  return live
}

export function reinstateVendor(storeId) {
  const live = liveFlags(() => AdminService.setStoreFlags(storeId, { isSuspended: false }))
  state.vendorStatus = { ...state.vendorStatus, [storeId]: 'active' }
  notify()
  pushVendorNotification({
    storeId,
    type: 'system',
    title: 'Account reinstated',
    titleAr: 'أُعيد تفعيل الحساب',
    body: 'Your store is active again on Petze.',
    bodyAr: 'متجرك نشط مرة أخرى على بيتزي.',
    to: '/vendor',
  })
  logAdminAction({
    admin: adminName(),
    action: 'vendor.reinstate',
    targetType: 'vendor',
    targetId: storeId,
  })
  return live
}

export function setVendorVerifiedBadge(storeId, verified) {
  const live = liveFlags(() =>
    AdminService.setStoreFlags(storeId, { isVerified: Boolean(verified) }),
  )
  state.verificationOverrides = {
    ...state.verificationOverrides,
    [`store:${storeId}`]: { status: verified ? 'approved' : 'rejected', at: Date.now() },
  }
  notify()
  logAdminAction({
    admin: adminName(),
    action: verified ? 'vendor.verify' : 'vendor.unverify',
    targetType: 'vendor',
    targetId: storeId,
  })
  return live
}

export function isVendorBadgeVerified(storeId, fallback = true) {
  const ov = state.verificationOverrides[`store:${storeId}`]
  if (!ov) return fallback
  return ov.status === 'approved'
}

export function featureStore(storeId, featured, { kennel = false } = {}) {
  const key = kennel ? 'featuredKennels' : 'featuredStores'
  const set = new Set(state[key])
  if (featured) set.add(storeId)
  else set.delete(storeId)
  state[key] = [...set]
  notify()
  logAdminAction({
    admin: adminName(),
    action: featured ? 'vendor.feature' : 'vendor.unfeature',
    targetType: 'vendor',
    targetId: storeId,
  })
}

export function setCommissionOverride(storeId, percent, { silent = false } = {}) {
  const value = Number(percent)
  if (Number.isFinite(value)) {
    state.commissionOverrides = { ...state.commissionOverrides, [storeId]: value }
  } else {
    const next = { ...state.commissionOverrides }
    delete next[storeId]
    state.commissionOverrides = next
  }
  if (silent) {
    emit()
    return
  }
  notify()
  logAdminAction({
    admin: adminName(),
    action: 'vendor.commission',
    targetType: 'vendor',
    targetId: storeId,
    note: String(percent),
  })
}

export function suspendProvider(providerId, reason = '') {
  const live = liveFlags(() =>
    AdminService.setProviderFlags(providerId, { isSuspended: true, reason }),
  )
  state.providerStatus = { ...state.providerStatus, [providerId]: 'suspended' }
  notify()
  pushProviderNotification({
    id: `pn-sus-${providerId}-${Date.now()}`,
    type: 'system',
    title: 'Account suspended',
    titleAr: 'تم إيقاف الحساب',
    body: reason || 'Your provider account was suspended by Petze Admin.',
    bodyAr: reason || 'تم إيقاف حسابك بواسطة إدارة بيتزي.',
    to: '/provider',
  })
  logAdminAction({
    admin: adminName(),
    action: 'provider.suspend',
    targetType: 'provider',
    targetId: providerId,
    note: reason,
  })
  return live
}

export function reinstateProvider(providerId) {
  const live = liveFlags(() => AdminService.setProviderFlags(providerId, { isSuspended: false }))
  state.providerStatus = { ...state.providerStatus, [providerId]: 'active' }
  notify()
  pushProviderNotification({
    id: `pn-re-${providerId}-${Date.now()}`,
    type: 'system',
    title: 'Account reinstated',
    titleAr: 'أُعيد تفعيل الحساب',
    body: 'Your provider account is active again.',
    bodyAr: 'حسابك نشط مرة أخرى.',
    to: '/provider',
  })
  logAdminAction({
    admin: adminName(),
    action: 'provider.reinstate',
    targetType: 'provider',
    targetId: providerId,
  })
  return live
}

export function featureProvider(providerId, featured) {
  const set = new Set(state.featuredProviders)
  if (featured) set.add(providerId)
  else set.delete(providerId)
  state.featuredProviders = [...set]
  notify()
  logAdminAction({
    admin: adminName(),
    action: featured ? 'provider.feature' : 'provider.unfeature',
    targetType: 'provider',
    targetId: providerId,
  })
}

export function setVetSosNetwork(providerId, enabled) {
  const set = new Set(state.sosExcludedVets)
  if (enabled) set.delete(providerId)
  else set.add(providerId)
  state.sosExcludedVets = [...set]
  notify()
  logAdminAction({
    admin: adminName(),
    action: enabled ? 'provider.sos_on' : 'provider.sos_off',
    targetType: 'provider',
    targetId: providerId,
  })
}

export function getFeaturedStoreIds() {
  return [...state.featuredStores, ...state.featuredKennels]
}

export function getFeaturedProviderIds() {
  return [...state.featuredProviders]
}

registerDemoReload(DEMO_STORAGE_KEYS.adminModeration, (data) => {
  if (useLiveBackend()) return
  state = data && typeof data === 'object' ? { ...cloneDemo(seed), ...data } : cloneDemo(seed)
  emit()
})
