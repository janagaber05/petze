/**
 * Phase 4e — Lost & Found (live Supabase).
 * Browse via lost_found_posts_public_v (public_location only).
 */
import { getSupabase } from '../lib/supabase.js'
import { haversineKm, isUuid, parseLocation, pickLocale } from './providers.service.js'

const PUBLIC_SELECT = `
  id, poster_id, pet_id, mode, status, name, species, breed_id, breed_other,
  color, gender, size_label, age_range, collar, has_microchip, photo_url, photo_urls,
  area_label, description_en, description_ar, reward_amount, currency,
  contact_via_petze, share_count, public_location, reunited_at, created_at, updated_at
`

const SIGHTING_SELECT = `
  id, post_id, area_label, note, photo_url, public_location, seen_at, created_at
`

function toEwkt(lat, lng) {
  return `SRID=4326;POINT(${Number(lng)} ${Number(lat)})`
}

function requireCoords(lat, lng, label = 'location') {
  if (lat == null || lng == null || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) {
    throw new Error(`${label}_required`)
  }
}

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

/** UI plural chips ↔ DB pet_species */
export function uiSpecies(dbSpecies) {
  if (dbSpecies === 'dog') return 'dogs'
  if (dbSpecies === 'cat') return 'cats'
  if (dbSpecies === 'bird') return 'birds'
  return 'other'
}

export function dbSpecies(uiSpecies) {
  const s = String(uiSpecies || '').toLowerCase()
  if (s === 'dogs' || s === 'dog') return 'dog'
  if (s === 'cats' || s === 'cat') return 'cat'
  if (s === 'birds' || s === 'bird') return 'bird'
  return 'other'
}

function uiGender(g) {
  if (!g || g === 'unknown') return 'Unknown'
  return String(g).charAt(0).toUpperCase() + String(g).slice(1)
}

function dbGender(g) {
  const s = String(g || '').toLowerCase()
  if (s === 'male') return 'male'
  if (s === 'female') return 'female'
  return 'unknown'
}

function pinColorForMode(mode) {
  if (mode === 'found') return '#10b981'
  if (mode === 'reunited') return '#0b2545'
  return '#ef4444'
}

function agoHoursFrom(createdAt) {
  if (!createdAt) return 0
  return Math.max(0, Math.round((Date.now() - new Date(createdAt).getTime()) / 3_600_000))
}

function formatAgo(createdAt) {
  const h = agoHoursFrom(createdAt)
  if (h < 1) return 'Just now'
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d === 1 ? '1 day ago' : `${d} days ago`
}

function mapPost(row, { uid = null, origin = null, locale = 'en' } = {}) {
  if (!row) return null
  const loc = parseLocation(row.public_location)
  const mode = row.mode === 'reunited' || row.status === 'reunited' ? 'reunited' : row.mode
  const photos =
    Array.isArray(row.photo_urls) && row.photo_urls.length
      ? row.photo_urls
      : row.photo_url
        ? [row.photo_url]
        : ['/photos/mix.jpg']
  const km =
    origin && loc.lat != null
      ? haversineKm(origin.lat, origin.lng, loc.lat, loc.lng)
      : null
  const reward =
    row.reward_amount != null ? Math.round(Number(row.reward_amount) / 100) : null
  return {
    id: row.id,
    mode,
    status: row.status,
    name: row.name,
    species: uiSpecies(row.species),
    breed: row.breed_other || 'Unknown',
    breedId: row.breed_id || null,
    color: row.color || 'Unknown',
    gender: uiGender(row.gender),
    photo: photos[0],
    photos,
    area: row.area_label || '',
    postedAtMs: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    agoHours: agoHoursFrom(row.created_at),
    ago: formatAgo(row.created_at),
    postedAgo: formatAgo(row.created_at),
    distanceKm: km != null ? km : 0,
    rewardEgp: reward,
    description: pickLocale(row.description_en, row.description_ar, locale),
    descriptionAr: row.description_ar || '',
    shares: row.share_count || 0,
    shareCount: row.share_count || 0,
    sightings: 0,
    lat: loc.lat,
    lng: loc.lng,
    contactViaPetze: row.contact_via_petze !== false,
    size: row.size_label || null,
    ageRange: row.age_range || null,
    collar: row.collar || null,
    microchip: row.has_microchip ? 'Yes' : 'No',
    pinColor: pinColorForMode(mode),
    isOwn: Boolean(uid && row.poster_id === uid),
    posterId: row.poster_id,
    petId: row.pet_id || null,
    reunitedAt: row.reunited_at || null,
    live: true,
  }
}

async function fetchPoster(posterId) {
  if (!posterId) return null
  const supabase = getSupabase()
  // Other users: public card only — never base profiles.
  const { data } = await supabase
    .from('profiles_public_v')
    .select('id, display_name, first_name, avatar_url, is_verified')
    .eq('id', posterId)
    .maybeSingle()
  if (!data) return null
  const name = data.display_name || data.first_name || 'Petze member'
  return {
    id: data.id,
    name,
    avatar: data.avatar_url || '/photos/avatar.jpg',
    verified: Boolean(data.is_verified),
    role: 'Owner',
  }
}

async function countSightings(postIds) {
  if (!postIds?.length) return new Map()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('lost_found_sightings_public_v')
    .select('post_id')
    .in('post_id', postIds)
  if (error) return new Map()
  const map = new Map()
  for (const row of data || []) {
    map.set(row.post_id, (map.get(row.post_id) || 0) + 1)
  }
  return map
}

async function resolveBreedLabel(breedId, breedOther) {
  if (breedOther) return breedOther
  if (!breedId) return 'Unknown'
  const supabase = getSupabase()
  const { data } = await supabase
    .from('breeds')
    .select('name_en, name_ar')
    .eq('id', breedId)
    .maybeSingle()
  return data?.name_en || 'Unknown'
}

/**
 * @param {{ mode?: string, species?: string, area?: string, locale?: string, lat?: number, lng?: number }} opts
 */
export async function listPosts({
  mode = null,
  species = null,
  area = null,
  locale = 'en',
  lat = null,
  lng = null,
} = {}) {
  const supabase = getSupabase()
  let uid = null
  try {
    uid = await requireUserId()
  } catch {
    uid = null
  }

  let query = supabase
    .from('lost_found_posts_public_v')
    .select(PUBLIC_SELECT)
    .order('created_at', { ascending: false })

  if (mode === 'lost' || mode === 'found' || mode === 'reunited') {
    query = query.eq('mode', mode)
  }
  if (species) {
    query = query.eq('species', dbSpecies(species))
  }
  if (area) {
    query = query.ilike('area_label', `%${area}%`)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  const origin = lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null
  const rows = data || []
  const counts = await countSightings(rows.map((r) => r.id))

  const breedIds = [...new Set(rows.map((r) => r.breed_id).filter(Boolean))]
  let breedMap = new Map()
  if (breedIds.length) {
    const { data: breeds } = await supabase
      .from('breeds')
      .select('id, name_en')
      .in('id', breedIds)
    breedMap = new Map((breeds || []).map((b) => [b.id, b.name_en]))
  }

  return rows.map((row) => {
    const post = mapPost(row, { uid, origin, locale })
    post.breed = row.breed_other || breedMap.get(row.breed_id) || post.breed
    post.sightings = counts.get(row.id) || 0
    return post
  })
}

export async function listMyPosts({ locale = 'en' } = {}) {
  const uid = await requireUserId()
  const all = await listPosts({ locale })
  return all.filter((p) => p.posterId === uid || p.isOwn)
}

export async function getPost(id, { locale = 'en', lat = null, lng = null } = {}) {
  if (!id) return null
  const supabase = getSupabase()
  let uid = null
  try {
    uid = await requireUserId()
  } catch {
    uid = null
  }

  const { data, error } = await supabase
    .from('lost_found_posts_public_v')
    .select(PUBLIC_SELECT)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null

  const origin = lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null
  const post = mapPost(data, { uid, origin, locale })
  post.breed = await resolveBreedLabel(data.breed_id, data.breed_other)
  const counts = await countSightings([id])
  post.sightings = counts.get(id) || 0
  return post
}

function mapSighting(row, index = 0) {
  const loc = parseLocation(row.public_location)
  const ms = row.seen_at ? new Date(row.seen_at).getTime() : Date.now()
  const hours = Math.max(0, Math.round((Date.now() - ms) / 3_600_000))
  const time =
    hours < 1 ? 'Just now' : hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`
  return {
    id: row.id,
    time,
    area: row.area_label || '',
    note: row.note || '',
    photo: row.photo_url || null,
    mapThumb: '/photos/clinic1.jpg',
    reporter: { name: 'Petze member', avatar: '/photos/avatar.jpg' },
    lat: loc.lat,
    lng: loc.lng,
    latest: index === 0,
  }
}

export async function listSightings(postId) {
  if (!postId) return []
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('lost_found_sightings_public_v')
    .select(SIGHTING_SELECT)
    .eq('post_id', postId)
    .order('seen_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((row, i) => mapSighting(row, i))
}

export async function getPostDetail(id, { locale = 'en', lat = null, lng = null } = {}) {
  const post = await getPost(id, { locale, lat, lng })
  if (!post) return null

  const [owner, sightings, nearby] = await Promise.all([
    fetchPoster(post.posterId),
    listSightings(id),
    listPosts({ locale, lat, lng }).then((list) =>
      list.filter((p) => p.id !== id && p.mode !== 'reunited').slice(0, 6),
    ),
  ])

  const ownerCard =
    owner ||
    (post.isOwn
      ? {
          id: 'me',
          name: 'You',
          avatar: '/photos/avatar.jpg',
          verified: true,
          role: post.mode === 'found' ? 'Finder' : 'Owner',
        }
      : {
          id: post.posterId,
          name: 'Petze member',
          avatar: '/photos/avatar.jpg',
          verified: false,
          role: post.mode === 'found' ? 'Finder' : 'Owner',
        })
  if (post.mode === 'found') ownerCard.role = 'Finder'

  const h = post.agoHours
  let timeBadge = `Missing for ${h}h`
  if (post.mode === 'reunited') timeBadge = 'Home again'
  else if (post.mode === 'found') timeBadge = `Found ${post.ago}`
  else if (h >= 48) timeBadge = `Missing for ${Math.max(2, Math.round(h / 24))} days`
  else if (h >= 24) timeBadge = 'Missing for 1 day'
  else if (h <= 0) timeBadge = 'Missing just now'

  return {
    ...post,
    owner: ownerCard,
    sightingsList: sightings,
    sightingCount: sightings.length,
    shareCount: post.shares,
    alerted: Math.max(240, (post.shares || 0) * 18),
    timeBadge,
    seenAt: `${post.area} · ${post.ago}`,
    seenDateTime: post.ago,
    marks: post.collar || 'Friendly face, may approach for treats',
    holdingPlace: null,
    storyTitle: post.mode === 'reunited' ? `${post.name} is home!` : null,
    storyCaption: null,
    expired: (post.agoHours || 0) >= 24 * 30,
    nearby,
    mapsUrl:
      post.lat != null
        ? `https://www.google.com/maps/search/?api=1&query=${post.lat},${post.lng}`
        : '',
  }
}

/**
 * Create lost/found post. Location required (GPS or touched pin).
 */
export async function createPost(draft) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const lat = draft.lat
  const lng = draft.lng
  requireCoords(lat, lng, 'lost_found_location')

  const mode = draft.type === 'found' || draft.mode === 'found' ? 'found' : 'lost'
  const species = dbSpecies(
    draft.species ||
      (mode === 'found' ? draft.foundType : null) ||
      'dog',
  )
  const photos = Array.isArray(draft.photos) ? draft.photos.filter(Boolean) : []
  const rewardRaw = draft.rewardEgp ? Number(String(draft.rewardEgp).replace(/,/g, '')) : null
  const reward =
    mode === 'lost' && rewardRaw && !Number.isNaN(rewardRaw)
      ? Math.round(rewardRaw * 100)
      : null

  let petId = null
  if (draft.petId && isUuid(draft.petId)) petId = draft.petId

  const payload = {
    poster_id: uid,
    pet_id: petId,
    mode,
    status: 'active',
    name:
      mode === 'lost'
        ? String(draft.name || '').trim() || 'My pet'
        : String(draft.name || '').trim() || 'Found pet',
    species,
    breed_other: String(draft.breed || '').trim() || null,
    color: draft.color || null,
    gender: dbGender(draft.gender),
    size_label: draft.size || null,
    age_range: draft.ageRange || null,
    collar: draft.collar || null,
    has_microchip: Boolean(
      draft.microchip === 'Yes' || draft.microchip === true || draft.hasMicrochip,
    ),
    photo_url: photos[0] || null,
    photo_urls: photos,
    area_label: String(draft.area || '').trim() || null,
    description_en: String(draft.description || '').trim() || null,
    reward_amount: reward,
    contact_via_petze: draft.contactViaPetze !== false,
    phone: draft.contactViaPetze === false ? draft.phone || null : null,
    location: toEwkt(lat, lng),
  }

  const { data, error } = await supabase
    .from('lost_found_posts')
    .insert(payload)
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return getPostDetail(data.id)
}

export async function addSighting(postId, sighting = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  if (!postId) throw new Error('post_required')
  const lat = sighting.lat
  const lng = sighting.lng
  requireCoords(lat, lng, 'sighting_location')

  const payload = {
    post_id: postId,
    reporter_id: uid,
    area_label: sighting.area || null,
    note: sighting.note || null,
    photo_url: sighting.photo || null,
    location: toEwkt(lat, lng),
    seen_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('lost_found_sightings')
    .insert(payload)
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return getPostDetail(postId)
}

export async function markReunited(postId, { photo, story } = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  if (!postId) throw new Error('post_required')

  const patch = {
    mode: 'reunited',
    status: 'reunited',
    reunited_at: new Date().toISOString(),
  }
  if (story?.trim()) patch.description_en = story.trim()
  if (photo) {
    patch.photo_url = photo
    patch.photo_urls = [photo]
  }

  const { error } = await supabase
    .from('lost_found_posts')
    .update(patch)
    .eq('id', postId)
    .eq('poster_id', uid)
  if (error) throw new Error(error.message)
  return getPostDetail(postId)
}

export async function softDeletePost(postId) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { error } = await supabase
    .from('lost_found_posts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', postId)
    .eq('poster_id', uid)
  if (error) throw new Error(error.message)
  return true
}

export async function incrementShare(postId) {
  if (!postId) return 0
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('increment_lost_found_share', {
    p_post_id: postId,
  })
  if (error) throw new Error(error.message)
  return data
}

/** Phone when contact_via_petze is false (RPC). */
export async function getContactPhone(postId) {
  if (!postId) return null
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('get_lost_found_phone', {
    p_post_id: postId,
  })
  if (error) throw new Error(error.message)
  return data || null
}
