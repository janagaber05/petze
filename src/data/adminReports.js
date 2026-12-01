import { logAdminAction } from './adminAudit.js'
import { banAdminUser, suspendAdminUser, warnAdminUser } from './adminUsers.js'
import { getConversation } from './chat.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import { getLostFoundPost } from './lostFound.js'
import { getListing } from './marketplace.js'
import { getMyOrder } from './myOrders.js'
import { pushCustomerNotification } from './notifications.js'
import { fullName, getProfile } from './profile.js'
import { getProvider } from './providerProfiles.js'
import { getReview } from './reviews.js'
import { getStore } from './stores.js'
import { hydrateOnce, isUuid, liveResult, toMs, useLiveBackend } from './adminLive.js'
import * as AdminService from '../services/admin.service.js'

const listeners = new Set()
let revision = 0

const DAY = 86400000
const now = Date.now()

function snap(partial) {
  return {
    title: '',
    photo: '',
    ownerName: '',
    ownerType: '',
    link: '',
    area: '',
    ...partial,
  }
}

/** At least 3 reports of each target type. */
const seedReports = [
  {
    id: 'ar-seed-l1',
    targetType: 'listing',
    targetId: 'scam-persian',
    reason: 'Scam/fake',
    note: 'Asked for WhatsApp deposit before meeting.',
    reporter: 'Nour A.',
    reporterPhone: '+20 100 555 0188',
    target: snap({
      title: 'Rare Persian · “free shipping”',
      photo: '/photos/cat.jpg',
      ownerName: 'Quick Pets EG',
      ownerType: 'Sale',
      link: '/admin/marketplace?id=scam-persian',
      area: 'Downtown',
    }),
    status: 'new',
    createdAt: now - 2 * 3600000,
    updatedAt: now - 2 * 3600000,
  },
  {
    id: 'ar-seed-l2',
    targetType: 'listing',
    targetId: 'golden',
    reason: 'Wrong info',
    note: 'Age looks older than listed.',
    reporter: 'Hassan R.',
    reporterPhone: '+20 100 555 0101',
    target: snap({
      title: 'Golden Retriever',
      photo: '/photos/buddy.jpg',
      ownerName: 'Nour A.',
      ownerType: 'Sale',
      link: '/admin/marketplace?id=golden',
      area: 'Nasr City',
    }),
    status: 'in_review',
    createdAt: now - DAY,
    updatedAt: now - 20 * 3600000,
  },
  {
    id: 'ar-seed-l3',
    targetType: 'listing',
    targetId: 'adopt-golden',
    reason: 'Animal looks sick/mistreated',
    note: 'Photos show discharge in eyes.',
    reporter: 'Reem H.',
    reporterPhone: '+20 100 555 0102',
    target: snap({
      title: 'Golden Retriever',
      photo: '/photos/feature-pup.jpg',
      ownerName: 'Hope Shelter',
      ownerType: 'Adoption',
      link: '/admin/marketplace?id=adopt-golden',
      area: 'Maadi',
    }),
    status: 'new',
    createdAt: now - 5 * 3600000,
    updatedAt: now - 5 * 3600000,
  },
  {
    id: 'ar-seed-lf1',
    targetType: 'lostFound',
    targetId: 'lost-rocky',
    reason: 'Fake post',
    note: 'Same photos used on Facebook marketplace.',
    reporter: 'Omar K.',
    reporterPhone: '+20 100 555 0103',
    target: snap({
      title: 'Rocky',
      photo: '/photos/max.jpg',
      ownerName: 'Nour A.',
      ownerType: 'Lost',
      link: '/admin/lost-found?id=lost-rocky',
      area: 'Degla, Maadi',
    }),
    status: 'new',
    createdAt: now - 8 * 3600000,
    updatedAt: now - 8 * 3600000,
  },
  {
    id: 'ar-seed-lf2',
    targetType: 'lostFound',
    targetId: 'lost-luna',
    reason: 'Wrong info',
    note: 'Area pin is far from description.',
    reporter: 'Layla M.',
    reporterPhone: '+20 100 555 0104',
    target: snap({
      title: 'Luna',
      photo: '/photos/husky1.jpg',
      ownerName: 'Jana Gaber',
      ownerType: 'Lost',
      link: '/admin/lost-found?id=lost-luna',
      area: 'Zahraa Maadi',
    }),
    status: 'in_review',
    createdAt: now - 2 * DAY,
    updatedAt: now - DAY,
  },
  {
    id: 'ar-seed-lf3',
    targetType: 'lostFound',
    targetId: 'found-lab',
    reason: 'Selling the pet',
    note: 'Poster asked for money in chat.',
    reporter: 'Youssef B.',
    reporterPhone: '+20 100 555 0105',
    target: snap({
      title: 'Lab mix',
      photo: '/photos/lab.jpg',
      ownerName: 'Omar K.',
      ownerType: 'Found',
      link: '/admin/lost-found?id=found-lab',
      area: 'Maadi',
    }),
    status: 'new',
    createdAt: now - 12 * 3600000,
    updatedAt: now - 12 * 3600000,
  },
  {
    id: 'ar-seed-rv1',
    targetType: 'review',
    targetId: 'vr-seed-1',
    reason: 'Abusive language',
    note: 'Insults staff in review text.',
    reporter: 'Paws Kitchen',
    reporterPhone: '+20 100 555 0201',
    target: snap({
      title: 'Karim S. · ★',
      photo: '/photos/seller2.jpg',
      ownerName: 'Karim S.',
      ownerType: 'Store review',
      link: '/admin/reviews?id=vr-seed-1',
    }),
    status: 'new',
    createdAt: now - 6 * 3600000,
    updatedAt: now - 6 * 3600000,
  },
  {
    id: 'ar-seed-rv2',
    targetType: 'review',
    targetId: 'pr-seed-1',
    reason: 'Fake review',
    note: 'Reviewer never booked.',
    reporter: 'Vet Paws',
    reporterPhone: '+20 100 555 0202',
    target: snap({
      title: 'Fake Account · ★★★★★',
      photo: '/photos/avatar.jpg',
      ownerName: 'Fake Account',
      ownerType: 'Provider review',
      link: '/admin/reviews?id=pr-seed-1',
    }),
    status: 'in_review',
    createdAt: now - 3 * DAY,
    updatedAt: now - DAY,
  },
  {
    id: 'ar-seed-rv3',
    targetType: 'review',
    targetId: 'kr-seed-1',
    reason: 'Spam',
    note: 'Links to external kennel site.',
    reporter: 'Nile Gold Kennel',
    reporterPhone: '+20 100 555 0203',
    target: snap({
      title: 'Spam Bot · ★★★★★',
      photo: '/photos/avatar.jpg',
      ownerName: 'Spam Bot',
      ownerType: 'Kennel review',
      link: '/admin/reviews?id=kr-seed-1',
    }),
    status: 'new',
    createdAt: now - 15 * 3600000,
    updatedAt: now - 15 * 3600000,
  },
  {
    id: 'ar-seed-c1',
    targetType: 'chat',
    targetId: 'c-nour',
    reason: 'Harassment',
    note: 'Repeated unwanted messages after block request.',
    reporter: 'Jana Gaber',
    reporterPhone: '+20 114 112 0002',
    target: snap({
      title: 'Nour A.',
      photo: '/photos/seller2.jpg',
      ownerName: 'Nour A.',
      ownerType: 'Chat',
      link: '/admin/users?id=nour',
    }),
    status: 'new',
    createdAt: now - 4 * 3600000,
    updatedAt: now - 4 * 3600000,
  },
  {
    id: 'ar-seed-c2',
    targetType: 'chat',
    targetId: 'c-omar',
    reason: 'Scam',
    note: 'Asked to pay outside Petze.',
    reporter: 'Jana Gaber',
    reporterPhone: '+20 114 112 0002',
    target: snap({
      title: 'Omar K.',
      photo: '/photos/seller3.jpg',
      ownerName: 'Omar K.',
      ownerType: 'Chat',
      link: '/admin/users?id=omar',
    }),
    status: 'in_review',
    createdAt: now - DAY,
    updatedAt: now - 10 * 3600000,
  },
  {
    id: 'ar-seed-c3',
    targetType: 'chat',
    targetId: 'c-reem',
    reason: 'Spam',
    note: 'Mass-pasted ads in conversation.',
    reporter: 'Support queue',
    reporterPhone: '',
    target: snap({
      title: 'Reem H.',
      photo: '/photos/seller1.jpg',
      ownerName: 'Reem H.',
      ownerType: 'Chat',
      link: '/admin/users?id=reem',
    }),
    status: 'new',
    createdAt: now - 20 * 3600000,
    updatedAt: now - 20 * 3600000,
  },
  {
    id: 'ar-seed-p1',
    targetType: 'provider',
    targetId: 'vet-paws',
    reason: 'Wrong info',
    note: 'Hours on profile don’t match visit.',
    reporter: 'Karim S.',
    reporterPhone: '+20 100 555 0106',
    target: snap({
      title: 'Vet Paws',
      photo: '/photos/clinic1.jpg',
      ownerName: 'Vet Paws',
      ownerType: 'Vet',
      link: '/admin/providers?id=vet-paws',
      area: 'Maadi',
    }),
    status: 'new',
    createdAt: now - 9 * 3600000,
    updatedAt: now - 9 * 3600000,
  },
  {
    id: 'ar-seed-p2',
    targetType: 'provider',
    targetId: 'groom-fluff',
    reason: 'Poor care',
    note: 'Pet returned stressed.',
    reporter: 'Mona A.',
    reporterPhone: '+20 100 555 0107',
    target: snap({
      title: 'Fluff & Comb',
      photo: '/photos/clinic2.jpg',
      ownerName: 'Fluff & Comb',
      ownerType: 'Groomer',
      link: '/admin/providers?id=groom-fluff',
      area: 'Zamalek',
    }),
    status: 'actioned',
    createdAt: now - 5 * DAY,
    updatedAt: now - 4 * DAY,
  },
  {
    id: 'ar-seed-p3',
    targetType: 'provider',
    targetId: 'shelter-hope',
    reason: 'Unsafe place',
    note: 'Cage looked overcrowded.',
    reporter: 'Dina F.',
    reporterPhone: '+20 100 555 0108',
    target: snap({
      title: 'Hope Shelter',
      photo: '/photos/feature-pup.jpg',
      ownerName: 'Hope Shelter',
      ownerType: 'Shelter',
      link: '/admin/providers?id=shelter-hope',
      area: 'Maadi',
    }),
    status: 'new',
    createdAt: now - 7 * 3600000,
    updatedAt: now - 7 * 3600000,
  },
  {
    id: 'ar-seed-s1',
    targetType: 'store',
    targetId: 'paws-kitchen',
    reason: 'Bad quality',
    note: 'Food arrived spoiled.',
    reporter: 'Nour A.',
    reporterPhone: '+20 100 555 0188',
    target: snap({
      title: 'Paws Kitchen',
      photo: '/photos/seller1.jpg',
      ownerName: 'Paws Kitchen',
      ownerType: 'Kitchen',
      link: '/admin/vendors?id=paws-kitchen',
      area: 'Maadi',
    }),
    status: 'new',
    createdAt: now - 3 * 3600000,
    updatedAt: now - 3 * 3600000,
  },
  {
    id: 'ar-seed-s2',
    targetType: 'store',
    targetId: 'pet-mart',
    reason: 'Wrong pricing',
    note: 'Charged more than listed.',
    reporter: 'Hassan R.',
    reporterPhone: '+20 100 555 0101',
    target: snap({
      title: 'Pet Mart Maadi',
      photo: '/photos/seller2.jpg',
      ownerName: 'Pet Mart Maadi',
      ownerType: 'Store',
      link: '/admin/vendors?id=pet-mart',
      area: 'Maadi',
    }),
    status: 'dismissed',
    createdAt: now - 6 * DAY,
    updatedAt: now - 5 * DAY,
  },
  {
    id: 'ar-seed-s3',
    targetType: 'store',
    targetId: 'nilegold-kennel',
    reason: 'Fake products',
    note: 'Pedigree papers looked edited.',
    reporter: 'Layla M.',
    reporterPhone: '+20 100 555 0104',
    target: snap({
      title: 'Nile Gold Kennel',
      photo: '/photos/buddy.jpg',
      ownerName: 'Nile Gold Kennel',
      ownerType: 'Kennel',
      link: '/admin/vendors?id=nilegold-kennel',
      area: 'Maadi',
    }),
    status: 'in_review',
    createdAt: now - 2 * DAY,
    updatedAt: now - DAY,
  },
]

function listingTypeLabel(type) {
  if (type === 'adopt' || type === 'adoption') return 'Adoption'
  if (type === 'swap') return 'Swap'
  return 'Sale'
}

/** Build { title, photo, ownerName, ownerType, link, area? } for a report target. */
export function resolveTargetSnapshot(targetType, targetId, override = null) {
  if (override?.title) {
    return snap({
      title: String(override.title || ''),
      photo: String(override.photo || ''),
      ownerName: String(override.ownerName || ''),
      ownerType: String(override.ownerType || ''),
      link: String(override.link || ''),
      area: String(override.area || ''),
    })
  }
  const id = String(targetId || '')
  try {
    if (targetType === 'listing') {
      const l = getListing(id)
      if (!l) return snap({ title: id, link: `/admin/marketplace?id=${id}` })
      return snap({
        title: l.title,
        photo: l.photos?.[0] || '',
        ownerName: l.seller?.name || '',
        ownerType: listingTypeLabel(l.type),
        link: `/admin/marketplace?id=${id}`,
        area: l.place || '',
      })
    }
    if (targetType === 'lostFound') {
      const p = getLostFoundPost(id)
      if (!p) return snap({ title: id, link: `/admin/lost-found?id=${id}` })
      const mode =
        p.mode === 'found' ? 'Found' : p.mode === 'reunited' ? 'Reunited' : 'Lost'
      return snap({
        title: p.name,
        photo: p.photo || '',
        ownerName: p.owner?.name || (p.isOwn ? fullName(getProfile()) : ''),
        ownerType: mode,
        link: `/admin/lost-found?id=${id}`,
        area: p.area || '',
      })
    }
    if (targetType === 'review') {
      const r = getReview(id)
      if (!r) return snap({ title: id, link: `/admin/reviews?id=${id}`, ownerType: 'Review' })
      return snap({
        title: `${r.name} · ${'★'.repeat(r.rating || 0)}`,
        photo: r.avatar || '',
        ownerName: r.name || '',
        ownerType: `${r.type || 'Review'} review`,
        link: `/admin/reviews?id=${id}`,
      })
    }
    if (targetType === 'chat' || targetType === 'user') {
      const c = getConversation(id)
      const peer = c?.peer
      return snap({
        title: peer?.name || id,
        photo: peer?.avatar || '',
        ownerName: peer?.name || '',
        ownerType: 'Chat',
        link: peer?.id ? `/admin/users?id=${peer.id}` : `/chat/${id}`,
      })
    }
    if (targetType === 'store') {
      const s = getStore(id)
      if (!s) return snap({ title: id, link: `/admin/vendors?id=${id}` })
      return snap({
        title: s.name,
        photo: s.logo || '',
        ownerName: s.name,
        ownerType: s.category || s.kind || 'Store',
        link: `/admin/vendors?id=${id}`,
        area: s.area || '',
      })
    }
    if (targetType === 'provider') {
      const p = getProvider(id)
      if (!p) return snap({ title: id, link: `/admin/providers?id=${id}` })
      return snap({
        title: p.name,
        photo: p.photo || p.logo || '',
        ownerName: p.name,
        ownerType: p.typeLabel || p.type || 'Provider',
        link: `/admin/providers?id=${id}`,
        area: p.area || '',
      })
    }
    if (targetType === 'order') {
      const o = getMyOrder(id)
      return snap({
        title: o?.number || id,
        photo: o?.storeLogo || o?.items?.[0]?.image || '',
        ownerName: o?.storeName || '',
        ownerType: 'Order',
        link: `/admin/orders?id=${id}`,
        area: o?.address?.line || '',
      })
    }
  } catch {
    /* ignore resolve errors */
  }
  return snap({ title: id })
}

export function formatReportTargetLabel(report) {
  const t = report?.target
  if (!t?.title) return report?.targetId || '—'
  return [t.title, t.ownerType, t.area].filter(Boolean).join(' · ')
}

const PLACEHOLDER_REPORTERS = new Set(['', 'you', 'petze member', 'anonymous'])

function resolveReporter(reporter, reporterPhone) {
  const profile = getProfile()
  const profileName = fullName(profile) || profile?.name || 'Petze member'
  const raw = String(reporter || '').trim()
  const useProfile = !raw || PLACEHOLDER_REPORTERS.has(raw.toLowerCase())
  return {
    reporter: useProfile ? profileName : raw,
    reporterPhone: String(
      reporterPhone != null && String(reporterPhone).trim()
        ? reporterPhone
        : useProfile
          ? profile?.phone || ''
          : '',
    ),
  }
}

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminReports, null)
let reports = Array.isArray(stored?.reports) ? stored.reports : []
if (useLiveBackend()) {
  reports = []
} else if (!reports.length) {
  reports = cloneDemo(seedReports)
} else {
  const have = new Set(reports.map((r) => r.id))
  seedReports.forEach((s) => {
    if (!have.has(s.id)) reports.push(cloneDemo(s))
  })
}

// Backfill snapshots / phones for older persisted rows
reports = reports.map((r) => {
  const seed = seedReports.find((s) => s.id === r.id)
  const target =
    r.target?.title
      ? snap(r.target)
      : seed?.target
        ? cloneDemo(seed.target)
        : resolveTargetSnapshot(r.targetType, r.targetId)
  return {
    ...r,
    target,
    reporterPhone: r.reporterPhone ?? seed?.reporterPhone ?? '',
  }
})

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminReports, { reports })
}

function notify() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

const UI_TARGET = { lost_found: 'lostFound' }
const DB_TARGET = { lostFound: 'lost_found' }
const UI_STATUS = { resolved: 'actioned' }
const DB_STATUS = { actioned: 'resolved' }

function mapLiveReport(row) {
  const targetType = UI_TARGET[row.target_type] || row.target_type
  const snapshot = row.snapshot || {}
  return {
    id: row.id,
    targetType,
    targetId: String(row.target_id || ''),
    reason: row.reason || 'Other',
    note: row.note || row.resolution_note || '',
    reporter: snapshot.reporter || snapshot.reporterName || 'Petze member',
    reporterPhone: snapshot.reporterPhone || '',
    target: snap({
      title: snapshot.title || String(row.target_id || ''),
      photo: snapshot.photo || '',
      ownerName: snapshot.ownerName || '',
      ownerType: snapshot.ownerType || '',
      link: snapshot.link || '',
      area: snapshot.area || '',
    }),
    status: UI_STATUS[row.status] || row.status,
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
    live: true,
  }
}

async function loadLiveReports() {
  const rows = await AdminService.listReports({ limit: 300 })
  reports = rows.map(mapLiveReport)
  notify()
}

export function refreshAdminReports(force = true) {
  return hydrateOnce('reports', loadLiveReports, { force })
}

/** Optimistic local status + resolve_report; returns thenable report. */
function resolveLive(id, status, action, note) {
  const row = updateReportStatus(id, status, note)
  if (!row) return null
  if (!isUuid(id)) return row
  return liveResult(row, () => AdminService.resolveReport(id, DB_STATUS[status] || status, action, note || null), {
    onError: () => refreshAdminReports(true),
  })
}

export function subscribeAdminReports(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminReports(false)
  return () => listeners.delete(listener)
}

export function getAdminReportsRevision() {
  return revision
}

export function getReports({ targetType, status, reason } = {}) {
  return reports.filter((r) => {
    if (targetType && r.targetType !== targetType) return false
    if (status && r.status !== status) return false
    if (reason && r.reason !== reason) return false
    return true
  })
}

export function getReport(id) {
  return reports.find((r) => r.id === id) || null
}

export function getNewReportsCount() {
  return getReports({ status: 'new' }).length
}

/**
 * @param {{
 *   targetType: string,
 *   targetId: string,
 *   reason: string,
 *   note?: string,
 *   reporter?: string,
 *   reporterPhone?: string,
 *   target?: { title?: string, photo?: string, ownerName?: string, ownerType?: string, link?: string, area?: string }
 * }} payload
 */
export function submitReport({
  targetType,
  targetId,
  reason,
  note = '',
  reporter,
  reporterPhone,
  target,
}) {
  const who = resolveReporter(reporter, reporterPhone)
  const snapshot = resolveTargetSnapshot(targetType, targetId, target || null)
  const report = {
    id: `ar-${Date.now()}`,
    targetType,
    targetId: String(targetId || ''),
    reason: String(reason || 'Other'),
    note: String(note || ''),
    reporter: who.reporter,
    reporterPhone: who.reporterPhone,
    target: snapshot,
    status: 'new',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  reports = [report, ...reports]
  notify()
  if (useLiveBackend() && isUuid(targetId)) {
    AdminService.createReport({
      targetType: DB_TARGET[targetType] || targetType,
      targetId,
      reason: report.reason,
      note: report.note,
      snapshot: { ...snapshot, reporter: who.reporter, reporterPhone: who.reporterPhone },
    }).catch((err) => console.warn('[petze admin] createReport:', err?.message || err))
  }
  return report
}

export function updateReportStatus(id, status, note) {
  reports = reports.map((r) =>
    r.id === id
      ? {
          ...r,
          status,
          note: note != null ? note : r.note,
          updatedAt: Date.now(),
        }
      : r,
  )
  notify()
  return getReport(id)
}

function notifyReporter(report, message) {
  pushCustomerNotification({
    type: 'account',
    title: 'We reviewed your report',
    titleAr: 'راجعنا بلاغك',
    body: message || `Report on ${report.targetType} · ${report.reason}`,
    bodyAr: message || `بلاغ بخصوص ${report.targetType} · ${report.reason}`,
    to: '/profile',
  })
}

export function dismissReport(id) {
  if (useLiveBackend()) return resolveLive(id, 'dismissed', 'dismiss')
  const report = updateReportStatus(id, 'dismissed')
  if (!report) return null
  notifyReporter(report, 'No action needed — thanks for helping keep Petze safe.')
  logAdminAction({ action: 'report.dismiss', targetType: 'report', targetId: id })
  return report
}

export async function removeReportedContent(id) {
  const report = getReport(id)
  if (!report) return null
  const { targetType, targetId } = report
  if (targetType === 'listing') {
    const { removeAdminListing } = await import('./adminContent.js')
    removeAdminListing(targetId, report.reason || 'Removed after report')
  } else if (targetType === 'lostFound') {
    const { removeLostFoundPost } = await import('./adminContent.js')
    removeLostFoundPost(targetId, report.reason || 'Removed after report')
  } else if (targetType === 'review') {
    const { hideAdminReview } = await import('./adminReviews.js')
    hideAdminReview(targetId, report.reason || 'Hidden after report')
  }
  if (useLiveBackend()) {
    const res = resolveLive(id, 'actioned', 'remove_content', `${targetType}:${targetId}`)
    return res && typeof res.then === 'function' ? res : getReport(id)
  }
  updateReportStatus(id, 'actioned')
  notifyReporter(report, 'We removed the reported content.')
  logAdminAction({
    action: 'report.removeContent',
    targetType: 'report',
    targetId: id,
    note: `${targetType}:${targetId}`,
  })
  return getReport(id)
}

export function warnReportedUser(id, message) {
  const report = getReport(id)
  if (!report) return null
  const userId = inferUserId(report)
  if (userId) warnAdminUser(userId, message || report.reason)
  if (useLiveBackend()) return resolveLive(id, 'actioned', 'warn_user', userId || message || null)
  updateReportStatus(id, 'actioned')
  notifyReporter(report, 'We warned the user involved.')
  logAdminAction({
    action: 'report.warnUser',
    targetType: 'report',
    targetId: id,
    note: userId,
  })
  return getReport(id)
}

export function suspendReportedUser(id, { days = 7, reason } = {}) {
  const report = getReport(id)
  if (!report) return null
  const userId = inferUserId(report)
  if (userId) suspendAdminUser(userId, { days, reason: reason || report.reason })
  if (useLiveBackend()) return resolveLive(id, 'actioned', 'suspend_user', userId || reason || null)
  updateReportStatus(id, 'actioned')
  notifyReporter(report, 'We suspended the user involved.')
  logAdminAction({
    action: 'report.suspendUser',
    targetType: 'report',
    targetId: id,
    note: userId,
  })
  return getReport(id)
}

export function banReportedUser(id, reason) {
  const report = getReport(id)
  if (!report) return null
  const userId = inferUserId(report)
  if (userId) banAdminUser(userId, reason || report.reason)
  if (useLiveBackend()) return resolveLive(id, 'actioned', 'ban_user', userId || reason || null)
  updateReportStatus(id, 'actioned')
  notifyReporter(report, 'We banned the user involved.')
  logAdminAction({
    action: 'report.banUser',
    targetType: 'report',
    targetId: id,
    note: userId,
  })
  return getReport(id)
}

function inferUserId(report) {
  if (report.live) return report.targetType === 'user' && isUuid(report.targetId) ? report.targetId : null
  if (report.targetType === 'chat') return 'nour'
  if (report.targetType === 'listing' && report.targetId === 'scam-persian') return 'scam-seller'
  if (report.targetType === 'listing') return 'nour'
  return null
}

// Persist seeds immediately for fresh installs
persist()
