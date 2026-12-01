/**
 * Admin Part 3 — audience broadcasts + history.
 */
import * as AdminService from '../services/admin.service.js'
import { hydrateOnce, liveResult, toMs, useLiveBackend } from './adminLive.js'
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { listAdminVendorStoreIds, ADMIN_PROVIDER_IDS } from './adminDashboard.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import { pushCustomerNotification } from './notifications.js'
import { pushProviderNotification } from './providerPanel.js'
import { pushVendorNotification } from './vendor.js'

const listeners = new Set()
let revision = 0
const now = Date.now()
const DAY = 86400000

const seedHistory = [
  {
    id: 'bc-1',
    titleEn: 'Free delivery weekend',
    titleAr: 'توصيل مجاني نهاية الأسبوع',
    messageEn: 'Use PETZE30 on orders above 150 EGP this weekend.',
    messageAr: 'استخدم PETZE30 على الطلبات فوق ١٥٠ ج.م هذا الأسبوع.',
    audience: 'all_users',
    audienceLabel: 'All users',
    audienceSize: 12840,
    link: '/orders',
    status: 'sent',
    sentAt: now - 3 * DAY,
  },
  {
    id: 'bc-2',
    titleEn: 'Kitchen partners: peak hours',
    titleAr: 'شركاء المطبخ: ساعات الذروة',
    messageEn: 'Expect higher order volume 7–10 PM. Keep prep times updated.',
    messageAr: 'توقّع طلبات أكثر من ٧–١٠ م. حدّث أوقات التحضير.',
    audience: 'vendors_kitchen',
    audienceLabel: 'Kitchen vendors',
    audienceSize: 12,
    link: '/vendor/orders',
    status: 'sent',
    sentAt: now - 6 * DAY,
  },
  {
    id: 'bc-3',
    titleEn: 'Lost pet alert — Maadi',
    titleAr: 'تنبيه مفقود — المعادي',
    messageEn: 'Keep an eye out for Rocky, golden retriever near Degla.',
    messageAr: 'انتبهوا لروكي، جولدن ريتريفر قرب دجلة.',
    audience: 'area_maadi',
    audienceLabel: 'Area · Maadi',
    audienceSize: 2104,
    link: '/lost-found/lost-rocky',
    status: 'sent',
    sentAt: now - DAY,
  },
]

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminBroadcasts, null)
let history = useLiveBackend()
  ? []
  : Array.isArray(stored?.history)
    ? stored.history
    : cloneDemo(seedHistory)
if (!useLiveBackend()) {
  const have = new Set(history.map((h) => h.id))
  seedHistory.forEach((s) => {
    if (!have.has(s.id)) history.push(cloneDemo(s))
  })
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminBroadcasts, { history })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

function mapLiveBroadcast(row) {
  return {
    id: row.id,
    titleEn: row.title_en || '',
    titleAr: row.title_ar || row.title_en || '',
    messageEn: row.message_en || '',
    messageAr: row.message_ar || row.message_en || '',
    audience: row.audience,
    audienceLabel: row.audience_label || row.audience,
    audienceSize: row.audience_size || 0,
    link: row.link_path || '',
    status: row.status,
    sentAt: toMs(row.sent_at || row.scheduled_for || row.created_at),
    live: true,
  }
}

async function loadLiveBroadcasts() {
  const rows = await AdminService.listBroadcasts()
  history = rows.map(mapLiveBroadcast)
  bump()
}

export function refreshAdminBroadcasts(force = true) {
  return hydrateOnce('broadcasts', loadLiveBroadcasts, { force })
}

export function subscribeAdminBroadcasts(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminBroadcasts(false)
  return () => listeners.delete(listener)
}

export function getAdminBroadcastsRevision() {
  return revision
}

export const BROADCAST_AUDIENCES = [
  { id: 'all_users', label: 'All users', kind: 'customer' },
  { id: 'area_maadi', label: 'Area · Maadi', kind: 'customer' },
  { id: 'area_giza', label: 'Area · Giza', kind: 'customer' },
  { id: 'pets_dogs', label: 'Users with dogs', kind: 'customer' },
  { id: 'pets_cats', label: 'Users with cats', kind: 'customer' },
  { id: 'pets_birds', label: 'Users with birds', kind: 'customer' },
  { id: 'ordered_30d', label: 'Ordered in last 30 days', kind: 'customer' },
  { id: 'vendors_all', label: 'All vendors', kind: 'vendor' },
  { id: 'vendors_store', label: 'Store vendors', kind: 'vendor' },
  { id: 'vendors_kitchen', label: 'Kitchen vendors', kind: 'vendor' },
  { id: 'vendors_pharmacy', label: 'Pharmacy vendors', kind: 'vendor' },
  { id: 'vendors_kennel', label: 'Kennel vendors', kind: 'vendor' },
  { id: 'providers_all', label: 'All providers', kind: 'provider' },
  { id: 'providers_vet', label: 'Vets', kind: 'provider' },
  { id: 'providers_groomer', label: 'Groomers', kind: 'provider' },
  { id: 'providers_shelter', label: 'Shelters', kind: 'provider' },
]

function estimateSize(audience) {
  const map = {
    all_users: 12840,
    area_maadi: 2104,
    area_giza: 1680,
    pets_dogs: 7200,
    pets_cats: 5100,
    pets_birds: 980,
    ordered_30d: 3400,
    vendors_all: listAdminVendorStoreIds().length,
    vendors_store: 8,
    vendors_kitchen: 12,
    vendors_pharmacy: 5,
    vendors_kennel: 4,
    providers_all: ADMIN_PROVIDER_IDS.length,
    providers_vet: 2,
    providers_groomer: 1,
    providers_shelter: 2,
  }
  return map[audience] || 100
}

export function previewBroadcastAudience(audience) {
  const meta = BROADCAST_AUDIENCES.find((a) => a.id === audience)
  return {
    audience,
    label: meta?.label || audience,
    kind: meta?.kind || 'customer',
    size: estimateSize(audience),
  }
}

function fanOut(draft, preview) {
  const link = draft.link || '/'
  if (preview.kind === 'customer') {
    pushCustomerNotification({
      type: 'offers',
      filter: 'offers',
      title: draft.titleEn,
      titleAr: draft.titleAr || draft.titleEn,
      body: draft.messageEn,
      bodyAr: draft.messageAr || draft.messageEn,
      to: link,
      urgent: Boolean(draft.urgent),
    })
    return
  }
  if (preview.kind === 'vendor') {
    let ids = listAdminVendorStoreIds()
    if (preview.audience === 'vendors_kitchen') ids = ids.filter((id) => /kitchen/i.test(id))
    if (preview.audience === 'vendors_pharmacy') ids = ids.filter((id) => /pharmacy/i.test(id))
    if (preview.audience === 'vendors_kennel') ids = ids.filter((id) => /kennel/i.test(id))
    if (preview.audience === 'vendors_store') {
      ids = ids.filter((id) => !/kitchen|pharmacy|kennel/i.test(id))
    }
    ids.forEach((storeId) => {
      pushVendorNotification({
        storeId,
        type: 'system',
        title: draft.titleEn,
        titleAr: draft.titleAr || draft.titleEn,
        body: draft.messageEn,
        bodyAr: draft.messageAr || draft.messageEn,
        to: link.startsWith('/vendor') ? link : '/vendor',
      })
    })
    return
  }
  // providers
  pushProviderNotification({
    id: `n-bc-${Date.now()}`,
    type: 'system',
    title: draft.titleEn,
    body: draft.messageEn,
    to: link.startsWith('/provider') ? link : '/provider',
  })
}

export function sendBroadcast(draft) {
  const audience = draft.audience || 'all_users'
  const preview = previewBroadcastAudience(audience)
  if (!draft.titleEn?.trim() || !draft.messageEn?.trim()) return null

  if (useLiveBackend()) {
    const row = {
      id: `bc-${Date.now()}`,
      titleEn: draft.titleEn.trim(),
      titleAr: (draft.titleAr || draft.titleEn).trim(),
      messageEn: draft.messageEn.trim(),
      messageAr: (draft.messageAr || draft.messageEn).trim(),
      audience,
      audienceLabel: preview.label,
      audienceSize: preview.size,
      link: draft.link || '',
      status: 'sent',
      sentAt: Date.now(),
    }
    history = [row, ...history]
    bump()
    const task = async () => {
      const created = await AdminService.upsertBroadcast({
        titleEn: row.titleEn,
        titleAr: row.titleAr,
        messageEn: row.messageEn,
        messageAr: row.messageAr,
        audience,
        audienceLabel: preview.label,
        audienceSize: preview.size,
        link: row.link,
      })
      return AdminService.sendBroadcast(created.id)
    }
    // Returns the row synchronously (screen reads truthiness); thenable for the server result.
    return liveResult(row, task, {
      onDone: () => refreshAdminBroadcasts(true),
      onError: () => refreshAdminBroadcasts(true),
    })
  }

  fanOut(draft, preview)
  const row = {
    id: `bc-${Date.now()}`,
    titleEn: draft.titleEn.trim(),
    titleAr: (draft.titleAr || draft.titleEn).trim(),
    messageEn: draft.messageEn.trim(),
    messageAr: (draft.messageAr || draft.messageEn).trim(),
    audience,
    audienceLabel: preview.label,
    audienceSize: preview.size,
    link: draft.link || '',
    status: 'sent',
    sentAt: Date.now(),
  }
  history = [row, ...history]
  logAdminAction({
    admin: adminName(),
    action: 'broadcast.send',
    targetType: 'broadcast',
    targetId: row.id,
    note: `${audience} · ${preview.size}`,
  })
  bump()
  return row
}

export function getBroadcastHistory() {
  return [...history].sort((a, b) => b.sentAt - a.sentAt)
}

persist()
