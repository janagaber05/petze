/**
 * Phase 4f — Chat (live Supabase).
 * start_conversation / send_message RPCs only for create/send.
 * Mute/archive/block/read = UPDATE own conversation_participants row.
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

function formatMsgTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatUpdatedAt(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return formatMsgTime(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function mapMessage(row, uid) {
  const from = row.sender_id === uid ? 'me' : 'them'
  const type = row.message_type || 'text'
  const payload = row.payload && typeof row.payload === 'object' ? row.payload : {}
  return {
    id: row.id,
    from,
    type,
    text: row.body || '',
    image: row.photo_url || null,
    amount: payload.amount != null ? String(payload.amount) : undefined,
    offerStatus: payload.offer_status || undefined,
    time: formatMsgTime(row.created_at),
    day: row.created_at ? new Date(row.created_at).toDateString() : '',
    status: from === 'me' ? 'sent' : undefined,
    createdAt: row.created_at,
    live: true,
  }
}

function mapPeer(profile) {
  if (!profile) {
    return {
      id: 'peer',
      name: 'Petze member',
      avatar: '/photos/avatar.jpg',
      verified: false,
      online: false,
      lastSeen: null,
      phone: '',
    }
  }
  return {
    id: profile.id,
    name: profile.display_name || profile.first_name || 'Petze member',
    avatar: profile.avatar_url || '/photos/avatar.jpg',
    verified: Boolean(profile.is_verified),
    online: false,
    lastSeen: null,
    phone: '',
  }
}

async function resolveListingUuid(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data } = await supabase
    .from('listings_public_v')
    .select('id')
    .eq('slug', idOrSlug)
    .maybeSingle()
  return data?.id || null
}

async function resolveStoreUuid(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data } = await supabase
    .from('stores')
    .select('id')
    .eq('slug', idOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  return data?.id || null
}

async function resolveProviderUuid(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data } = await supabase
    .from('service_providers')
    .select('id')
    .eq('slug', idOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  return data?.id || null
}

async function listingThumb(listingId) {
  if (!listingId) return null
  const supabase = getSupabase()
  const { data } = await supabase
    .from('listings_public_v')
    .select('id, slug, title_en, title_ar, listing_type, status, price_amount')
    .eq('id', listingId)
    .maybeSingle()
  if (!data) return null
  const { data: imgs } = await supabase
    .from('listing_images')
    .select('url')
    .eq('listing_id', listingId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .limit(1)
  const price =
    data.price_amount != null
      ? `${Math.round(Number(data.price_amount) / 100).toLocaleString('en-EG')} EGP`
      : ''
  return {
    id: data.slug || data.id,
    uuid: data.id,
    title: data.title_en || data.title_ar || 'Listing',
    price,
    type: data.listing_type === 'adoption' ? 'adopt' : data.listing_type === 'swap' ? 'swap' : 'sale',
    badge:
      data.listing_type === 'adoption'
        ? 'Adoption'
        : data.listing_type === 'swap'
          ? 'Swap'
          : 'For sale',
    tone: data.listing_type === 'adoption' ? 'adopt' : data.listing_type === 'swap' ? 'swap' : 'sale',
    status: data.status || 'available',
    photo: imgs?.[0]?.url || '/photos/buddy.jpg',
  }
}

/**
 * Inbox: my conversations with peer, preview, unread.
 */
export async function listInbox({ filter = 'all', query = '' } = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()

  const { data: parts, error: pe } = await supabase
    .from('conversation_participants')
    .select(
      'conversation_id, is_muted, is_archived, is_blocked, unread_count, last_read_at, deleted_at',
    )
    .eq('profile_id', uid)
    .is('deleted_at', null)
  if (pe) throw new Error(pe.message)

  const mine = (parts || []).filter((p) => !p.is_archived || filter === 'all')
  const convIds = mine.map((p) => p.conversation_id)
  if (!convIds.length) return []

  const { data: convs, error: ce } = await supabase
    .from('conversations')
    .select(
      'id, listing_id, store_id, provider_id, category, last_message_at, last_message_preview, deleted_at',
    )
    .in('id', convIds)
    .is('deleted_at', null)
    .order('last_message_at', { ascending: false, nullsFirst: false })
  if (ce) throw new Error(ce.message)

  const { data: allParts, error: ape } = await supabase
    .from('conversation_participants')
    .select('conversation_id, profile_id, is_blocked')
    .in('conversation_id', convIds)
    .is('deleted_at', null)
  if (ape) throw new Error(ape.message)

  const peerIds = (allParts || [])
    .filter((p) => p.profile_id !== uid)
    .map((p) => p.profile_id)
  const peers = await fetchProfilesPublic(peerIds)
  const myByConv = new Map(mine.map((p) => [p.conversation_id, p]))

  const q = query.trim().toLowerCase()
  const threads = []
  for (const conv of convs || []) {
    const mineRow = myByConv.get(conv.id)
    if (!mineRow) continue
    if (filter === 'unread' && !(mineRow.unread_count > 0)) continue
    if (filter === 'adoption' && conv.category !== 'adoption') continue
    if (filter === 'buying' && conv.category !== 'sale') continue
    if (filter === 'selling' && conv.category !== 'sale') continue

    const peerPart = (allParts || []).find(
      (p) => p.conversation_id === conv.id && p.profile_id !== uid,
    )
    const peer = mapPeer(peers.get(peerPart?.profile_id))
    const listing = await listingThumb(conv.listing_id)
    const role = conv.category === 'adoption' ? 'adoption' : 'buying'
    const preview = conv.last_message_preview || ''
    if (q) {
      const hay = `${peer.name} ${preview} ${listing?.title || ''}`.toLowerCase()
      if (!hay.includes(q)) continue
    }
    threads.push({
      id: conv.id,
      peer,
      listingId: listing?.id || null,
      listing,
      role,
      category: conv.category || 'other',
      unread: mineRow.unread_count || 0,
      muted: Boolean(mineRow.is_muted),
      archived: Boolean(mineRow.is_archived),
      blocked: Boolean(mineRow.is_blocked) || Boolean(peerPart?.is_blocked),
      updatedAt: formatUpdatedAt(conv.last_message_at),
      preview,
      messages: [],
      live: true,
    })
  }
  return threads
}

export async function listMessages(conversationId, { limit = 80, before = null } = {}) {
  const uid = await requireUserId()
  const supabase = getSupabase()
  let query = supabase
    .from('messages')
    .select('id, conversation_id, sender_id, message_type, body, photo_url, payload, created_at')
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (before) query = query.lt('created_at', before)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data || []).reverse().map((row) => mapMessage(row, uid))
}

async function loadConversationById(conversationId) {
  const supabase = getSupabase()
  const uid = await requireUserId()

  const { data: mine, error: me } = await supabase
    .from('conversation_participants')
    .select('conversation_id, is_muted, is_archived, is_blocked, unread_count')
    .eq('conversation_id', conversationId)
    .eq('profile_id', uid)
    .is('deleted_at', null)
    .maybeSingle()
  if (me) throw new Error(me.message)
  if (!mine) throw new Error('not_a_participant')

  const { data: conv, error: ce } = await supabase
    .from('conversations')
    .select(
      'id, listing_id, store_id, provider_id, category, last_message_at, last_message_preview',
    )
    .eq('id', conversationId)
    .is('deleted_at', null)
    .maybeSingle()
  if (ce) throw new Error(ce.message)
  if (!conv) throw new Error('conversation_not_found')

  const { data: parts } = await supabase
    .from('conversation_participants')
    .select('profile_id, is_blocked')
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)

  const peerId = (parts || []).find((p) => p.profile_id !== uid)?.profile_id
  const peerBlocked = (parts || []).some((p) => p.is_blocked)
  const peers = await fetchProfilesPublic([peerId])
  const messages = await listMessages(conversationId)
  const listing = await listingThumb(conv.listing_id)

  return {
    id: conv.id,
    peer: mapPeer(peers.get(peerId)),
    listingId: listing?.id || null,
    listing,
    role: conv.category === 'adoption' ? 'adoption' : 'buying',
    category: conv.category || 'other',
    unread: mine.unread_count || 0,
    muted: Boolean(mine.is_muted),
    archived: Boolean(mine.is_archived),
    blocked: Boolean(mine.is_blocked) || peerBlocked,
    updatedAt: formatUpdatedAt(conv.last_message_at),
    preview: conv.last_message_preview || '',
    messages,
    isNew: messages.length === 0,
    live: true,
  }
}

/**
 * Start or resume a conversation from listing / store / provider / peer profile / lost&found poster.
 */
export async function startConversation({
  listingId = null,
  storeId = null,
  providerId = null,
  profileId = null,
} = {}) {
  const supabase = getSupabase()
  await requireUserId()

  const args = {
    p_listing_id: listingId ? await resolveListingUuid(listingId) : null,
    p_store_id: storeId ? await resolveStoreUuid(storeId) : null,
    p_provider_id: providerId ? await resolveProviderUuid(providerId) : null,
    p_profile_id: profileId && isUuid(profileId) ? profileId : null,
  }

  const set = [args.p_listing_id, args.p_store_id, args.p_provider_id, args.p_profile_id].filter(
    Boolean,
  )
  if (set.length !== 1) throw new Error('start_conversation_needs_one_target')

  const { data, error } = await supabase.rpc('start_conversation', args)
  if (error) throw new Error(error.message)
  const id = data?.id || data
  return loadConversationById(id)
}

/**
 * Resolve route chatId + navigation state into a live conversation.
 */
export async function getOrStartConversation(chatId, state = {}) {
  if (chatId && isUuid(chatId)) {
    // Existing conversation id, or peer/profile id
    try {
      return await loadConversationById(chatId)
    } catch {
      /* fall through — may be a profile uuid */
    }
  }

  if (state.listingId) {
    return startConversation({ listingId: state.listingId })
  }
  if (state.storeId) {
    return startConversation({ storeId: state.storeId })
  }
  if (state.providerId) {
    return startConversation({ providerId: state.providerId })
  }
  if (chatId && isUuid(chatId)) {
    return startConversation({ profileId: chatId })
  }
  throw new Error('conversation_not_found')
}

export async function sendMessage(
  conversationId,
  { type = 'text', body = null, photoUrl = null, payload = {} } = {},
) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation_id: conversationId,
    p_message_type: type,
    p_body: body,
    p_photo_url: photoUrl,
    p_payload: payload || {},
  })
  if (error) throw new Error(error.message)
  return mapMessage(data, uid)
}

async function updateMyParticipant(conversationId, patch) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { error } = await supabase
    .from('conversation_participants')
    .update(patch)
    .eq('conversation_id', conversationId)
    .eq('profile_id', uid)
  if (error) throw new Error(error.message)
  return true
}

export async function markRead(conversationId) {
  return updateMyParticipant(conversationId, {
    last_read_at: new Date().toISOString(),
    unread_count: 0,
  })
}

export async function setMuted(conversationId, muted = true) {
  return updateMyParticipant(conversationId, { is_muted: Boolean(muted) })
}

export async function setArchived(conversationId, archived = true) {
  return updateMyParticipant(conversationId, { is_archived: Boolean(archived) })
}

export async function setBlocked(conversationId, blocked = true) {
  return updateMyParticipant(conversationId, { is_blocked: Boolean(blocked) })
}

export async function marketplaceHasUnread() {
  const threads = await listInbox({ filter: 'unread' })
  return threads.some((t) => t.unread > 0)
}
