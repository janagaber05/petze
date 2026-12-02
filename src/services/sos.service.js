/**
 * Phase 4d — SOS emergency vets + stray reports (live Supabase).
 */
import { getSupabase } from '../lib/supabase.js'
import { haversineKm, parseLocation, pickLocale } from './providers.service.js'

/** Map/UI seed center only — never used as a silent GPS fallback. */
export const MAP_SEED_CENTER = { lat: 29.961, lng: 31.2745 }

function toEwkt(lat, lng) {
  if (lat == null || lng == null) return null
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

/**
 * Ask for browser geolocation. Never invents a city default.
 * @returns {Promise<{ lat?: number, lng?: number, source: 'gps'|'none', error?: string }>}
 */
export function resolveUserLocation({ timeoutMs = 8000 } = {}) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ source: 'none', error: 'unsupported' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'gps',
        })
      },
      (err) => {
        resolve({
          source: 'none',
          error: err?.message || 'denied',
        })
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    )
  })
}

/**
 * nearest_emergency_vets RPC → Sos.jsx clinic shape
 * @param {{ lat: number, lng: number, radiusM?: number, limit?: number, locale?: string }} opts
 */
export async function nearestEmergencyVets({
  lat,
  lng,
  radiusM = 20000,
  limit = 10,
  locale = 'en',
} = {}) {
  requireCoords(lat, lng, 'lat_lng')
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('nearest_emergency_vets', {
    p_lat: Number(lat),
    p_lng: Number(lng),
    p_radius_m: radiusM,
    p_limit: limit,
  })
  if (error) throw new Error(error.message)
  return (data || []).map((row) => {
    const loc = parseLocation(row.location)
    const km = row.distance_m != null ? Math.round((row.distance_m / 1000) * 10) / 10 : null
    return {
      id: row.slug || row.id,
      uuid: row.id,
      name: pickLocale(row.name_en, row.name_ar, locale),
      km: km != null ? String(km) : '',
      hours: row.is_open_24h ? 'open24' : 'until10',
      photo: row.logo_url || '/photos/clinic1.jpg',
      phone: row.phone || '',
      whatsapp: String(row.whatsapp || '').replace(/\D/g, ''),
      open24h: Boolean(row.is_open_24h),
      emergencyAvailable: Boolean(row.is_emergency_available),
      lat: loc.lat,
      lng: loc.lng,
      distanceKm: km,
      live: true,
    }
  })
}

/**
 * nearest_sos_partners RPC → strayPartners card shape
 * @param {{ lat: number, lng: number, animalType?: string, radiusM?: number, limit?: number, locale?: string }} opts
 */
export async function nearestSosPartners({
  lat,
  lng,
  animalType = 'dog',
  radiusM = 20000,
  limit = 10,
  locale = 'en',
} = {}) {
  requireCoords(lat, lng, 'lat_lng')
  const supabase = getSupabase()
  const type = ['dog', 'cat', 'other'].includes(animalType) ? animalType : 'other'
  const { data, error } = await supabase.rpc('nearest_sos_partners', {
    p_lat: Number(lat),
    p_lng: Number(lng),
    p_animal_type: type,
    p_radius_m: radiusM,
    p_limit: limit,
  })
  if (error) throw new Error(error.message)
  return (data || []).map((row) => {
    const loc = parseLocation(row.location)
    const km = row.distance_m != null ? Math.round((row.distance_m / 1000) * 10) / 10 : 0
    return {
      id: row.slug || row.id,
      uuid: row.id,
      name: pickLocale(row.name_en, row.name_ar, locale),
      photo: row.photo_url || '/photos/clinic1.jpg',
      area: '',
      distanceKm: km,
      openNow: true,
      acceptsDogs: Boolean(row.accepts_dogs),
      acceptsCats: Boolean(row.accepts_cats),
      freeIntake: Boolean(row.free_intake),
      phone: row.phone || '',
      whatsapp: String(row.whatsapp || '').replace(/\D/g, ''),
      verified: true,
      pinColor: '#ef4444',
      lat: loc.lat,
      lng: loc.lng,
      live: true,
    }
  })
}

/**
 * Create stray report. Exact location is private; clients never read it back.
 */
export async function createStrayReport({
  animalType = 'dog',
  conditions = [],
  consciousness = null,
  note = null,
  addressLine = null,
  landmark = null,
  photoUrls = [],
  lat = null,
  lng = null,
} = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const type = ['dog', 'cat', 'other'].includes(animalType) ? animalType : 'other'
  const consciousnessOk = ['alert', 'weak', 'unresponsive'].includes(consciousness)
    ? consciousness
    : null

  const payload = {
    reporter_id: uid,
    animal_type: type,
    conditions: Array.isArray(conditions) ? conditions : [],
    consciousness: consciousnessOk,
    note: note || null,
    address_line: addressLine || null,
    landmark: landmark || null,
    photo_urls: Array.isArray(photoUrls) ? photoUrls.filter(Boolean) : [],
  }
  requireCoords(lat, lng, 'stray_location')
  payload.location = toEwkt(lat, lng)

  const { data, error } = await supabase
    .from('stray_reports')
    .insert(payload)
    .select(
      `
      id, reporter_id, animal_type, conditions, consciousness, note,
      address_line, landmark, photo_urls, status, partner_id,
      public_location, created_at
    `,
    )
    .single()
  if (error) throw new Error(error.message)
  return mapMyReport(data)
}

function mapMyReport(row) {
  if (!row) return null
  const pub = parseLocation(row.public_location)
  return {
    id: row.id,
    animal: row.animal_type,
    conditions: Array.isArray(row.conditions) ? row.conditions : [],
    consciousness: row.consciousness || '',
    note: row.note || '',
    address: row.address_line || '',
    landmark: row.landmark || '',
    photos: Array.isArray(row.photo_urls) ? row.photo_urls : [],
    status: row.status,
    partnerId: row.partner_id || null,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    // public jittered only
    lat: pub.lat,
    lng: pub.lng,
    live: true,
  }
}

export async function listMyStrayReports() {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase
    .from('stray_reports')
    .select(
      `
      id, reporter_id, animal_type, conditions, consciousness, note,
      address_line, landmark, photo_urls, status, partner_id,
      public_location, created_at, assigned_at, picked_up_at, closed_at
    `,
    )
    .eq('reporter_id', uid)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map(mapMyReport)
}

export async function getMyStrayReport(id) {
  if (!id) return null
  const list = await listMyStrayReports()
  return list.find((r) => r.id === id) || null
}

/**
 * SOS partners + city topics the current user may subscribe to
 * (home city_id and cities covered by service_radius_m).
 */
export async function listMySosPartners() {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('list_my_sos_city_topic_ids')
  if (error) throw new Error(error.message)
  const byPartner = new Map()
  for (const row of data || []) {
    if (!row?.partner_id) continue
    const cur = byPartner.get(row.partner_id) || {
      id: row.partner_id,
      cityIds: [],
    }
    if (row.city_id && !cur.cityIds.includes(row.city_id)) {
      cur.cityIds.push(row.city_id)
    }
    byPartner.set(row.partner_id, cur)
  }
  return [...byPartner.values()]
}

export { haversineKm, parseLocation }
