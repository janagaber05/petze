/**
 * Phase 4e — Pet-friendly places (live Supabase).
 */
import { getSupabase } from '../lib/supabase.js'
import { haversineKm, isUuid, parseLocation, pickLocale } from './providers.service.js'

const PLACE_SELECT = `
  id, slug, category, name_en, name_ar, category_label_en, category_label_ar,
  area_label, city_id, address_line, phone, cover_url, photo_urls,
  about_en, about_ar, setting, dog_sizes, cats_allowed, water_bowls, pet_menu,
  off_leash, tags, amenities, policy, hours, location,
  is_verified, rating_avg, rating_count, is_active
`

const PIN_BY_CATEGORY = {
  cafes: '#0b2545',
  restaurants: '#0b2545',
  parks: '#10b981',
  malls: '#f59e0b',
  hotels: '#0b2545',
  day_trips: '#6366f1',
}

const WEEK_UI = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_DB = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

function requireUserId() {
  return getSupabase()
    .auth.getSession()
    .then(({ data, error }) => {
      if (error) throw new Error(error.message)
      const uid = data?.session?.user?.id
      if (!uid) throw new Error('not_authenticated')
      return uid
    })
}

/** UI category id ↔ DB enum */
export function uiCategoryFromDb(category) {
  if (category === 'day_trips') return 'day-trips'
  return category || 'cafes'
}

export function dbCategoryFromUi(category) {
  if (!category || category === 'all') return null
  if (category === 'day-trips') return 'day_trips'
  return category
}

function formatTimeLabel(t) {
  if (!t) return ''
  const [hStr, mStr] = String(t).split(':')
  let h = Number(hStr)
  const m = Number(mStr) || 0
  if (!Number.isFinite(h)) return t
  const am = h < 12
  const h12 = h % 12 || 12
  const suffix = am ? 'AM' : 'PM'
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`
}

function mapHours(hoursJson) {
  if (!Array.isArray(hoursJson) || !hoursJson.length) {
    return WEEK_UI.map((day, i) => ({
      day,
      hours: 'Hours vary',
      isToday: i === new Date().getDay(),
    }))
  }
  const byDay = new Map(
    hoursJson.map((h) => [String(h.day || '').toLowerCase(), h]),
  )
  return WEEK_UI.map((day, i) => {
    const row = byDay.get(WEEKDAY_DB[i])
    if (!row || row.closed) {
      return { day, hours: 'Closed', isToday: i === new Date().getDay() }
    }
    return {
      day,
      hours: `${formatTimeLabel(row.open)} – ${formatTimeLabel(row.close)}`,
      isToday: i === new Date().getDay(),
    }
  })
}

function mapPolicy(policy, row) {
  const p = policy && typeof policy === 'object' ? policy : {}
  const sizes = Array.isArray(p.sizes)
    ? p.sizes.map((s) => String(s).replace(/^\w/, (c) => c.toUpperCase()))
    : (row.dog_sizes || []).map((s) => s.charAt(0).toUpperCase() + s.slice(1))
  return {
    indoor: p.indoor ?? row.setting !== 'outdoor',
    outdoor: p.outdoor ?? row.setting !== 'indoor',
    leashRequired: p.leash_required ?? !row.off_leash,
    cats: p.cats ?? Boolean(row.cats_allowed),
    sizes,
    notes: p.notes_en || p.notes || row.about_en || '',
  }
}

function mapPlace(row, { locale = 'en', origin = null } = {}) {
  if (!row) return null
  const loc = parseLocation(row.location)
  const category = uiCategoryFromDb(row.category)
  const photos = Array.isArray(row.photo_urls) && row.photo_urls.length
    ? row.photo_urls
    : row.cover_url
      ? [row.cover_url]
      : ['/photos/food.jpg']
  const km =
    origin && loc.lat != null
      ? haversineKm(origin.lat, origin.lng, loc.lat, loc.lng)
      : null
  return {
    id: row.slug || row.id,
    uuid: row.id,
    name: pickLocale(row.name_en, row.name_ar, locale),
    category,
    categoryLabel: pickLocale(row.category_label_en, row.category_label_ar, locale) || category,
    area: row.area_label || '',
    distanceKm: km != null ? km : 0,
    rating: Number(row.rating_avg) || 0,
    reviews: row.rating_count || 0,
    verified: Boolean(row.is_verified),
    photo: photos[0],
    photos,
    pinColor: PIN_BY_CATEGORY[row.category] || '#0b2545',
    lat: loc.lat,
    lng: loc.lng,
    setting: row.setting || 'both',
    dogSizes: Array.isArray(row.dog_sizes) ? row.dog_sizes : [],
    catsAllowed: Boolean(row.cats_allowed),
    waterBowls: Boolean(row.water_bowls),
    petMenu: Boolean(row.pet_menu),
    offLeash: Boolean(row.off_leash),
    tags: Array.isArray(row.tags) ? row.tags : [],
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    policy: mapPolicy(row.policy, row),
    hours: mapHours(row.hours),
    address: row.address_line || '',
    phone: row.phone || '',
    about: pickLocale(row.about_en, row.about_ar, locale),
    openNow: true,
    live: true,
  }
}

async function resolvePlaceId(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('places')
    .select('id')
    .eq('slug', idOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.id || null
}

/**
 * @param {{ category?: string, cityId?: string, locale?: string, lat?: number, lng?: number }} opts
 */
export async function listPlaces({
  category = 'all',
  cityId = null,
  locale = 'en',
  lat = null,
  lng = null,
} = {}) {
  const supabase = getSupabase()
  let query = supabase
    .from('places')
    .select(PLACE_SELECT)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('rating_avg', { ascending: false })

  const dbCat = dbCategoryFromUi(category)
  if (dbCat) query = query.eq('category', dbCat)
  if (cityId) query = query.eq('city_id', cityId)

  const { data, error } = await query
  if (error) throw new Error(error.message)
  const origin = lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null
  const mapped = (data || []).map((row) => mapPlace(row, { locale, origin }))
  if (origin) mapped.sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0))
  return mapped
}

export async function getPlace(idOrSlug, { locale = 'en', lat = null, lng = null } = {}) {
  const supabase = getSupabase()
  let query = supabase.from('places').select(PLACE_SELECT).is('deleted_at', null)
  query = isUuid(idOrSlug) ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug)
  const { data, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  const origin = lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null
  return mapPlace(data, { locale, origin })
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

export async function listPlaceReviews(idOrSlug) {
  const uuid = await resolvePlaceId(idOrSlug)
  if (!uuid) return []
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('reviews')
    .select('id, author_id, rating, body, tags, photo_urls, is_anonymous, created_at')
    .eq('target_type', 'place')
    .eq('target_id', uuid)
    .eq('is_hidden', false)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(40)
  if (error) throw new Error(error.message)
  const authors = await fetchProfilesPublic((data || []).map((r) => r.author_id))
  return (data || []).map((r) => {
    const author = authors.get(r.author_id)
    return {
      id: r.id,
      name: r.is_anonymous
        ? 'Petze member'
        : author?.display_name || author?.first_name || 'Petze member',
      avatar: r.is_anonymous
        ? '/photos/avatar.jpg'
        : author?.avatar_url || '/photos/avatar.jpg',
      rating: r.rating,
      date: r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '',
      text: r.body || (r.tags?.length ? r.tags.join(' · ') : ''),
      photos: Array.isArray(r.photo_urls) ? r.photo_urls : [],
    }
  })
}

export async function savePlace(idOrSlug) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const placeId = await resolvePlaceId(idOrSlug)
  if (!placeId) throw new Error('place_not_found')
  const { error } = await supabase.from('favorites').upsert(
    { profile_id: uid, target_type: 'place', target_id: placeId },
    { onConflict: 'profile_id,target_type,target_id' },
  )
  if (error) throw new Error(error.message)
  return idOrSlug
}

export async function unsavePlace(idOrSlug) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const placeId = await resolvePlaceId(idOrSlug)
  if (!placeId) return null
  const { error } = await supabase
    .from('favorites')
    .delete()
    .eq('profile_id', uid)
    .eq('target_type', 'place')
    .eq('target_id', placeId)
  if (error) throw new Error(error.message)
  return idOrSlug
}

export async function listSavedPlaceIds() {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase
    .from('favorites')
    .select('target_id')
    .eq('profile_id', uid)
    .eq('target_type', 'place')
  if (error) throw new Error(error.message)
  const ids = (data || []).map((r) => r.target_id)
  if (!ids.length) return []
  const { data: places } = await supabase
    .from('places')
    .select('id, slug')
    .in('id', ids)
    .is('deleted_at', null)
  return (places || []).map((p) => p.slug || p.id)
}
