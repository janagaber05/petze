/**
 * Admin Part 3 — SOS network + stray reports.
 */
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { isVetSosExcluded, setVetSosNetwork } from './adminModeration.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import { pushCustomerNotification } from './notifications.js'
import {
  getDashboardKpis,
  getProviderHours,
  getProviderStatus,
  isEmergencyAvailable,
  pushProviderNotification,
  setEmergencyAvailable,
  setProviderStatus,
  subscribeProviderPanel,
} from './providerPanel.js'
import { getProvider } from './providerProfiles.js'
import {
  getStrayPartnerIds,
  isStrayPartner,
  setPartnerOpenOverride,
  setStrayPartner,
  strayPartners,
  subscribeStrayPartners,
} from './strayPartners.js'
import { serviceProviders } from './services.js'
import { hydrateOnce, isUuid, liveResult, toMs, useLiveBackend } from './adminLive.js'
import * as AdminService from '../services/admin.service.js'

const listeners = new Set()
let revision = 0
const now = Date.now()
const DAY = 86400000

const seedReports = [
  {
    id: 'sr-1',
    animal: 'dog',
    conditions: ['Hit by car', "Can't walk"],
    consciousness: 'weak',
    note: 'Near Degla Park gate, bleeding from hind leg.',
    address: 'Road 9, Maadi',
    landmark: 'Degla Park',
    lat: 29.961,
    lng: 31.27,
    photos: ['/photos/mix.jpg'],
    status: 'new',
    partnerId: null,
    reporterName: 'Nour A.',
    createdAt: now - 2 * 3600000,
    updatedAt: now - 2 * 3600000,
  },
  {
    id: 'sr-2',
    animal: 'cat',
    conditions: ['Weak/sick'],
    consciousness: 'alert',
    note: 'Skinny kitten under cars on Street 6.',
    address: 'Street 6, Maadi',
    landmark: '',
    lat: 29.958,
    lng: 31.272,
    photos: ['/photos/kitten.jpg'],
    status: 'assigned',
    partnerId: 'sp-maadi-rescue',
    reporterName: 'Hassan R.',
    createdAt: now - DAY,
    updatedAt: now - 20 * 3600000,
  },
  {
    id: 'sr-3',
    animal: 'dog',
    conditions: ['Puppy/kitten alone'],
    consciousness: 'alert',
    note: 'Two puppies alone behind bakery.',
    address: 'Zahraa Maadi',
    landmark: 'Bakery corner',
    lat: 29.963,
    lng: 31.278,
    photos: ['/photos/buddy.jpg'],
    status: 'picked_up',
    partnerId: 'sp-nile-intake',
    reporterName: 'Layla M.',
    createdAt: now - 2 * DAY,
    updatedAt: now - DAY,
  },
  {
    id: 'sr-4',
    animal: 'other',
    conditions: ['Trapped'],
    consciousness: 'alert',
    note: 'Bird stuck in netting on balcony.',
    address: 'New Maadi',
    landmark: 'Building 12',
    lat: 29.965,
    lng: 31.275,
    photos: ['/photos/mia.jpg'],
    status: 'closed',
    partnerId: 'sp-heliopolis-safe',
    reporterName: 'Reem H.',
    createdAt: now - 5 * DAY,
    updatedAt: now - 4 * DAY,
  },
]

const seedPartnerMeta = {
  'sp-maadi-rescue': { capacity: 8, openOverride: null },
  'sp-nile-intake': { capacity: 4, openOverride: true },
  'sp-degla-shelter': { capacity: 12, openOverride: null },
  'sp-giza-hope': { capacity: 6, openOverride: false },
  'sp-heliopolis-safe': { capacity: 5, openOverride: null },
}

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminSos, null)
let reports = useLiveBackend()
  ? []
  : Array.isArray(stored?.reports)
    ? stored.reports
    : cloneDemo(seedReports)
let partnerMeta = stored?.partnerMeta
  ? { ...seedPartnerMeta, ...stored.partnerMeta }
  : cloneDemo(seedPartnerMeta)

if (!useLiveBackend()) {
  const have = new Set(reports.map((r) => r.id))
  seedReports.forEach((s) => {
    if (!have.has(s.id)) reports.push(cloneDemo(s))
  })
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminSos, { reports, partnerMeta })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

let livePartners = []

function mapLiveStray(row) {
  return {
    id: row.id,
    animal: row.animal_type || 'other',
    conditions: row.conditions || [],
    consciousness: row.consciousness || '',
    note: row.note || '',
    address: row.address_line || '',
    landmark: row.landmark || '',
    lat: null,
    lng: null,
    photos: row.photo_urls || [],
    status: row.status,
    partnerId: row.partner_id || null,
    reporterName: 'Petze member',
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
    live: true,
  }
}

function mapLivePartner(row) {
  return {
    id: row.id,
    name: row.name_en || row.name_ar || 'Partner',
    photo: row.photo_url || '/photos/clinic1.jpg',
    area: row.area_label || '',
    distanceKm: null,
    openNow: row.open_override ?? true,
    acceptsDogs: row.accepts_dogs !== false,
    acceptsCats: row.accepts_cats !== false,
    freeIntake: row.free_intake !== false,
    phone: row.phone || '',
    enabled: row.is_active !== false,
    capacity: row.capacity ?? 5,
    openOverride: row.open_override ?? null,
    live: true,
  }
}

async function loadLiveSos() {
  const [stray, partners] = await Promise.all([
    AdminService.listStrayReports(),
    AdminService.listSosPartners(),
  ])
  reports = stray.map(mapLiveStray)
  livePartners = partners.map(mapLivePartner)
  bump()
}

export function refreshAdminSos(force = true) {
  return hydrateOnce('sos', loadLiveSos, { force })
}

export function subscribeAdminSos(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminSos(false)
  const u1 = subscribeProviderPanel(() => bump())
  const u2 = subscribeStrayPartners(() => bump())
  return () => {
    listeners.delete(listener)
    u1()
    u2()
  }
}

export function getAdminSosRevision() {
  return revision
}

export function getAdminSosVets() {
  return serviceProviders
    .filter((p) => p.category === 'vets')
    .map((p) => {
      const live = getProvider(p.id) || p
      const hours = getProviderHours(p.id)
      const kpis = getDashboardKpis(p.id, 7)
      const status = getProviderStatus(p.id)
      const emergency = isEmergencyAvailable(p.id)
      const open24 = Boolean(live.open24h || hours.open24h)
      return {
        id: p.id,
        name: live.name || p.name,
        photo: live.photo || p.photo,
        area: live.area || p.area || '',
        phone: live.phone || p.phone || '',
        lat: live.lat || p.lat,
        lng: live.lng || p.lng,
        status,
        emergency,
        open24,
        sosOn: !isVetSosExcluded(p.id),
        lastActive: hours?.updatedAt || kpis?.updatedAt || now - DAY,
        sosViews: kpis?.sosViews || 0,
        km: live.distanceKm ?? p.distanceKm,
      }
    })
}

export function setAdminVetSos(id, on) {
  setVetSosNetwork(id, on)
  bump()
}

export function setAdminVetEmergency(id, on) {
  setEmergencyAvailable(id, on)
  if (on && getProviderStatus(id) === 'closed') setProviderStatus(id, 'emergency')
  logAdminAction({
    admin: adminName(),
    action: on ? 'sos.emergency_on' : 'sos.emergency_off',
    targetType: 'provider',
    targetId: id,
  })
  bump()
}

export function getAdminStrayPartners() {
  if (useLiveBackend()) {
    return livePartners.map((p) => {
      const meta = partnerMeta[p.id] || {}
      const openNow = meta.openOverride != null ? meta.openOverride : p.openNow
      return { ...p, capacity: meta.capacity ?? p.capacity, openNow }
    })
  }
  return strayPartners.map((p) => {
    const meta = partnerMeta[p.id] || { capacity: 5, openOverride: null }
    const enabled = isStrayPartner(p.id)
    const openNow = meta.openOverride != null ? meta.openOverride : p.openNow
    return {
      ...p,
      enabled,
      capacity: meta.capacity,
      openNow,
    }
  })
}

export function setPartnerEnabled(id, on) {
  if (useLiveBackend()) {
    livePartners = livePartners.map((p) => (p.id === id ? { ...p, enabled: Boolean(on) } : p))
    bump()
    return liveResult({ ok: true, id, enabled: Boolean(on) }, () =>
      AdminService.setSosPartnerFlags(id, { isActive: Boolean(on) }),
      { onError: () => refreshAdminSos(true) },
    )
  }
  setStrayPartner(id, on)
  bump()
}

export function setPartnerCapacity(id, capacity) {
  partnerMeta[id] = {
    ...(partnerMeta[id] || {}),
    capacity: Math.max(0, Number(capacity) || 0),
  }
  logAdminAction({
    admin: adminName(),
    action: 'sos.partner_capacity',
    targetType: 'strayPartner',
    targetId: id,
    note: String(capacity),
  })
  bump()
}

export function setPartnerOpenNow(id, open) {
  partnerMeta[id] = { ...(partnerMeta[id] || { capacity: 5 }), openOverride: Boolean(open) }
  setPartnerOpenOverride(id, open)
  logAdminAction({
    admin: adminName(),
    action: open ? 'sos.partner_open' : 'sos.partner_closed',
    targetType: 'strayPartner',
    targetId: id,
  })
  bump()
}

export function getStrayReports({ status = 'all' } = {}) {
  return reports
    .filter((r) => status === 'all' || r.status === status)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function getStrayReport(id) {
  return reports.find((r) => r.id === id) || null
}

/** Called from ReportStray after customer submits. */
export function ingestStrayReport(payload) {
  const row = {
    id: `sr-${Date.now()}`,
    animal: payload.animal || 'other',
    conditions: payload.conditions || [],
    consciousness: payload.consciousness || '',
    note: payload.note || '',
    address: payload.address || '',
    landmark: payload.landmark || '',
    lat: payload.lat,
    lng: payload.lng,
    photos: payload.photos || [],
    status: 'new',
    partnerId: null,
    reporterName: payload.reporterName || 'Petze member',
    createdAt: payload.createdAt || Date.now(),
    updatedAt: Date.now(),
  }
  reports = [row, ...reports]
  bump()
  return row
}

export function assignStrayPartner(reportId, partnerId) {
  const found = reports.find((r) => r.id === reportId)
  if (!found || !partnerId) return null
  if (useLiveBackend()) {
    found.partnerId = partnerId
    found.status = found.status === 'new' ? 'assigned' : found.status
    found.updatedAt = Date.now()
    bump()
    if (!isUuid(reportId) || !isUuid(partnerId)) return { ...found }
    return liveResult({ ...found }, () => AdminService.transitionStrayReport(reportId, 'assigned', partnerId), {
      onError: () => refreshAdminSos(true),
    })
  }
  found.partnerId = partnerId
  found.status = found.status === 'new' ? 'assigned' : found.status
  found.updatedAt = Date.now()
  const partner = strayPartners.find((p) => p.id === partnerId)
  pushProviderNotification({
    id: `n-stray-${reportId}`,
    type: 'sos',
    title: 'New stray assignment',
    body: `${found.animal} · ${found.address}`,
    to: '/provider/adoptions',
    providerId: partnerId,
  })
  logAdminAction({
    admin: adminName(),
    action: 'sos.stray_assign',
    targetType: 'strayReport',
    targetId: reportId,
    note: partner?.name || partnerId,
  })
  bump()
  return { ...found }
}

export function updateStrayReportStatus(reportId, status) {
  const found = reports.find((r) => r.id === reportId)
  if (!found) return null
  if (useLiveBackend()) {
    found.status = status
    found.updatedAt = Date.now()
    bump()
    if (!isUuid(reportId)) return { ...found }
    return liveResult({ ...found }, () => AdminService.transitionStrayReport(reportId, status, found.partnerId || null), {
      onError: () => refreshAdminSos(true),
    })
  }
  found.status = status
  found.updatedAt = Date.now()
  const labels = {
    new: 'Update on your stray report',
    assigned: 'A partner was assigned to your stray report',
    picked_up: 'The animal was picked up',
    closed: 'Your stray report was closed',
  }
  pushCustomerNotification({
    type: 'sos',
    filter: 'sos',
    title: labels[status] || 'Stray report update',
    titleAr: 'تحديث بلاغ حيوان ضال',
    body: `${found.animal} · ${found.address}`,
    bodyAr: `${found.animal} · ${found.address}`,
    to: '/sos',
    urgent: status === 'picked_up',
  })
  logAdminAction({
    admin: adminName(),
    action: 'sos.stray_status',
    targetType: 'strayReport',
    targetId: reportId,
    note: status,
  })
  bump()
  return { ...found }
}

export { getStrayPartnerIds }
