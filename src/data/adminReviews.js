/**
 * Admin Part 2 — unified reviews moderation across app + vendor + provider.
 */
import { logAdminAction } from './adminAudit.js'
import { getReports } from './adminReports.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import {
  deleteReview,
  getAllReviews,
  getReview,
  subscribeReviews,
  syncVendorReviewReply,
  updateReview,
} from './reviews.js'
import { deleteProviderReviewReply, getProviderReviews } from './providerPanel.js'
import { ADMIN_PROVIDER_IDS, listAdminVendorStoreIds } from './adminDashboard.js'
import { getVendorStoreReviews } from './vendor.js'
import { isUuid, liveResult, useLiveBackend } from './adminLive.js'
import * as AdminService from '../services/admin.service.js'

const listeners = new Set()
let revision = 0

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminReviews, null)
let hidden = stored?.hidden ? cloneDemo(stored.hidden) : {}
let removedReplies = stored?.removedReplies ? cloneDemo(stored.removedReplies) : {}

// Seed a few reviews into shared store if empty
const seedExtras = [
  {
    id: 'vr-seed-1',
    type: 'store',
    targetId: 'paws-kitchen',
    name: 'Karim S.',
    avatar: '/photos/seller2.jpg',
    pet: 'Buddy',
    rating: 1,
    date: '10 Nov 2026',
    text: 'Terrible service, absolute garbage staff — never again!!!',
    tags: [],
    photos: [],
    anonymous: false,
    createdAt: Date.now() - 6 * 86400000,
    reply: null,
    replyFrom: null,
    reported: true,
  },
  {
    id: 'pr-seed-1',
    type: 'provider',
    targetId: 'vet-paws',
    name: 'Fake Account',
    avatar: '/photos/avatar.jpg',
    pet: '—',
    rating: 5,
    date: '8 Nov 2026',
    text: 'Best vet ever (I never visited).',
    tags: [],
    photos: [],
    anonymous: false,
    createdAt: Date.now() - 8 * 86400000,
    reply: 'Thanks!',
    replyFrom: 'vet-paws',
    reported: true,
  },
  {
    id: 'kr-seed-1',
    type: 'kennel',
    targetId: 'nilegold-kennel',
    name: 'Spam Bot',
    avatar: '/photos/avatar.jpg',
    pet: '—',
    rating: 5,
    date: '9 Nov 2026',
    text: 'Visit cheap-puppies.example for deals!!!',
    tags: [],
    photos: [],
    anonymous: false,
    createdAt: Date.now() - 7 * 86400000,
    reply: null,
    replyFrom: null,
    reported: true,
  },
]

function ensureSeedReviews() {
  if (useLiveBackend()) return
  seedExtras.forEach((r) => {
    if (!getReview(r.id)) {
      syncVendorReviewReply({
        id: r.id,
        type: r.type,
        targetId: r.targetId,
        author: r.name,
        petTag: r.pet,
        rating: r.rating,
        date: r.date,
        text: r.text,
        tags: r.tags,
        photos: r.photos,
        reply: r.reply,
        replyFrom: r.replyFrom,
      })
      if (r.reported) updateReview(r.id, { reported: true })
    }
  })
}
ensureSeedReviews()

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminReviews, { hidden, removedReplies })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

export function subscribeAdminReviews(listener) {
  listeners.add(listener)
  const unsub = subscribeReviews(() => bump())
  return () => {
    listeners.delete(listener)
    unsub()
  }
}

export function getAdminReviewsRevision() {
  return revision
}

export function isReviewHidden(id) {
  return Boolean(hidden[id])
}

function collectReviews() {
  const rows = []
  const seen = new Set()

  getAllReviews().forEach((r) => {
    seen.add(r.id)
    rows.push({
      id: r.id,
      targetType: r.type,
      targetId: r.targetId,
      targetLabel: `${r.type} · ${r.targetId}`,
      author: r.name,
      rating: r.rating,
      text: r.text,
      reply: removedReplies[r.id] ? null : r.reply,
      replyFrom: r.replyFrom,
      reported:
        Boolean(r.reported) ||
        getReports({ targetType: 'review' }).some((x) => x.targetId === r.id),
      date: r.date,
      createdAt: r.createdAt || 0,
      hidden: Boolean(hidden[r.id]),
      photos: r.photos || [],
    })
  })

  listAdminVendorStoreIds().forEach((storeId) => {
    getVendorStoreReviews(storeId).forEach((r) => {
      if (!r?.id || seen.has(r.id)) return
      seen.add(r.id)
      rows.push({
        id: r.id,
        targetType: 'store',
        targetId: storeId,
        targetLabel: `store · ${storeId}`,
        author: r.author || r.name,
        rating: r.rating,
        text: r.text,
        reply: removedReplies[r.id] ? null : r.reply,
        replyFrom: r.replyFrom || storeId,
        reported: Boolean(r.reported),
        date: r.date,
        createdAt: 0,
        hidden: Boolean(hidden[r.id]),
        photos: r.photos || [],
      })
    })
  })

  ADMIN_PROVIDER_IDS.forEach((pid) => {
    getProviderReviews(pid).forEach((r) => {
      if (!r?.id || seen.has(r.id)) return
      seen.add(r.id)
      rows.push({
        id: r.id,
        targetType: 'provider',
        targetId: pid,
        targetLabel: `provider · ${pid}`,
        author: r.author || r.name,
        rating: r.rating,
        text: r.text,
        reply: removedReplies[r.id] ? null : r.reply,
        replyFrom: r.replyFrom || pid,
        reported: Boolean(r.reported),
        date: r.date,
        createdAt: 0,
        hidden: Boolean(hidden[r.id]),
        photos: r.photos || [],
      })
    })
  })

  return rows
}

export function getAdminReviews({
  targetType = 'all',
  reported = 'all',
  hiddenFilter = 'all',
  query = '',
} = {}) {
  const q = query.trim().toLowerCase()
  return collectReviews()
    .filter((r) => {
      if (targetType !== 'all' && r.targetType !== targetType) return false
      if (reported === 'yes' && !r.reported) return false
      if (reported === 'no' && r.reported) return false
      if (hiddenFilter === 'yes' && !r.hidden) return false
      if (hiddenFilter === 'no' && r.hidden) return false
      if (q) {
        const hay = `${r.author} ${r.text} ${r.targetLabel}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
}

export function getAdminReview(id) {
  return collectReviews().find((r) => r.id === id) || null
}

function liveReviewResult(id, hiddenFlag, reason) {
  const row = getAdminReview(id) || { id, hidden: hiddenFlag }
  if (!useLiveBackend() || !isUuid(id)) return row
  return liveResult(row, () => AdminService.setReviewHidden(id, hiddenFlag, reason || null), {
    onError: () => {
      if (hiddenFlag) delete hidden[id]
      else hidden[id] = { at: Date.now(), reason: reason || '' }
      updateReview(id, { hidden: !hiddenFlag })
      bump()
    },
  })
}

export function hideAdminReview(id, reason = '') {
  hidden[id] = { at: Date.now(), reason }
  updateReview(id, { hidden: true })
  logAdminAction({
    action: 'review.hide',
    targetType: 'review',
    targetId: id,
    note: reason,
  })
  bump()
  return liveReviewResult(id, true, reason)
}

export function restoreAdminReview(id) {
  delete hidden[id]
  updateReview(id, { hidden: false })
  logAdminAction({ action: 'review.restore', targetType: 'review', targetId: id })
  bump()
  return liveReviewResult(id, false)
}

export function removeAbusiveReview(id, reason) {
  if (!reason?.trim()) return null
  hidden[id] = { at: Date.now(), reason: reason.trim(), removed: true }
  deleteReview(id)
  logAdminAction({
    action: 'review.remove',
    targetType: 'review',
    targetId: id,
    note: reason.trim(),
  })
  bump()
  if (useLiveBackend() && isUuid(id)) {
    return liveResult({ ok: true }, () => AdminService.setReviewHidden(id, true, reason.trim()))
  }
  return true
}

export function removeReviewReply(id) {
  const row = getAdminReview(id)
  removedReplies[id] = { at: Date.now() }
  updateReview(id, { reply: null, replyFrom: null })
  if (row?.targetType === 'provider') {
    try {
      deleteProviderReviewReply(row.targetId, id)
    } catch {
      /* ignore */
    }
  }
  logAdminAction({ action: 'review.removeReply', targetType: 'review', targetId: id })
  bump()
  return getAdminReview(id)
}

/** Filter helper for app rating averages — exclude hidden. */
export function filterVisibleReviews(list) {
  return (list || []).filter((r) => r && !hidden[r.id] && !r.hidden)
}
