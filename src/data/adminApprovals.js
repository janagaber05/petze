import * as AdminService from '../services/admin.service.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { setVendorVerificationStatus } from './vendorAuth.js'
import { setProviderVerificationStatus } from './providerAuth.js'
import { getVendorSettings, pushVendorNotification } from './vendor.js'
import { pushProviderNotification } from './providerPanel.js'
import {
  getVendorPharmacists,
  setPharmacistLicenseStatus,
} from './vendorPharmacy.js'
import { setPartnerVerificationOverride } from './adminModeration.js'
import { hydrateOnce, liveResult, toMs, useLiveBackend } from './adminLive.js'

const listeners = new Set()
let revision = 0

function daysAgo(n) {
  return Date.now() - n * 86400000
}

const seedPending = [
  {
    id: 'ap-v1',
    kind: 'vendor',
    type: 'kitchen',
    businessName: 'Cairo Pet Kitchen',
    contactName: 'Mariam Fawzy',
    email: 'mariam@cairokitchen.eg',
    phone: '01005550101',
    area: 'Nasr City',
    address: '14 Abbas El Akkad, Nasr City',
    submittedAt: daysAgo(2),
    docs: [
      { id: 'd1', name: 'Trade license', type: 'PDF', url: '/docs/placeholder.svg' },
      { id: 'd2', name: 'Food safety cert', type: 'PDF', url: '/docs/placeholder.svg' },
      { id: 'd3', name: 'National ID', type: 'JPG', url: '/docs/placeholder.svg' },
    ],
    status: 'pending',
    storeId: null,
  },
  {
    id: 'ap-v2',
    kind: 'vendor',
    type: 'store',
    businessName: 'Paws & More Heliopolis',
    contactName: 'Tamer Naguib',
    email: 'tamer@pawsmore.eg',
    phone: '01006660202',
    area: 'Heliopolis',
    address: '22 El Merghany, Heliopolis',
    submittedAt: daysAgo(4),
    docs: [
      { id: 'd1', name: 'Trade license', type: 'PDF', url: '/docs/placeholder.svg' },
      { id: 'd2', name: 'Shop photo', type: 'JPG', url: '/docs/placeholder.svg' },
    ],
    status: 'pending',
    storeId: null,
  },
  {
    id: 'ap-p1',
    kind: 'provider',
    type: 'vet',
    businessName: 'Maadi Pet Clinic',
    contactName: 'Dr. Hana Karim',
    email: 'hana@maadiclinic.eg',
    phone: '01007770303',
    area: 'Maadi',
    address: '9 St. 9, Maadi',
    submittedAt: daysAgo(1),
    docs: [
      { id: 'd1', name: 'Medical license', type: 'PDF', url: '/docs/placeholder.svg' },
      { id: 'd2', name: 'Clinic exterior', type: 'JPG', url: '/docs/placeholder.svg' },
      { id: 'd3', name: 'National ID', type: 'JPG', url: '/docs/placeholder.svg' },
    ],
    status: 'pending',
    providerId: null,
  },
  {
    id: 'ap-p2',
    kind: 'provider',
    type: 'groomer',
    businessName: 'Fluff & Buff Grooming',
    contactName: 'Nadine Samy',
    email: 'nadine@fluffbuff.eg',
    phone: '01008880404',
    area: 'Zamalek',
    address: '5 Brazil St, Zamalek',
    submittedAt: daysAgo(3),
    docs: [
      { id: 'd1', name: 'Trade license', type: 'PDF', url: '/docs/placeholder.svg' },
      { id: 'd2', name: 'Salon photo', type: 'JPG', url: '/docs/placeholder.svg' },
    ],
    status: 'pending',
    providerId: null,
  },
  {
    id: 'ap-k1',
    kind: 'kennel',
    type: 'kennel',
    businessName: 'Golden Paws Kennel',
    contactName: 'Sherif Mansour',
    email: 'sherif@goldenpaws.eg',
    phone: '01009990505',
    area: '6th of October',
    address: 'Compound Gate 2, 6th of October',
    submittedAt: daysAgo(5),
    docs: [
      { id: 'd1', name: 'Kennel license', type: 'PDF', url: '/docs/placeholder.svg' },
      { id: 'd2', name: 'Facility photo', type: 'JPG', url: '/docs/placeholder.svg' },
      { id: 'd3', name: 'Breeding permit', type: 'PDF', url: '/docs/placeholder.svg' },
    ],
    status: 'pending',
    storeId: null,
  },
  {
    id: 'ap-ph1',
    kind: 'pharmacist',
    type: 'pharmacist',
    businessName: 'Dr. Sara Adel',
    contactName: 'Dr. Sara Adel',
    email: 'sara@nilepharmacy.eg',
    phone: '01001110606',
    area: 'Maadi',
    address: 'Nile Pet Pharmacy',
    submittedAt: daysAgo(1),
    docs: [{ id: 'd1', name: 'Pharmacist license', type: 'PDF', url: '/docs/placeholder.svg' }],
    status: 'pending',
    pharmacistId: 'ph-3',
    storeId: 'nile-pharmacy',
  },
]

function normalizeDocs(docs = []) {
  return docs.map((d, i) => {
    const name = d.name || `Document ${i + 1}`
    const looksLikePhoto = typeof d.url === 'string' && d.url.includes('/photos/')
    const type =
      d.type ||
      (/\.pdf$/i.test(name) || /license|cert|permit|id/i.test(name) ? 'PDF' : 'JPG')
    return {
      ...d,
      id: d.id || `d${i + 1}`,
      name,
      type,
      url: looksLikePhoto || !d.url ? '/docs/placeholder.svg' : d.url,
    }
  })
}

function normalizeApprovals(list) {
  return cloneDemo(list).map((row) => ({ ...row, docs: normalizeDocs(row.docs) }))
}

let approvals = []
if (!useLiveBackend()) {
  approvals = loadDemo(DEMO_STORAGE_KEYS.adminApprovals, null)
  if (!Array.isArray(approvals) || !approvals.length) approvals = cloneDemo(seedPending)
  else approvals = normalizeApprovals(approvals)
}

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminApprovals, approvals)
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

function mapApplication(row) {
  const payload = row.payload || {}
  const kind = row.kind === 'sos_partner' ? 'provider' : row.kind
  return {
    id: row.id,
    kind,
    type: row.subtype || (kind === 'kennel' ? 'kennel' : kind),
    businessName: row.business_name || '',
    contactName: row.contact_name || '',
    email: row.email || '',
    phone: row.phone || '',
    area: row.area_label || '',
    address: row.address_line || '',
    submittedAt: toMs(row.created_at),
    docs: normalizeDocs(payload.docs || payload.documents || []),
    status: row.status,
    storeId: row.store_id || null,
    providerId: row.provider_id || null,
    pharmacistId: row.pharmacist_id || null,
    rejectReason: row.reject_reason || '',
    live: true,
  }
}

function mapPharmacist(row) {
  return {
    id: `ph-${row.id}`,
    kind: 'pharmacist',
    type: 'pharmacist',
    businessName: row.name || '',
    contactName: row.name || '',
    email: '',
    phone: row.phone || '',
    area: '',
    address: row.stores?.name_en || '',
    submittedAt: toMs(row.created_at),
    docs: normalizeDocs([{ name: 'Pharmacist license' }]),
    status: 'pending',
    pharmacistId: row.id,
    storeId: row.store_id || null,
    pharmacistOnly: true,
    live: true,
  }
}

async function loadLiveApprovals() {
  const [apps, pharmacists] = await Promise.all([
    AdminService.listVerificationApplications({ status: 'pending' }),
    AdminService.listPharmacistsPending(),
  ])
  const linked = new Set(apps.map((a) => a.pharmacist_id).filter(Boolean))
  approvals = [
    ...apps.map(mapApplication),
    ...pharmacists.filter((p) => !linked.has(p.id)).map(mapPharmacist),
  ]
  emit()
}

export function refreshAdminApprovals(force = true) {
  return hydrateOnce('approvals', loadLiveApprovals, { force })
}

/** Lets other admin facades (dashboard) nudge subscribers. */
export function notifyAdminApprovalsListeners() {
  emit()
}

function notify() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

function emit() {
  revision += 1
  listeners.forEach((l) => l())
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

export function subscribeAdminApprovals(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminApprovals(false)
  return () => listeners.delete(listener)
}

export function getAdminApprovalsRevision() {
  return revision
}

export function getPendingApprovals(tab = 'vendors') {
  const kindMap = {
    vendors: (a) => a.kind === 'vendor' && a.type !== 'kennel',
    providers: (a) => a.kind === 'provider',
    kennels: (a) => a.kind === 'kennel' || a.type === 'kennel',
    pharmacists: (a) => a.kind === 'pharmacist',
  }
  const match = kindMap[tab] || kindMap.vendors
  return approvals.filter((a) => a.status === 'pending' && match(a))
}

export function getApprovalCounts() {
  return {
    vendors: getPendingApprovals('vendors').length,
    providers: getPendingApprovals('providers').length,
    kennels: getPendingApprovals('kennels').length,
    pharmacists: getPendingApprovals('pharmacists').length,
  }
}

export function getApproval(id) {
  return approvals.find((a) => a.id === id) || null
}

export function getExpiringDocuments(withinDays = 30) {
  const now = Date.now()
  const limit = now + withinDays * 86400000
  const rows = []
  ;['paws-kitchen', 'pet-mart', 'nile-pharmacy'].forEach((storeId) => {
    const settings = getVendorSettings(storeId)
    ;(settings.documents || []).forEach((doc) => {
      const exp = new Date(doc.expires).getTime()
      if (exp <= limit) {
        rows.push({
          id: `${storeId}-${doc.id}`,
          storeId,
          storeName: settings.name,
          name: doc.name,
          expires: doc.expires,
          status: doc.status,
          kind: 'vendor-doc',
        })
      }
    })
  })
  getVendorPharmacists('nile-pharmacy').forEach((p) => {
    const exp = new Date(p.licenseExpiry).getTime()
    if (exp <= limit) {
      rows.push({
        id: `pharm-${p.id}`,
        storeId: p.storeId,
        storeName: p.name,
        name: `License ${p.licenseNumber}`,
        expires: p.licenseExpiry,
        status: 'expiring',
        kind: 'pharmacist',
        pharmacistId: p.id,
      })
    }
  })
  return rows.sort((a, b) => new Date(a.expires) - new Date(b.expires))
}

function notifyPartner(row, title, body, titleAr, bodyAr) {
  if (row.kind === 'provider') {
    pushProviderNotification({
      id: `pn-ap-${row.id}-${Date.now()}`,
      type: 'verification',
      title,
      titleAr,
      body,
      bodyAr,
      to: '/provider/verification',
    })
    return
  }
  const storeId = row.storeId || 'paws-kitchen'
  pushVendorNotification({
    storeId,
    type: 'verification',
    title,
    titleAr,
    body,
    bodyAr,
    to: '/vendor/verification',
  })
}

function decideApprovalLive(row, decision, { reason = '', message = '' } = {}) {
  if (decision === 'reject' && !reason) return { ok: false, error: 'reason_required' }
  if (decision === 'request_info' && !message) return { ok: false, error: 'message_required' }
  if (!['approve', 'reject', 'request_info'].includes(decision)) {
    return { ok: false, error: 'unknown' }
  }
  const statusMap = { approve: 'approved', reject: 'rejected', request_info: 'needs_info' }
  row.status = statusMap[decision]
  row.decidedAt = Date.now()
  if (reason) row.rejectReason = reason
  if (message) row.infoMessage = message
  const snapshot = { ...row }
  emit()
  const task = async () => {
    // No RPC for "request info" (decide_verification is approved|rejected only).
    if (decision === 'request_info') return null
    const approve = decision === 'approve'
    if (row.pharmacistOnly) {
      return AdminService.verifyPharmacistLicense(row.pharmacistId, approve, approve ? null : reason)
    }
    return AdminService.decideVerification(row.id, approve ? 'approved' : 'rejected', reason || null)
  }
  return liveResult({ ok: true, row: snapshot }, task, {
    onDone: () => refreshAdminApprovals(true),
    onError: () => refreshAdminApprovals(true),
  })
}

/** Mock: sync `{ ok, row }`. Live: same shape now (optimistic) and thenable for the server result. */
export function decideApproval(id, decision, { reason = '', message = '' } = {}) {
  const row = approvals.find((a) => a.id === id)
  if (!row || row.status !== 'pending') return null
  if (useLiveBackend()) return decideApprovalLive(row, decision, { reason, message })

  if (decision === 'approve') {
    row.status = 'approved'
    row.decidedAt = Date.now()
    if (row.kind === 'pharmacist' && row.pharmacistId) {
      setPharmacistLicenseStatus(row.pharmacistId, 'approved')
    } else if (row.kind === 'provider') {
      setPartnerVerificationOverride(row.id, 'approved')
      try {
        setProviderVerificationStatus('approved')
      } catch {
        /* ignore if not logged in as that provider */
      }
    } else {
      setPartnerVerificationOverride(row.id, 'approved')
      try {
        setVendorVerificationStatus('approved')
      } catch {
        /* ignore */
      }
    }
    notifyPartner(
      row,
      'Verification approved',
      'Your Petze partner account is verified. You can use all panel features.',
      'تمت الموافقة على التحقق',
      'تم التحقق من حساب الشريك. يمكنك استخدام كل ميزات اللوحة.',
    )
  } else if (decision === 'reject') {
    if (!reason) return { ok: false, error: 'reason_required' }
    row.status = 'rejected'
    row.rejectReason = reason
    row.decidedAt = Date.now()
    if (row.kind === 'pharmacist' && row.pharmacistId) {
      setPharmacistLicenseStatus(row.pharmacistId, 'rejected', reason)
    } else if (row.kind === 'provider') {
      setPartnerVerificationOverride(row.id, 'rejected', reason)
      try {
        setProviderVerificationStatus('rejected')
      } catch {
        /* ignore */
      }
    } else {
      setPartnerVerificationOverride(row.id, 'rejected', reason)
      try {
        setVendorVerificationStatus('rejected')
      } catch {
        /* ignore */
      }
    }
    notifyPartner(
      row,
      'Verification rejected',
      reason,
      'رُفض التحقق',
      reason,
    )
  } else if (decision === 'request_info') {
    if (!message) return { ok: false, error: 'message_required' }
    row.status = 'needs_info'
    row.infoMessage = message
    row.decidedAt = Date.now()
    setPartnerVerificationOverride(row.id, 'pending', message)
    notifyPartner(
      row,
      'More information needed',
      message,
      'مطلوب معلومات إضافية',
      message,
    )
  } else {
    return { ok: false, error: 'unknown' }
  }

  notify()
  logAdminAction({
    admin: adminName(),
    action: `approval.${decision}`,
    targetType: row.kind,
    targetId: row.id,
    note: reason || message,
  })
  return { ok: true, row: { ...row } }
}

export function notifyExpiringDocument(doc) {
  pushVendorNotification({
    storeId: doc.storeId,
    type: 'documents',
    title: 'Document expiring soon',
    titleAr: 'مستند قاربت صلاحيته',
    body: `${doc.name} expires on ${doc.expires}. Please renew.`,
    bodyAr: `${doc.name} ينتهي في ${doc.expires}. يرجى التجديد.`,
    to: '/vendor/settings',
  })
  logAdminAction({
    admin: adminName(),
    action: 'documents.notify',
    targetType: doc.kind,
    targetId: doc.id,
    note: doc.name,
  })
  return { ok: true }
}

registerDemoReload(DEMO_STORAGE_KEYS.adminApprovals, (data) => {
  if (useLiveBackend()) return
  approvals =
    Array.isArray(data) && data.length ? normalizeApprovals(data) : cloneDemo(seedPending)
  emit()
})
