import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { storeDetails } from './stores.js'
import {
  emitVendorChange,
  getVendorOrders,
  notifyVendor,
  registerPharmacistOnShiftChecker,
  unlockPharmacyOrder,
} from './vendor.js'
import {
  buildPharmacyStoreSections,
  getPharmacyMedication,
  getPharmacyMedications,
  pharmacyMedications,
  PHARMACY_CATEGORIES,
  PHARMACY_FORMS,
  PHARMACY_SPECIES,
} from './vendorPharmacyCatalog.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as PharmacyService from '../services/pharmacy.service.js'

export {
  getPharmacyMedication,
  getPharmacyMedications,
  pharmacyMedications,
  PHARMACY_CATEGORIES,
  PHARMACY_FORMS,
  PHARMACY_SPECIES,
}

export const vendorPharmacistsQueryKey = (storeId) => ['vendor-pharmacists', storeId]
export const vendorPrescriptionsQueryKey = (storeId) => ['vendor-prescriptions', storeId]
export const vendorBatchesQueryKey = (storeId, filters = {}) => ['vendor-batches', storeId, filters]

export async function fetchVendorPharmacists(storeId) {
  if (!useLiveBackend()) return getVendorPharmacists(storeId)
  const list = await PharmacyService.listPharmacists(storeId)
  queryClient.setQueryData(vendorPharmacistsQueryKey(storeId), list)
  return list
}

export const vendorCanApproveRxQueryKey = (storeId) => ['vendor-can-approve-rx', storeId]

export async function fetchCanApprovePrescriptions(storeId) {
  if (!useLiveBackend()) return isPharmacistOnShift(storeId)
  const ok = await PharmacyService.canCurrentUserApprovePrescriptions(storeId)
  queryClient.setQueryData(vendorCanApproveRxQueryKey(storeId), ok)
  return ok
}

export function canApprovePrescriptions(storeId) {
  if (useLiveBackend()) {
    return Boolean(queryClient.getQueryData(vendorCanApproveRxQueryKey(storeId)))
  }
  return isPharmacistOnShift(storeId)
}

export async function fetchVendorPrescriptions(storeId, params = {}) {
  if (!useLiveBackend()) return getVendorPrescriptions(storeId, params)
  const list = await PharmacyService.listPrescriptions(storeId, params)
  queryClient.setQueryData(vendorPrescriptionsQueryKey(storeId), list)
  return list
}

export async function fetchPharmacyBatches(storeId, filters = {}) {
  if (!useLiveBackend()) return getPharmacyBatches(storeId, filters)
  const list = await PharmacyService.listBatches(storeId, {
    expiringSoonDays: filters.expiringSoon ? filters.withinDays || 30 : null,
    productId: filters.productId || null,
  })
  queryClient.setQueryData(vendorBatchesQueryKey(storeId, filters), list)
  return list
}

const STORE = 'nile-pharmacy'
const SLA_MS = 10 * 60 * 1000
let pharmacyStored = null

function minsAgo(n) {
  return Date.now() - n * 60 * 1000
}

function daysFromNow(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

function persistPharmacy() {
  const store = storeDetails[STORE]
  saveDemo(DEMO_STORAGE_KEYS.vendorPharmacy, {
    pharmacists: vendorPharmacists,
    batches: pharmacyBatches,
    prescriptions: vendorPrescriptions,
    settings: pharmacySettings,
    sections: store?.sections ? cloneDemo(store.sections) : null,
    tabs: store?.tabs ? cloneDemo(store.tabs) : null,
  })
}

function bumpPharmacy() {
  persistPharmacy()
  notifyVendor()
}

function pharmacyCatalogNeedsRebuild(sections, tabs) {
  if (!Array.isArray(sections) || !sections.length) return true
  const ids = new Set(sections.map((s) => s.id))
  const required = ['digestive', 'pain', 'first-aid', 'shampoo']
  if (required.some((id) => !ids.has(id))) return true
  const tabIds = new Set((tabs || []).map((t) => t.id))
  if (required.some((id) => !tabIds.has(id))) return true
  const hasFoodPhoto = sections.some((s) =>
    (s.items || []).some((i) => /\/photos\/food/.test(i.image || '')),
  )
  return hasFoodPhoto
}

/** Seed catalog into storeDetails once */
let catalogSeeded = false
export function ensurePharmacyCatalogSeeded() {
  if (catalogSeeded) return
  catalogSeeded = true
  const store = storeDetails[STORE]
  if (!store) return
  const storedSections = pharmacyStored?.sections
  const storedTabs = pharmacyStored?.tabs
  if (
    Array.isArray(storedSections) &&
    storedSections.length &&
    !pharmacyCatalogNeedsRebuild(storedSections, storedTabs)
  ) {
    store.sections = cloneDemo(storedSections)
    store.tabs = Array.isArray(storedTabs)
      ? cloneDemo(storedTabs)
      : PHARMACY_CATEGORIES.map((c) => ({ id: c.id, label: c.label, labelAr: c.labelAr }))
  } else {
    store.sections = buildPharmacyStoreSections()
    store.tabs = PHARMACY_CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      labelAr: c.labelAr,
    }))
    persistPharmacy()
  }
}

/* ---------- Pharmacists ---------- */
const seedVendorPharmacists = [
  {
    id: 'ph-1',
    storeId: STORE,
    name: 'Dr. Mona Hassan',
    licenseNumber: 'PH-EG-44821',
    licenseExpiry: daysFromNow(45),
    shift: 'Morning',
    onShift: true,
    approvalsCount: 128,
    licenseFile: 'mona-license.pdf',
    role: 'Pharmacist',
  },
  {
    id: 'ph-2',
    storeId: STORE,
    name: 'Dr. Karim Nabil',
    licenseNumber: 'PH-EG-55210',
    licenseExpiry: daysFromNow(200),
    shift: 'Evening',
    onShift: false,
    approvalsCount: 96,
    licenseFile: 'karim-license.pdf',
    role: 'Pharmacist',
  },
  {
    id: 'ph-3',
    storeId: STORE,
    name: 'Dr. Sara Adel',
    licenseNumber: 'PH-EG-66102',
    licenseExpiry: daysFromNow(18),
    shift: 'Relief',
    onShift: true,
    approvalsCount: 54,
    licenseFile: 'sara-license.pdf',
    role: 'Pharmacist',
    licenseStatus: 'pending',
  },
]

export function getVendorPharmacists(storeId = STORE) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorPharmacistsQueryKey(storeId)) || []
  }
  return vendorPharmacists.filter((p) => p.storeId === storeId)
}

export function getOnShiftPharmacists(storeId = STORE) {
  return getVendorPharmacists(storeId).filter((p) => p.onShift)
}

export function isPharmacistOnShift(storeId = STORE) {
  if (useLiveBackend()) {
    // Owner/manager can review without an on-shift pharmacist row in live mode.
    return true
  }
  return getOnShiftPharmacists(storeId).length > 0
}

export function addVendorPharmacist(storeId, data) {
  if (useLiveBackend()) {
    return PharmacyService.addPharmacist(storeId, data).then(async (row) => {
      await fetchVendorPharmacists(storeId)
      bumpPharmacy()
      return row
    })
  }
  const row = {
    id: `ph-${Date.now()}`,
    storeId,
    name: data.name,
    licenseNumber: data.licenseNumber,
    licenseExpiry: data.licenseExpiry,
    shift: data.shift || 'Morning',
    onShift: Boolean(data.onShift),
    approvalsCount: 0,
    licenseFile: data.licenseFile || 'license.pdf',
    role: 'Pharmacist',
    pendingVerification: true,
    licenseStatus: 'pending',
  }
  vendorPharmacists = [...vendorPharmacists, row]
  bumpPharmacy()
  return row
}

export function setPharmacistOnShift(id, onShift) {
  if (useLiveBackend()) {
    return PharmacyService.setPharmacistOnShift(id, onShift).then(async (row) => {
      const storeId = row?.storeId
      if (storeId) await fetchVendorPharmacists(storeId)
      bumpPharmacy()
      return row
    })
  }
  vendorPharmacists = vendorPharmacists.map((p) => (p.id === id ? { ...p, onShift } : p))
  bumpPharmacy()
}

export function setPharmacistLicenseStatus(id, status, reason = '') {
  vendorPharmacists = vendorPharmacists.map((p) =>
    p.id === id ? { ...p, licenseStatus: status, licenseRejectReason: reason || '' } : p,
  )
  bumpPharmacy()
  return vendorPharmacists.find((p) => p.id === id) || null
}

export function getExpiringPharmacistLicenses(storeId = STORE, withinDays = 60) {
  const now = Date.now()
  return getVendorPharmacists(storeId).filter((p) => {
    const left = (new Date(p.licenseExpiry).getTime() - now) / 86400000
    return left <= withinDays
  })
}

/* ---------- Batches / expiry ---------- */
function makeBatches() {
  const batches = []
  pharmacyMedications.forEach((m, i) => {
    const baseQty = m.requiresPrescription ? 12 + (i % 8) : 20 + (i % 15)
    batches.push({
      id: `batch-${m.id}-a`,
      productId: m.id,
      storeId: STORE,
      batchNo: `B-${1000 + i}`,
      expiry: daysFromNow(10 + (i % 100)),
      quantity: i % 7 === 0 ? 0 : baseQty,
      location: i % 3 === 0 ? 'Cold fridge A' : i % 2 === 0 ? 'Shelf B2' : 'Shelf C1',
      expired: false,
    })
    if (i % 4 === 0) {
      batches.push({
        id: `batch-${m.id}-b`,
        productId: m.id,
        storeId: STORE,
        batchNo: `B-${2000 + i}`,
        expiry: daysFromNow(120 + (i % 40)),
        quantity: 8 + (i % 5),
        location: 'Back store',
        expired: false,
      })
    }
    if (i % 11 === 0) {
      batches.push({
        id: `batch-${m.id}-x`,
        productId: m.id,
        storeId: STORE,
        batchNo: `B-${3000 + i}`,
        expiry: daysFromNow(-5),
        quantity: 3,
        location: 'Quarantine',
        expired: true,
      })
    }
  })
  return batches
}

const seedPharmacyBatches = makeBatches()

export function getPharmacyBatches(storeId = STORE, filters = {}) {
  if (useLiveBackend()) {
    let list = queryClient.getQueryData(vendorBatchesQueryKey(storeId, filters)) ||
      queryClient.getQueryData(vendorBatchesQueryKey(storeId, {})) ||
      []
    if (filters.expiringIn || filters.expiringSoon) {
      const days = Number(filters.expiringIn || filters.withinDays || 30)
      const now = Date.now()
      list = list.filter((b) => {
        if (b.expired || !b.expiry) return false
        const left = (new Date(b.expiry).getTime() - now) / 86400000
        return left >= 0 && left <= days
      })
    }
    if (filters.expired) list = list.filter((b) => b.expired)
    if (filters.lowStock) list = list.filter((b) => !b.expired && b.quantity > 0 && b.quantity <= 5)
    if (filters.outOfStock) list = list.filter((b) => b.quantity <= 0)
    if (filters.productId) list = list.filter((b) => b.productId === filters.productId)
    return list
  }
  let list = pharmacyBatches.filter((b) => b.storeId === storeId)
  const now = Date.now()
  if (filters.expiringIn) {
    const days = Number(filters.expiringIn)
    list = list.filter((b) => {
      if (b.expired) return false
      const left = (new Date(b.expiry).getTime() - now) / 86400000
      return left >= 0 && left <= days
    })
  }
  if (filters.expired) list = list.filter((b) => b.expired || new Date(b.expiry).getTime() < now)
  if (filters.lowStock) list = list.filter((b) => !b.expired && b.quantity > 0 && b.quantity <= 5)
  if (filters.outOfStock) {
    const qtyByProduct = {}
    pharmacyBatches
      .filter((b) => b.storeId === storeId && !b.expired)
      .forEach((b) => {
        qtyByProduct[b.productId] = (qtyByProduct[b.productId] || 0) + b.quantity
      })
    const outIds = new Set(
      pharmacyMedications.filter((m) => (qtyByProduct[m.id] || 0) <= 0).map((m) => m.id),
    )
    list = list.filter((b) => outIds.has(b.productId))
  }
  if (filters.productId) list = list.filter((b) => b.productId === filters.productId)
  return list.sort((a, b) => new Date(a.expiry) - new Date(b.expiry))
}

export function getProductStockTotal(productId) {
  return pharmacyBatches
    .filter((b) => b.productId === productId && !b.expired && new Date(b.expiry) >= new Date())
    .reduce((s, b) => s + b.quantity, 0)
}

export function getNearestProductExpiry(productId) {
  const next = getPharmacyBatches(STORE, { productId })
    .filter((b) => !b.expired && b.quantity > 0 && new Date(b.expiry) >= new Date())
    .sort((a, b) => new Date(a.expiry) - new Date(b.expiry))[0]
  return next?.expiry || null
}

export function getFefoHint(productId) {
  const next = getPharmacyBatches(STORE, { productId })
    .filter((b) => !b.expired && b.quantity > 0 && new Date(b.expiry) >= new Date())
    .sort((a, b) => new Date(a.expiry) - new Date(b.expiry))[0]
  return next ? `Use batch #${next.batchNo} first` : null
}

export function getExpiringBatchCount(storeId = STORE, withinDays = 30) {
  return getPharmacyBatches(storeId, { expiringIn: withinDays }).length
}

export function getOutOfStockCount(storeId = STORE) {
  return pharmacyMedications.filter((m) => getProductStockTotal(m.id) <= 0).length
}

export function addPharmacyBatch(storeId, data) {
  if (useLiveBackend()) {
    return PharmacyService.addBatch(storeId, data).then(async (row) => {
      await fetchPharmacyBatches(storeId)
      bumpPharmacy()
      return row
    })
  }
  const row = {
    id: `batch-${Date.now()}`,
    storeId,
    productId: data.productId,
    batchNo: data.batchNo || `B-${Math.floor(Math.random() * 9000) + 1000}`,
    expiry: data.expiry,
    quantity: Number(data.quantity) || 0,
    location: data.location || 'Shelf A1',
    expired: false,
  }
  pharmacyBatches = [...pharmacyBatches, row]
  bumpPharmacy()
  return row
}

export function adjustPharmacyBatch(batchId, qtyDelta, reason) {
  if (useLiveBackend()) {
    return PharmacyService.adjustBatch(batchId, qtyDelta).then(async (row) => {
      if (row?.storeId) await fetchPharmacyBatches(row.storeId)
      bumpPharmacy()
      return row
    })
  }
  pharmacyBatches = pharmacyBatches.map((b) => {
    if (b.id !== batchId) return b
    return {
      ...b,
      quantity: Math.max(0, b.quantity + qtyDelta),
      lastAdjustReason: reason || '',
      lastAdjustedAt: Date.now(),
    }
  })
  bumpPharmacy()
}

export function markBatchExpired(batchId) {
  pharmacyBatches = pharmacyBatches.map((b) =>
    b.id === batchId ? { ...b, expired: true, quantity: 0 } : b,
  )
  bumpPharmacy()
}

/** Legacy helper used by VendorInventory */
export function getPharmacyExpiry(productId) {
  const batch = getPharmacyBatches(STORE, { productId }).find((b) => !b.expired)
  if (!batch) return null
  const daysLeft = Math.ceil((new Date(batch.expiry).getTime() - Date.now()) / 86400000)
  return { expiry: batch.expiry, daysLeft, batchNo: batch.batchNo }
}

/* ---------- Prescriptions ---------- */
const seedVendorPrescriptions = [
  {
    id: 'rx-1',
    storeId: STORE,
    orderId: 'vo-rx-01',
    orderNumber: 'PZ-RX-901',
    customer: 'Layla M.',
    pet: { name: 'Mimi', species: 'Cat', weightKg: 3.8 },
    vetName: 'Dr. Hana Karim',
    vetClinic: 'Paws & Claws Clinic',
    items: [
      { productId: pharmacyMedications[0].id, name: pharmacyMedications[0].name, qty: 1, requiresRx: true },
      { productId: pharmacyMedications[12].id, name: pharmacyMedications[12].name, qty: 1, requiresRx: false },
    ],
    status: 'pending',
    uploadedAtMs: minsAgo(6),
    images: [],
    notes: 'Amoxicillin for UTI — 7 days',
    checklist: { vetName: false, dateValid: false, dosageMatch: false, speciesMatch: false },
    log: [],
    requestInfo: '',
  },
  {
    id: 'rx-2',
    storeId: STORE,
    orderId: 'vo-rx-02',
    orderNumber: 'PZ-RX-900',
    customer: 'Hassan R.',
    pet: { name: 'Bella', species: 'Dog', weightKg: 12 },
    vetName: 'Dr. Lina Farouk',
    vetClinic: 'Nile Pet Hospital',
    items: [
      { productId: pharmacyMedications[20].id, name: pharmacyMedications[20].name, qty: 1, requiresRx: true },
    ],
    status: 'pending',
    uploadedAtMs: minsAgo(12),
    images: [],
    notes: 'Ear drops · twice daily',
    checklist: { vetName: false, dateValid: false, dosageMatch: false, speciesMatch: false },
    log: [],
    requestInfo: '',
  },
  {
    id: 'rx-3',
    storeId: STORE,
    orderId: 'vo-rx-03',
    orderNumber: 'PZ-RX-899',
    customer: 'Reem H.',
    pet: { name: 'Rocky', species: 'Dog', weightKg: 28 },
    vetName: 'Dr. Omar Saleh',
    vetClinic: 'Care Vet Center',
    items: [
      { productId: pharmacyMedications[6].id, name: pharmacyMedications[6].name, qty: 1, requiresRx: false },
    ],
    status: 'approved',
    uploadedAtMs: minsAgo(90),
    images: [],
    notes: 'Approved · flea treatment',
    checklist: { vetName: true, dateValid: true, dosageMatch: true, speciesMatch: true },
    log: [
      {
        action: 'approved',
        pharmacistId: 'ph-1',
        pharmacistName: 'Dr. Mona Hassan',
        at: minsAgo(80),
        note: '',
      },
    ],
    requestInfo: '',
  },
  {
    id: 'rx-4',
    storeId: STORE,
    orderId: 'vo-rx-04',
    orderNumber: 'PZ-RX-898',
    customer: 'Nour A.',
    pet: { name: 'Luna', species: 'Dog', weightKg: 22 },
    vetName: 'Dr. Sara Adel',
    vetClinic: 'Maadi Vet Care',
    items: [
      { productId: pharmacyMedications[26].id, name: pharmacyMedications[26].name, qty: 2, requiresRx: true },
    ],
    status: 'pending',
    uploadedAtMs: minsAgo(15),
    images: [],
    notes: 'Carprofen · pain relief after surgery',
    checklist: { vetName: false, dateValid: false, dosageMatch: false, speciesMatch: false },
    log: [],
    requestInfo: '',
  },
  {
    id: 'rx-5',
    storeId: STORE,
    orderId: 'vo-rx-05',
    orderNumber: 'PZ-RX-897',
    customer: 'Omar K.',
    pet: { name: 'Milo', species: 'Cat', weightKg: 4.2 },
    vetName: 'Dr. Hana Karim',
    vetClinic: 'Paws & Claws',
    items: [
      { productId: pharmacyMedications[28].id, name: pharmacyMedications[28].name, qty: 1, requiresRx: true },
    ],
    status: 'rejected',
    uploadedAtMs: minsAgo(180),
    images: [],
    notes: 'Expired prescription',
    rejectReason: 'expired',
    checklist: { vetName: true, dateValid: false, dosageMatch: true, speciesMatch: true },
    log: [
      {
        action: 'rejected',
        pharmacistId: 'ph-1',
        pharmacistName: 'Dr. Mona Hassan',
        at: minsAgo(170),
        note: 'Prescription dated 5 months ago.',
        reason: 'expired',
      },
    ],
    requestInfo: '',
  },
]

export const RX_REJECT_REASONS = ['unclear', 'expired', 'wrong_item', 'not_vet']

export function getVendorPrescriptions(storeId, { status } = {}) {
  if (useLiveBackend()) {
    let list = queryClient.getQueryData(vendorPrescriptionsQueryKey(storeId)) || []
    if (status) list = list.filter((p) => p.status === status)
    return [...list].sort((a, b) => a.uploadedAtMs - b.uploadedAtMs)
  }
  let list = vendorPrescriptions.filter((p) => p.storeId === storeId)
  if (status) list = list.filter((p) => p.status === status)
  return list.sort((a, b) => a.uploadedAtMs - b.uploadedAtMs)
}

export function getVendorPrescription(id) {
  if (useLiveBackend()) {
    const caches = queryClient.getQueriesData({ queryKey: ['vendor-prescriptions'] })
    for (const [, list] of caches) {
      if (!Array.isArray(list)) continue
      const found = list.find((p) => p.id === id)
      if (found) return found
    }
    return queryClient.getQueryData(['vendor-prescription', id]) || null
  }
  return vendorPrescriptions.find((p) => p.id === id) || null
}

/** Pending Rx = every live new order still awaiting prescription approval. */
export function getPendingPrescriptionCount(storeId) {
  return getVendorOrders(storeId, { tab: 'live' }).filter(
    (o) => o.status === 'new' && o.pharmacyStatus === 'awaiting_approval',
  ).length
}

export function getRxSlaRemainingMs(rx, now = Date.now()) {
  return Math.max(0, rx.uploadedAtMs + SLA_MS - now)
}

export function getRxSlaLabel(rx, now = Date.now()) {
  const ms = getRxSlaRemainingMs(rx, now)
  const sec = Math.ceil(ms / 1000)
  if (sec <= 0) return 'Overdue'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function pushLog(rx, entry) {
  rx.log = [...(rx.log || []), { ...entry, at: entry.at || Date.now() }]
}

function requirePharmacist(storeId) {
  const onShift = getOnShiftPharmacists(storeId)
  if (!onShift.length) return { ok: false, error: 'no_pharmacist' }
  return { ok: true, pharmacist: onShift[0] }
}

export function setPrescriptionStatus(id, status, extra = {}) {
  if (useLiveBackend()) {
    if (status === 'approved' || status === 'rejected') {
      return PharmacyService.reviewPrescription(
        id,
        status,
        extra.rejectReason || extra.reason || null,
      )
        .then(async (row) => {
          queryClient.setQueryData(['vendor-prescription', id], row)
          if (row?.storeId) await fetchVendorPrescriptions(row.storeId)
          await queryClient.invalidateQueries({ queryKey: ['vendor-orders'] })
          bumpPharmacy()
          return { ok: true, ...row }
        })
        .catch((err) => ({ ok: false, error: String(err?.message || err) }))
    }
    // needs_info / other — update request_info only (not via review RPC)
    return PharmacyService.getPrescription(id).then(async (found) => {
      if (!found) return null
      bumpPharmacy()
      return { ok: true, ...found, status: found.status, requestInfo: extra.requestInfo }
    })
  }
  const found = vendorPrescriptions.find((p) => p.id === id)
  if (!found) return null
  const gate = requirePharmacist(found.storeId)
  if (!gate.ok && ['approved', 'rejected', 'needs_info'].includes(status)) {
    return { ok: false, error: gate.error }
  }
  const pharmacist = gate.pharmacist
  found.status = status
  if (extra.rejectReason) found.rejectReason = extra.rejectReason
  if (extra.requestInfo) found.requestInfo = extra.requestInfo
  if (extra.checklist) found.checklist = { ...found.checklist, ...extra.checklist }
  if (extra.substitute) {
    found.items = found.items.map((it) =>
      it.productId === extra.substitute.from
        ? {
            ...it,
            productId: extra.substitute.to,
            name: getPharmacyMedication(extra.substitute.to)?.name || it.name,
            substituted: true,
          }
        : it,
    )
    if (found.orderId) {
      import('./vendor.js').then((v) => {
        const live = v.getVendorOrder?.(found.orderId)
        if (!live) return
        const med = getPharmacyMedication(extra.substitute.to)
        const items = (live.items || []).map((it) =>
          it.id === extra.substitute.from
            ? {
                ...it,
                id: extra.substitute.to,
                name: med?.name || it.name,
                price: med?.price ?? it.price,
                substituted: true,
              }
            : it,
        )
        const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
        v.updateVendorLiveOrder?.(found.orderId, {
          items,
          pharmacyStatus: 'substituted',
          totals: {
            ...live.totals,
            subtotal,
            total: Math.max(
              0,
              subtotal + (live.totals?.delivery || 0) - (live.totals?.discount || 0) + (live.totals?.serviceFee || 0),
            ),
          },
        })
        import('./orderBridge.js').then((b) => b.syncCustomerOrderFromVendor?.(found.orderId))
      })
    }
  }
  if (pharmacist) {
    pushLog(found, {
      action: status,
      pharmacistId: pharmacist.id,
      pharmacistName: pharmacist.name,
      note: extra.note || extra.requestInfo || '',
      reason: extra.rejectReason || '',
    })
    pharmacist.approvalsCount += 1
  }
  if (status === 'approved' && found.orderId) {
    unlockPharmacyOrder(found.orderId)
    import('./orderBridge.js').then((b) => {
      b.syncCustomerOrderFromVendor?.(found.orderId)
      import('./myOrders.js').then((m) =>
        m.patchMyOrder?.(found.orderId, { pharmacyStatus: 'approved' }),
      )
    })
  }
  if (status === 'needs_info' && found.orderId) {
    import('./myOrders.js').then((m) =>
      m.patchMyOrder?.(found.orderId, {
        pharmacyStatus: 'needs_info',
        statusLabel: 'Prescription needs info',
      }),
    )
  }
  if (status === 'rejected' && found.orderId) {
    import('./vendor.js').then((v) => {
      const live = v.getVendorOrder?.(found.orderId)
      if (!live) return
      const rxIds = new Set((found.items || []).map((i) => i.productId))
      const items = (live.items || []).filter((it) => !rxIds.has(it.id))
      if (!items.length) {
        v.rejectVendorOrder?.(found.orderId, 'other')
        return
      }
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
      v.updateVendorLiveOrder?.(found.orderId, {
        items,
        itemCount: items.reduce((s, i) => s + i.qty, 0),
        pharmacyStatus: 'rejected',
        totals: {
          ...live.totals,
          subtotal,
          total: Math.max(
            0,
            subtotal + (live.totals?.delivery || 0) - (live.totals?.discount || 0) + (live.totals?.serviceFee || 0),
          ),
        },
      })
      import('./orderBridge.js').then((b) => b.syncCustomerOrderFromVendor?.(found.orderId))
    })
  }
  bumpPharmacy()
  // Notify customer of Rx decision
  import('./notifications.js').then((n) => {
    const title =
      status === 'approved'
        ? 'Prescription approved'
        : status === 'rejected'
          ? 'Prescription rejected'
          : status === 'needs_info'
            ? 'Prescription needs info'
            : 'Prescription updated'
    n.pushCustomerNotification?.({
      id: `n-rx-${id}-${Date.now()}`,
      type: 'orders',
      filter: 'orders',
      title,
      titleAr: title,
      body: extra.requestInfo || extra.note || `Rx for order ${found.orderNumber} is ${status}.`,
      bodyAr: extra.requestInfo || extra.note || '',
      to: found.orderId ? `/orders/track/${found.orderId}` : '/orders',
    })
  })
  if (status === 'approved' && found.orderId) {
    import('./orderBridge.js').then((b) => b.syncCustomerOrderFromVendor?.(found.orderId))
  }
  return { ok: true, rx: { ...found } }
}

export function addCustomerPrescription({
  storeId = STORE,
  orderId,
  orderNumber,
  customer,
  pet,
  image,
  items,
  notes,
}) {
  const row = {
    id: `rx-cust-${Date.now()}`,
    storeId,
    orderId,
    orderNumber,
    customer: customer || 'Customer',
    pet: pet || { name: 'Pet', species: 'Dog', weightKg: 0 },
    vetName: '',
    vetClinic: '',
    items: items || [],
    status: 'pending',
    uploadedAtMs: Date.now(),
    images: image ? [image] : [],
    notes: notes || '',
    checklist: { vetName: false, dateValid: false, dosageMatch: false, speciesMatch: false },
    log: [],
    requestInfo: '',
  }
  vendorPrescriptions = [row, ...vendorPrescriptions]
  bumpPharmacy()
  return row
}

export function updatePrescriptionChecklist(id, checklist) {
  const found = vendorPrescriptions.find((p) => p.id === id)
  if (!found) return null
  found.checklist = { ...found.checklist, ...checklist }
  bumpPharmacy()
  return { ...found }
}

/* ---------- Pharmacy settings ---------- */
const seedPharmacySettings = {
  storeId: STORE,
  licenseNumber: 'PHARM-CAI-2209',
  licenseExpiry: daysFromNow(30),
  coldChainDelivery: true,
  coldChainZones: ['Maadi', 'New Cairo'],
  rxApprovalSlaMin: 10,
  rxPaused: false,
}

pharmacyStored = loadDemo(DEMO_STORAGE_KEYS.vendorPharmacy, null)

export let vendorPharmacists = Array.isArray(pharmacyStored?.pharmacists)
  ? pharmacyStored.pharmacists
  : cloneDemo(seedVendorPharmacists)
export let pharmacyBatches = Array.isArray(pharmacyStored?.batches)
  ? pharmacyStored.batches
  : cloneDemo(seedPharmacyBatches)
function hydratePrescriptions(stored) {
  if (!Array.isArray(stored) || !stored.length) return cloneDemo(seedVendorPrescriptions)
  const byId = Object.fromEntries(stored.map((r) => [r.id, r]))
  return seedVendorPrescriptions.map((seed) => {
    const cur = byId[seed.id]
    // Pending trio (awaiting approval orders) always match seed order numbers
    if (seed.status === 'pending') return cloneDemo(seed)
    if (!cur) return cloneDemo(seed)
    return {
      ...cur,
      orderId: seed.orderId,
      orderNumber: seed.orderNumber,
    }
  })
}

export let vendorPrescriptions = hydratePrescriptions(pharmacyStored?.prescriptions)
export let pharmacySettings = pharmacyStored?.settings
  ? { ...seedPharmacySettings, ...pharmacyStored.settings }
  : cloneDemo(seedPharmacySettings)

export function getPharmacySettings(storeId = STORE) {
  return { ...pharmacySettings, storeId }
}

export function setPharmacySettings(patch) {
  pharmacySettings = { ...pharmacySettings, ...patch }
  bumpPharmacy()
  return { ...pharmacySettings }
}

export function syncRxPausedWithShift(storeId = STORE) {
  const onShift = isPharmacistOnShift(storeId)
  if (!onShift && !pharmacySettings.rxPaused) {
    pharmacySettings = { ...pharmacySettings, rxPaused: true }
    bumpPharmacy()
  }
  return pharmacySettings.rxPaused || !onShift
}

/* ---------- Analytics extras ---------- */
export function getPharmacyAnalyticsExtras(storeId = STORE) {
  const all = getVendorPrescriptions(storeId)
  const decided = all.filter((r) => ['approved', 'rejected'].includes(r.status))
  const approved = decided.filter((r) => r.status === 'approved').length
  const approvalRate = decided.length ? Math.round((approved / decided.length) * 1000) / 10 : 0
  const avgApprovalMin = 4.8
  const rejectionReasons = RX_REJECT_REASONS.map((reason) => ({
    reason,
    count: all.filter((r) => r.rejectReason === reason).length || (reason === 'expired' ? 1 : 0),
  }))
  const topCategories = PHARMACY_CATEGORIES.slice(0, 5).map((c, i) => ({
    id: c.id,
    label: c.label,
    sales: 12000 - i * 1800,
  }))
  const expiryLossesEgp = 1860
  return { approvalRate, avgApprovalMin, rejectionReasons, topCategories, expiryLossesEgp }
}

export function getPharmacyDashKpis(storeId = STORE) {
  return {
    ordersToday: 18,
    revenueToday: 6420,
    rxPending: getPendingPrescriptionCount(storeId),
    expiring30: getExpiringBatchCount(storeId, 30),
    outOfStock: getOutOfStockTotalSafe(storeId),
    topMeds: pharmacyMedications.slice(0, 5).map((m, i) => ({
      id: m.id,
      name: m.name,
      nameAr: m.nameAr,
      image: m.image || '',
      dosageForm: m.dosageForm,
      sold: 42 - i * 6,
      revenue: (42 - i * 6) * m.price,
    })),
    salesSeries: [4200, 3800, 5100, 4700, 5600, 6100, 6420].map((sales, i, arr) => {
      const d = new Date()
      d.setHours(12, 0, 0, 0)
      d.setDate(d.getDate() - (arr.length - 1 - i))
      return { dayKey: d.toISOString().slice(0, 10), sales }
    }),
  }
}

function getOutOfStockTotalSafe(storeId) {
  try {
    return getOutOfStockCount(storeId)
  } catch {
    return 0
  }
}

registerPharmacistOnShiftChecker(isPharmacistOnShift)

registerDemoReload(DEMO_STORAGE_KEYS.vendorPharmacy, (data) => {
  if (!data || typeof data !== 'object') return
  if (Array.isArray(data.pharmacists)) vendorPharmacists = data.pharmacists
  if (Array.isArray(data.batches)) pharmacyBatches = data.batches
  if (Array.isArray(data.prescriptions)) vendorPrescriptions = data.prescriptions
  if (data.settings) pharmacySettings = { ...seedPharmacySettings, ...data.settings }
  const store = storeDetails[STORE]
  if (store && Array.isArray(data.sections)) store.sections = cloneDemo(data.sections)
  if (store && Array.isArray(data.tabs)) store.tabs = cloneDemo(data.tabs)
  emitVendorChange()
})

