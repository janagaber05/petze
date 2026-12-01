/**
 * Phase 4d — Services directory (live Supabase).
 * Contact-only v1: list/detail, hours, prices, reviews, shelter adoptions.
 */
import { getSupabase } from '../lib/supabase.js'

const WEEK_UI = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_DB = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value || ''),
  )
}

function pickLocale(en, ar, locale) {
  if (locale === 'ar' && ar) return ar
  return en || ar || ''
}

function egp(piastres) {
  if (piastres == null) return null
  return Math.round(Number(piastres) / 100)
}

function parseEwkbPoint(hex) {
  const clean = String(hex || '').replace(/\s/g, '')
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length < 42) return null
  const bytes = new Uint8Array(clean.length / 2)
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  const view = new DataView(bytes.buffer)
  const le = bytes[0] === 1
  let type = view.getUint32(1, le)
  let offset = 5
  if (type & 0x20000000) {
    offset += 4
    type &= ~0x20000000
  }
  if (type !== 1) return null
  const lng = view.getFloat64(offset, le)
  const lat = view.getFloat64(offset + 8, le)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng }
}

function parseLocation(loc) {
  if (!loc) return { lat: null, lng: null }
  if (typeof loc === 'object') {
    if (loc.type === 'Point' && Array.isArray(loc.coordinates)) {
      return { lng: loc.coordinates[0], lat: loc.coordinates[1] }
    }
    if (Array.isArray(loc.coordinates)) {
      return { lng: loc.coordinates[0], lat: loc.coordinates[1] }
    }
    if (loc.lat != null && loc.lng != null) {
      return { lat: Number(loc.lat), lng: Number(loc.lng) }
    }
  }
  if (typeof loc === 'string') {
    const m = loc.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i)
    if (m) return { lng: Number(m[1]), lat: Number(m[2]) }
    const ewkb = parseEwkbPoint(loc)
    if (ewkb) return ewkb
  }
  return { lat: null, lng: null }
}

function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((n) => n == null || Number.isNaN(n))) return null
  const toRad = (d) => (d * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
}

/** DB provider_type → UI category id */
export function categoryFromType(providerType) {
  if (providerType === 'vet') return 'vets'
  if (providerType === 'groomer') return 'groomers'
  if (providerType === 'boarding') return 'boarding'
  if (providerType === 'shelter') return 'shelters'
  if (providerType === 'trainer') return 'training'
  return 'vets'
}

/** UI category → DB provider_type (or null for all) */
export function typeFromCategory(category) {
  if (!category || category === 'all') return null
  if (category === 'vets') return 'vet'
  if (category === 'groomers') return 'groomer'
  if (category === 'boarding') return 'boarding'
  if (category === 'shelters') return 'shelter'
  if (category === 'training') return 'trainer'
  return null
}

function formatTimeLabel(t) {
  if (!t) return ''
  const [hStr, mStr] = String(t).split(':')
  let h = Number(hStr)
  const m = Number(mStr) || 0
  if (!Number.isFinite(h)) return String(t)
  const am = h < 12
  const h12 = h % 12 || 12
  const suffix = am ? 'AM' : 'PM'
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`
}

function mapCard(row, { locale = 'en', originLat = null, originLng = null } = {}) {
  const { lat, lng } = parseLocation(row.location)
  const distanceKm =
    originLat != null && originLng != null
      ? haversineKm(originLat, originLng, lat, lng)
      : null
  const status =
    row.temp_closed || row.open_status === 'closed'
      ? 'closed'
      : row.open_status === 'emergency'
        ? 'open'
        : row.open_status || 'closed'
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug || null,
    category: categoryFromType(row.provider_type),
    providerType: row.provider_type,
    name: pickLocale(row.name_en, row.name_ar, locale),
    nameAr: row.name_ar || '',
    typeLabel: pickLocale(row.type_label_en, row.type_label_ar, locale) || row.provider_type,
    specialty: pickLocale(row.specialty_en, row.specialty_ar, locale),
    specialtyAr: row.specialty_ar || '',
    photo: row.logo_url || row.cover_url || '/photos/clinic1.jpg',
    cover: row.cover_url || row.logo_url || '/photos/clinic1.jpg',
    verified: Boolean(row.is_verified),
    rating: row.rating_avg != null ? Number(row.rating_avg) : 0,
    reviews: row.rating_count || 0,
    distanceKm: distanceKm ?? 0,
    place: row.area_label || '',
    address: row.address_line || '',
    status,
    open24h: Boolean(row.is_open_24h),
    homeVisits: Boolean(row.offers_home_visits),
    sosNetwork: Boolean(row.is_sos_network),
    emergencyAvailable: Boolean(row.is_emergency_available),
    tempClosed: Boolean(row.temp_closed),
    petTypes: Array.isArray(row.pet_types) ? row.pet_types : [],
    services: Array.isArray(row.tags) ? row.tags : [],
    formats: Array.isArray(row.training_formats) ? row.training_formats : [],
    phone: row.phone || '',
    whatsapp: String(row.whatsapp || '').replace(/\D/g, ''),
    lat,
    lng,
    live: true,
  }
}

const PROVIDER_COLS = `
  id, slug, provider_type, name_en, name_ar, type_label_en, type_label_ar,
  specialty_en, specialty_ar, description_en, description_ar,
  cover_url, logo_url, gallery_urls, is_verified, open_status, is_open_24h,
  is_sos_network, is_emergency_available, offers_home_visits,
  city_id, area_label, address_line, location, phone, whatsapp, instagram, website,
  pet_types, tags, training_formats, temp_closed, temp_closed_until, temp_closed_reason,
  rating_avg, rating_count, is_active, is_suspended, deleted_at
`.replace(/\s+/g, ' ').trim()

/**
 * @param {{ type?: string, category?: string, locale?: string, lat?: number, lng?: number, limit?: number }} [opts]
 */
export async function listProviders({
  type = null,
  category = null,
  locale = 'en',
  lat = null,
  lng = null,
  limit = 100,
} = {}) {
  const supabase = getSupabase()
  const providerType = type || typeFromCategory(category)
  let query = supabase
    .from('service_providers')
    .select(PROVIDER_COLS)
    .eq('is_active', true)
    .eq('is_verified', true)
    .eq('is_suspended', false)
    .is('deleted_at', null)
    .order('name_en', { ascending: true })
    .limit(limit)
  if (providerType) query = query.eq('provider_type', providerType)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data || []).map((row) => mapCard(row, { locale, originLat: lat, originLng: lng }))
}

export async function resolveProviderId(idOrSlug) {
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

export async function getProvider(idOrSlug, { locale = 'en', lat = null, lng = null } = {}) {
  if (!idOrSlug) return null
  const supabase = getSupabase()
  let query = supabase
    .from('service_providers')
    .select(PROVIDER_COLS)
    .eq('is_active', true)
    .eq('is_verified', true)
    .eq('is_suspended', false)
    .is('deleted_at', null)
  query = isUuid(idOrSlug) ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug)
  const { data: row, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null
  return mapCard(row, { locale, originLat: lat, originLng: lng })
}

function mapHours(rows, { open24h = false, tempClosed = false, tempUntil = null } = {}) {
  const todayIdx = new Date().getDay()
  const todayLabel = WEEK_UI[todayIdx]
  if (open24h) {
    return {
      closesLabel: null,
      opensLabel: null,
      tempClosed,
      week: WEEK_UI.map((day) => ({
        day,
        hours: 'Open 24h',
        isToday: day === todayLabel,
      })),
    }
  }
  const byDay = new Map((rows || []).map((r) => [r.day, r]))
  const week = WEEKDAY_DB.map((dbDay, i) => {
    const row = byDay.get(dbDay)
    const day = WEEK_UI[i]
    if (!row || !row.is_open) {
      return { day, hours: 'Closed', isToday: day === todayLabel }
    }
    return {
      day,
      hours: `${formatTimeLabel(row.open_time)} – ${formatTimeLabel(row.close_time)}`,
      isToday: day === todayLabel,
    }
  })
  const todayRow = week.find((d) => d.isToday)
  return {
    closesLabel:
      todayRow?.hours?.includes('–') ? todayRow.hours.split('–')[1]?.trim() : null,
    opensLabel: tempClosed ? tempUntil : null,
    tempClosed,
    week,
  }
}

async function listServiceGroups(providerUuid, locale = 'en') {
  const supabase = getSupabase()
  const [{ data: groups }, { data: services }] = await Promise.all([
    supabase
      .from('provider_service_groups')
      .select('id, slug, name_en, name_ar, sort_order')
      .eq('provider_id', providerUuid)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true }),
    supabase
      .from('provider_services')
      .select(
        `
        id, group_id, slug, name_en, name_ar, description_en, description_ar,
        price_from_amount, duration_label, capacity_label, formats, photo_url,
        before_photo_url, after_photo_url, is_available, sort_order
      `,
      )
      .eq('provider_id', providerUuid)
      .eq('is_available', true)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true }),
  ])

  const byGroup = new Map()
  for (const s of services || []) {
    const key = s.group_id || '_ungrouped'
    const list = byGroup.get(key) || []
    list.push({
      id: s.slug || s.id,
      name: pickLocale(s.name_en, s.name_ar, locale),
      description: pickLocale(s.description_en, s.description_ar, locale),
      fromEgp: egp(s.price_from_amount),
      duration: s.duration_label || null,
      capacity: s.capacity_label || null,
      formats: Array.isArray(s.formats) ? s.formats : [],
      photo: s.photo_url || null,
      beforePhoto: s.before_photo_url || null,
      afterPhoto: s.after_photo_url || null,
    })
    byGroup.set(key, list)
  }

  const mapped = (groups || []).map((g) => ({
    id: g.slug || g.id,
    title: pickLocale(g.name_en, g.name_ar, locale),
    items: byGroup.get(g.id) || [],
  }))

  const orphan = byGroup.get('_ungrouped')
  if (orphan?.length) {
    mapped.push({ id: 'services', title: 'Services', items: orphan })
  }
  return mapped.filter((g) => g.items.length)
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

async function listReviews(providerUuid) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('reviews')
    .select(
      'id, author_id, rating, body, tags, photo_urls, is_anonymous, reply_text, replied_at, created_at',
    )
    .eq('target_type', 'provider')
    .eq('target_id', providerUuid)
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
      pet: '',
      rating: r.rating,
      date: r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '',
      text: r.body || (r.tags?.length ? r.tags.join(' · ') : ''),
      photos: Array.isArray(r.photo_urls) ? r.photo_urls : [],
      reply: r.reply_text || '',
      replyFrom: r.reply_text ? 'Provider' : '',
    }
  })
}

export async function listAdoptionPets(providerIdOrSlug, { locale = 'en' } = {}) {
  const uuid = (await resolveProviderId(providerIdOrSlug)) || providerIdOrSlug
  if (!uuid) return []
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('adoption_pets')
    .select(
      `
      id, name, species, gender, age_label, age_months, photo_url, photo_urls,
      description_en, description_ar, requirements, is_vaccinated, status, provider_id
    `,
    )
    .eq('provider_id', uuid)
    .in('status', ['available', 'pending'])
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((p) => ({
    id: p.id,
    name: p.name,
    detail: [p.age_label, p.gender].filter(Boolean).join(' · '),
    price: 'Adoption',
    place: '',
    ago: '',
    photo: p.photo_url || p.photo_urls?.[0] || '/photos/buddy.jpg',
    seller: '',
    sellerId: null,
    sellerPhoto: '/photos/avatar.jpg',
    rating: null,
    verified: true,
    badge: 'Adoption',
    tone: 'adopt',
    type: 'adopt',
    mode: 'adopt',
    category: p.species === 'cat' ? 'cats' : 'dogs',
    shelterId: providerIdOrSlug,
    description: pickLocale(p.description_en, p.description_ar, locale),
    requirements: Array.isArray(p.requirements) ? p.requirements : [],
    vaccinated: Boolean(p.is_vaccinated),
    status: p.status,
    adoptionPetId: p.id,
    isOwn: false,
  }))
}

export async function submitAdoptionApplication({
  providerId,
  adoptionPetId,
  message = null,
  homeType = null,
  hasYard = null,
  hasOtherPets = null,
  phone = null,
} = {}) {
  const supabase = getSupabase()
  const { data: auth, error: ae } = await supabase.auth.getSession()
  if (ae) throw new Error(ae.message)
  const uid = auth?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')

  const providerUuid = (await resolveProviderId(providerId)) || providerId
  const { data, error } = await supabase
    .from('adoption_applications')
    .insert({
      provider_id: providerUuid,
      adoption_pet_id: adoptionPetId,
      applicant_id: uid,
      message: message || null,
      home_type: homeType,
      has_yard: hasYard,
      has_other_pets: hasOtherPets,
      phone: phone || null,
    })
    .select('id, status')
    .single()
  if (error) throw new Error(error.message)
  return data
}

/**
 * Full profile shape for ProviderProfile.jsx
 */
export async function getProviderProfile(idOrSlug, { locale = 'en', lat = null, lng = null } = {}) {
  if (!idOrSlug) return null
  const supabase = getSupabase()
  let query = supabase.from('service_providers').select(PROVIDER_COLS).is('deleted_at', null)
  query = isUuid(idOrSlug) ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug)
  const { data: row, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null
  if (!row.is_verified || !row.is_active || row.is_suspended) return null

  const card = mapCard(row, { locale, originLat: lat, originLng: lng })
  const [{ data: hoursRows }, serviceGroups, reviews, adoptionListings] = await Promise.all([
    supabase
      .from('provider_working_hours')
      .select('day, is_open, open_time, close_time')
      .eq('provider_id', row.id)
      .is('deleted_at', null),
    listServiceGroups(row.id, locale),
    listReviews(row.id),
    card.category === 'shelters' ? listAdoptionPets(row.id, { locale }) : Promise.resolve([]),
  ])

  const hours = mapHours(hoursRows || [], {
    open24h: card.open24h,
    tempClosed: card.tempClosed,
    tempUntil: row.temp_closed_until
      ? new Date(row.temp_closed_until).toLocaleString('en-EG')
      : null,
  })

  let statusPill
  if (card.tempClosed || card.status === 'closed') {
    statusPill = {
      label: hours.opensLabel ? `Closed · Opens ${hours.opensLabel}` : 'Closed',
      tone: 'neutral',
      closed: true,
      opensLabel: hours.opensLabel,
    }
  } else if (row.open_status === 'emergency' || card.emergencyAvailable) {
    statusPill = { label: 'Emergency available', tone: 'warn' }
  } else if (card.open24h) {
    statusPill = { label: 'Open 24h', tone: 'success' }
  } else {
    statusPill = { label: 'Open now', tone: 'success' }
  }

  const tags = []
  if (card.homeVisits) tags.push('Home visits')
  if (card.emergencyAvailable || card.open24h) tags.push('Emergency')
  if (card.category === 'shelters') tags.push('Adoption')
  tags.push('Arabic & English')

  const gallery = [
    ...(Array.isArray(row.gallery_urls) ? row.gallery_urls : []),
    row.cover_url,
    row.logo_url,
  ].filter(Boolean)
  const uniqueGallery = [...new Set(gallery)].slice(0, 8)

  return {
    ...card,
    gallery: uniqueGallery.length ? uniqueGallery : [card.photo],
    logo: card.photo,
    description: pickLocale(row.description_en, row.description_ar, locale),
    tags,
    address: [row.address_line, row.area_label, 'Cairo'].filter(Boolean).join(', '),
    hours,
    statusPill,
    team: [],
    serviceGroups,
    petsTreated: card.petTypes,
    beforeAfter: serviceGroups
      .flatMap((g) => g.items || [])
      .filter((item) => item.beforePhoto || item.afterPhoto)
      .map((item, i) => ({
        id: `ba-${i}`,
        before: item.beforePhoto,
        after: item.afterPhoto,
      })),
    included: [],
    requirements: [],
    certifications: [],
    adoptionListings,
    reviewCount: card.reviews || reviews.length,
    reviews,
    ratingBreakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    verifiedAt: null,
    mapsUrl: mapsUrl(card),
    whatsappUrl: whatsappUrl(card),
    live: true,
  }
}

export function mapsUrl(provider) {
  if (!provider?.lat || !provider?.lng) return ''
  return `https://www.google.com/maps/search/?api=1&query=${provider.lat},${provider.lng}`
}

export function whatsappUrl(provider) {
  const digits = String(provider?.whatsapp || '').replace(/\D/g, '')
  return digits ? `https://wa.me/${digits}` : ''
}

export { isUuid, pickLocale, parseLocation, haversineKm, egp }
