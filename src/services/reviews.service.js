/**
 * Phase 4f — Reviews (live Supabase).
 * create_review RPC only for inserts; reply via UPDATE (target members).
 */
import { getSupabase } from '../lib/supabase.js'
import { isUuid } from './providers.service.js'

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

async function fetchProfilesPublic(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))]
  if (!unique.length) return new Map()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('profiles_public_v')
    .select('id, display_name, first_name, avatar_url, is_verified')
    .in('id', unique)
  if (error) throw new Error(error.message)
  return new Map((data || []).map((row) => [row.id, row]))
}

function uiType(dbType) {
  if (dbType === 'provider') return 'provider'
  if (dbType === 'store') return 'store'
  if (dbType === 'place') return 'place'
  if (dbType === 'kennel') return 'kennel'
  return dbType
}

function dbType(uiType) {
  if (uiType === 'provider' || uiType === 'service' || uiType === 'vet') return 'provider'
  if (uiType === 'store' || uiType === 'kitchen' || uiType === 'pharmacy') return 'store'
  if (uiType === 'place') return 'place'
  if (uiType === 'kennel') return 'kennel'
  return uiType
}

function mapReview(row, author, uid) {
  return {
    id: row.id,
    type: uiType(row.target_type),
    targetId: row.target_id,
    targetType: row.target_type,
    authorId: row.author_id,
    orderId: row.order_id || null,
    name: row.is_anonymous
      ? 'Petze member'
      : author?.display_name || author?.first_name || 'Petze member',
    avatar: row.is_anonymous
      ? '/photos/avatar.jpg'
      : author?.avatar_url || '/photos/avatar.jpg',
    pet: '',
    rating: row.rating,
    date: row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB') : '',
    text: row.body || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    photos: Array.isArray(row.photo_urls) ? row.photo_urls : [],
    anonymous: Boolean(row.is_anonymous),
    reply: row.reply_text || '',
    replyFrom: row.reply_text ? 'Team' : '',
    isOwn: Boolean(uid && row.author_id === uid),
    createdAt: row.created_at,
    live: true,
  }
}

async function resolveTargetId(type, idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const t = dbType(type)
  if (t === 'store') {
    const { data } = await supabase
      .from('stores')
      .select('id')
      .eq('slug', idOrSlug)
      .is('deleted_at', null)
      .maybeSingle()
    return data?.id || null
  }
  if (t === 'provider') {
    const { data } = await supabase
      .from('service_providers')
      .select('id')
      .eq('slug', idOrSlug)
      .is('deleted_at', null)
      .maybeSingle()
    return data?.id || null
  }
  if (t === 'place') {
    const { data } = await supabase
      .from('places')
      .select('id')
      .eq('slug', idOrSlug)
      .is('deleted_at', null)
      .maybeSingle()
    return data?.id || null
  }
  if (t === 'kennel') {
    const { data } = await supabase
      .from('kennels')
      .select('id')
      .eq('slug', idOrSlug)
      .is('deleted_at', null)
      .maybeSingle()
    return data?.id || null
  }
  return null
}

export async function listReviewsFor(type, targetIdOrSlug, { limit = 40 } = {}) {
  const targetId = await resolveTargetId(type, targetIdOrSlug)
  if (!targetId) return []
  let uid = null
  try {
    uid = await requireUserId()
  } catch {
    uid = null
  }
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('reviews')
    .select(
      `
      id, target_type, target_id, author_id, order_id, rating, body, tags, photo_urls,
      is_anonymous, reply_text, reply_by, replied_at, created_at
    `,
    )
    .eq('target_type', dbType(type))
    .eq('target_id', targetId)
    .eq('is_hidden', false)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  const authors = await fetchProfilesPublic((data || []).map((r) => r.author_id))
  return (data || []).map((row) => mapReview(row, authors.get(row.author_id), uid))
}

export async function listMyReviews() {
  const uid = await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('reviews')
    .select(
      `
      id, target_type, target_id, author_id, order_id, rating, body, tags, photo_urls,
      is_anonymous, reply_text, reply_by, replied_at, created_at
    `,
    )
    .eq('author_id', uid)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const authors = await fetchProfilesPublic([uid])
  return (data || []).map((row) => mapReview(row, authors.get(uid), uid))
}

/**
 * create_review RPC. Store reviews require delivered order_id.
 */
export async function createReview({
  type,
  targetId,
  rating,
  body = null,
  tags = [],
  photos = [],
  anonymous = false,
  orderId = null,
} = {}) {
  const supabase = getSupabase()
  await requireUserId()
  const resolved = await resolveTargetId(type, targetId)
  if (!resolved) throw new Error('target_not_found')

  const { data, error } = await supabase.rpc('create_review', {
    p_target_type: dbType(type),
    p_target_id: resolved,
    p_rating: Number(rating),
    p_body: body,
    p_tags: Array.isArray(tags) ? tags : [],
    p_photo_urls: Array.isArray(photos) ? photos.filter(Boolean) : [],
    p_anonymous: Boolean(anonymous),
    p_order_id: orderId && isUuid(orderId) ? orderId : null,
  })
  if (error) throw new Error(error.message)
  const uid = await requireUserId()
  const authors = await fetchProfilesPublic([uid])
  return mapReview(data, authors.get(uid), uid)
}

/** Target members reply. */
export async function replyToReview(reviewId, replyText) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase
    .from('reviews')
    .update({
      reply_text: String(replyText || '').trim() || null,
      reply_by: uid,
      replied_at: new Date().toISOString(),
    })
    .eq('id', reviewId)
    .is('deleted_at', null)
    .select(
      `
      id, target_type, target_id, author_id, order_id, rating, body, tags, photo_urls,
      is_anonymous, reply_text, reply_by, replied_at, created_at
    `,
    )
    .single()
  if (error) throw new Error(error.message)
  const authors = await fetchProfilesPublic([data.author_id])
  return mapReview(data, authors.get(data.author_id), uid)
}

export async function softDeleteReview(reviewId) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { error } = await supabase
    .from('reviews')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', reviewId)
    .eq('author_id', uid)
  if (error) throw new Error(error.message)
  return true
}
