import { canCustomerPost } from './adminUsers.js'
import { DEMO_STORAGE_KEYS, ensureDemoVersion } from './demoPersist.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as ReviewsService from '../services/reviews.service.js'

const STORAGE_KEY = DEMO_STORAGE_KEYS.reviews
const listeners = new Set()

export const reviewsForQueryKey = (type, id) => ['reviews-for', type, id]
export const myReviewsQueryKey = ['my-reviews']

export async function fetchReviewsFor(type, targetId) {
  if (!useLiveBackend()) return getReviewsForMock(type, targetId)
  return ReviewsService.listReviewsFor(type, targetId)
}

export async function fetchMyReviewsLive() {
  if (!useLiveBackend()) return []
  return ReviewsService.listMyReviews()
}

export async function createReviewLive(payload) {
  if (!useLiveBackend()) return addReviewMock(payload)
  return ReviewsService.createReview({
    type: payload.type,
    targetId: payload.targetId,
    rating: payload.rating,
    body: payload.text,
    tags: payload.tags,
    photos: payload.photos,
    anonymous: payload.anonymous,
    orderId: payload.orderId,
  })
}

export async function replyToReviewLive(reviewId, replyText) {
  if (!useLiveBackend()) {
    return updateReview(reviewId, { reply: replyText, replyFrom: 'Team' })
  }
  return ReviewsService.replyToReview(reviewId, replyText)
}

export const starLabels = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent']

export const reviewTagsByType = {
  provider: [
    'Gentle with pets',
    'Clear pricing',
    'On time',
    'Clean place',
    'Good advice',
  ],
  store: [
    'Fresh products',
    'Fast delivery',
    'Good packaging',
    'Accurate order',
    'Fair prices',
  ],
  place: [
    'Pet-friendly staff',
    'Clean space',
    'Water available',
    'Good for large dogs',
    'Quiet enough',
  ],
  kennel: [
    'Healthy puppies',
    'Clear paperwork',
    'Clean kennel',
    'Honest about parents',
    'Good visit experience',
  ],
}

export const reviewPhotoPool = [
  '/photos/clinic1.jpg',
  '/photos/clinic2.jpg',
  '/photos/food.jpg',
  '/photos/food-b.jpg',
  '/photos/buddy.jpg',
  '/photos/lab.jpg',
  '/photos/max.jpg',
]

function readExtras() {
  ensureDemoVersion()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeExtras(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
}

let extras = readExtras()

function notify() {
  listeners.forEach((listener) => listener())
}

export function subscribeReviews(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getReviewsForMock(type, targetId) {
  return extras.filter(
    (item) => item.type === type && item.targetId === targetId && !item.hidden,
  )
}

export function getReviewsFor(type, targetId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(reviewsForQueryKey(type, targetId)) || []
  }
  return getReviewsForMock(type, targetId)
}

export function getAllReviews() {
  return extras
}

export function getReview(id) {
  return extras.find((item) => item.id === id) || null
}

export function updateReview(id, patch) {
  const current = getReview(id)
  if (!current) return null
  extras = extras.map((item) =>
    item.id === id
      ? {
          ...item,
          ...patch,
          id,
          rating: patch.rating != null ? Math.min(5, Math.max(1, Number(patch.rating) || 1)) : item.rating,
          text: patch.text != null ? String(patch.text).trim() : item.text,
          tags: patch.tags ? [...patch.tags] : item.tags,
          photos: patch.photos ? [...patch.photos] : item.photos,
          reply: patch.reply !== undefined ? patch.reply : item.reply,
          replyFrom: patch.replyFrom !== undefined ? patch.replyFrom : item.replyFrom,
        }
      : item,
  )
  writeExtras(extras)
  notify()
  return getReview(id)
}

export function deleteReview(id) {
  extras = extras.filter((item) => item.id !== id)
  writeExtras(extras)
  notify()
  return extras
}

function formatReviewDate(date = new Date()) {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function addReviewMock({
  type,
  targetId,
  rating,
  tags = [],
  text = '',
  photos = [],
  anonymous = false,
  authorName = 'You',
  authorAvatar = '/photos/avatar.jpg',
}) {
  if (!canCustomerPost()) return { ok: false, error: 'restricted' }
  const review = {
    id: `user-${type}-${targetId}-${Date.now().toString(36)}`,
    type,
    targetId,
    name: anonymous ? 'Anonymous' : authorName,
    avatar: anonymous ? '/photos/avatar.jpg' : authorAvatar,
    pet: anonymous ? 'Petze member' : 'Your pet',
    rating: Math.min(5, Math.max(1, Number(rating) || 1)),
    date: formatReviewDate(),
    text: String(text || '').trim(),
    tags: [...tags],
    photos: [...photos],
    anonymous: Boolean(anonymous),
    createdAt: Date.now(),
    reply: null,
    replyFrom: null,
  }

  extras = [review, ...extras]
  writeExtras(extras)
  notify()
  if (type === 'provider' && targetId) {
    import('./providerPanel.js')
      .then(({ ingestAppProviderReview }) => ingestAppProviderReview(targetId, review))
      .catch(() => {})
  }
  return review
}

export function addReview(payload) {
  if (useLiveBackend()) return createReviewLive(payload)
  return addReviewMock(payload)
}

/** Upsert a vendor-panel review (with optional reply) into the shared reviews store */
export function syncVendorReviewReply(payload) {
  if (!payload?.id) return null
  const existing = getReview(payload.id)
  if (existing) {
    return updateReview(payload.id, {
      reply: payload.reply || null,
      replyFrom: payload.replyFrom || payload.targetId || null,
      text: payload.text != null ? payload.text : existing.text,
      tags: payload.tags || existing.tags,
      photos: payload.photos || existing.photos,
      rating: payload.rating != null ? payload.rating : existing.rating,
    })
  }
  const review = {
    id: payload.id,
    type: payload.type || 'store',
    targetId: payload.targetId,
    name: payload.author || 'Customer',
    avatar: '/photos/avatar.jpg',
    pet: payload.petTag || 'Petze member',
    rating: Math.min(5, Math.max(1, Number(payload.rating) || 5)),
    date: payload.date || formatReviewDate(),
    text: String(payload.text || '').trim(),
    tags: [...(payload.tags || [])],
    photos: [...(payload.photos || [])],
    anonymous: false,
    createdAt: Date.now(),
    reply: payload.reply || null,
    replyFrom: payload.replyFrom || payload.targetId || null,
  }
  extras = [review, ...extras]
  writeExtras(extras)
  notify()
  return review
}

/** Seed store reviews from vendor panel so app lists show replies */
export function seedVendorStoreReviews(list) {
  if (!Array.isArray(list)) return
  list.forEach((item) => {
    if (!item?.id || getReview(item.id)) {
      if (item?.id && item.reply && getReview(item.id)) {
        updateReview(item.id, { reply: item.reply, replyFrom: item.storeId })
      }
      return
    }
    syncVendorReviewReply({
      id: item.id,
      type: 'store',
      targetId: item.storeId,
      author: item.author,
      petTag: item.petTag,
      rating: item.rating,
      date: item.date,
      text: item.text,
      tags: item.tags,
      photos: item.photos,
      reply: item.reply,
      replyFrom: item.storeId,
    })
  })
}
