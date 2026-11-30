/**
 * Phase 4b — Kennels (live Supabase).
 * Maps DB rows → UI shapes expected by kennels.js / KennelProfile / Market.
 */
import { getSupabase } from '../lib/supabase.js'
import { browseListings, isUuid } from './listings.service.js'

function pickLocale(en, ar, locale) {
  if (locale === 'ar' && ar) return ar
  return en || ar || ''
}

function parseLocation(loc) {
  if (!loc) return { lat: null, lng: null }
  if (typeof loc === 'object') {
    // GeoJSON
    if (loc.type === 'Point' && Array.isArray(loc.coordinates)) {
      return { lng: loc.coordinates[0], lat: loc.coordinates[1] }
    }
    if (loc.coordinates) {
      return { lng: loc.coordinates[0], lat: loc.coordinates[1] }
    }
  }
  if (typeof loc === 'string') {
    const m = loc.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i)
    if (m) return { lng: Number(m[1]), lat: Number(m[2]) }
  }
  return { lat: null, lng: null }
}

function mapParent(row, breedMap, locale = 'en') {
  const breed = row.breed_id ? breedMap.get(row.breed_id) : null
  const role = row.role === 'sire' ? 'Sire' : 'Dam'
  return {
    id: row.id,
    name: row.name,
    role,
    breed: breed
      ? pickLocale(breed.name_en, breed.name_ar, locale)
      : row.breed_other || '',
    photo: row.photo_url || '/photos/buddy.jpg',
    health: Array.isArray(row.health_tags) ? row.health_tags : [],
  }
}

function mapVisitingHours(raw, locale = 'en') {
  if (!Array.isArray(raw)) return []
  return raw.map((h) => ({
    day: locale === 'ar' && h.day_ar ? h.day_ar : h.day_en || h.day || '',
    hours: locale === 'ar' && h.hours_ar ? h.hours_ar : h.hours_en || h.hours || '',
  }))
}

async function fetchBreedMap(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))]
  if (!unique.length) return new Map()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('breeds')
    .select('id, name_en, name_ar, slug')
    .in('id', unique)
  if (error) throw new Error(error.message)
  return new Map((data || []).map((b) => [b.id, b]))
}

/**
 * @param {{ locale?: string }} [opts]
 */
export async function listKennels({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('kennels')
    .select(
      `
      id, slug, name_en, name_ar, cover_url, logo_url, is_verified, city_id,
      address_line, location, phone, whatsapp, years_active, about_en, about_ar,
      visiting_hours, rating_avg, rating_count, created_at
    `,
    )
    .is('deleted_at', null)
    .eq('is_verified', true)
    .order('name_en', { ascending: true })
  if (error) throw new Error(error.message)
  const rows = data || []

  const cityIds = rows.map((r) => r.city_id).filter(Boolean)
  const { data: cities } = cityIds.length
    ? await supabase.from('cities').select('id, name_en, name_ar, slug').in('id', cityIds)
    : { data: [] }
  const cityMap = new Map((cities || []).map((c) => [c.id, c]))

  const kennelIds = rows.map((r) => r.id)
  const { data: kb } = kennelIds.length
    ? await supabase.from('kennel_breeds').select('kennel_id, breed_id').in('kennel_id', kennelIds)
    : { data: [] }
  const breedMap = await fetchBreedMap((kb || []).map((r) => r.breed_id))
  const breedsByKennel = new Map()
  for (const row of kb || []) {
    const list = breedsByKennel.get(row.kennel_id) || []
    const b = breedMap.get(row.breed_id)
    if (b) list.push(pickLocale(b.name_en, b.name_ar, locale))
    breedsByKennel.set(row.kennel_id, list)
  }

  const { data: parents } = kennelIds.length
    ? await supabase
        .from('kennel_parents')
        .select('id, kennel_id, name, role, breed_id, breed_other, photo_url, health_tags')
        .in('kennel_id', kennelIds)
        .is('deleted_at', null)
    : { data: [] }
  const parentBreedMap = await fetchBreedMap((parents || []).map((p) => p.breed_id))
  const parentsByKennel = new Map()
  for (const p of parents || []) {
    const list = parentsByKennel.get(p.kennel_id) || []
    list.push(mapParent(p, parentBreedMap, locale))
    parentsByKennel.set(p.kennel_id, list)
  }

  const { items: listingCards } = await browseListings({ limit: 100, locale })
  const puppiesByKennel = new Map()
  for (const card of listingCards) {
    if (!card.kennelId) continue
    const list = puppiesByKennel.get(card.kennelId) || []
    list.push(card)
    puppiesByKennel.set(card.kennelId, list)
  }

  return rows.map((row) => {
    const city = cityMap.get(row.city_id)
    const { lat, lng } = parseLocation(row.location)
    const slug = row.slug || row.id
    const puppyCards = puppiesByKennel.get(slug) || puppiesByKennel.get(row.id) || []
    return {
      id: slug,
      uuid: row.id,
      slug: row.slug || null,
      name: pickLocale(row.name_en, row.name_ar, locale),
      cover: row.cover_url || '/photos/feature-pup.jpg',
      logo: row.logo_url || row.cover_url || '/photos/buddy.jpg',
      verified: Boolean(row.is_verified),
      area: city ? pickLocale(city.name_en, city.name_ar, locale) : '',
      city: city ? pickLocale(city.name_en, city.name_ar, locale) : '',
      yearsActive: row.years_active || 0,
      rating: row.rating_avg != null ? Number(row.rating_avg) : 4.8,
      reviewCount: row.rating_count || 0,
      breeds: breedsByKennel.get(row.id) || [],
      puppyIds: puppyCards.map((c) => c.id),
      puppiesAvailable: puppyCards.length,
      phone: row.phone || '',
      whatsapp: String(row.whatsapp || '').replace(/\D/g, ''),
      address: row.address_line || '',
      lat,
      lng,
      visitingHours: mapVisitingHours(row.visiting_hours, locale),
      verification: {
        licenceChecked: Boolean(row.is_verified),
        siteVisited: Boolean(row.is_verified),
        vetPartner: Boolean(row.is_verified),
        checkedAt: '',
      },
      parents: parentsByKennel.get(row.id) || [],
      about: pickLocale(row.about_en, row.about_ar, locale),
      litters: [],
    }
  })
}

/**
 * @param {string} idOrSlug
 * @param {{ locale?: string }} [opts]
 */
export async function getKennel(idOrSlug, { locale = 'en' } = {}) {
  if (!idOrSlug) return null
  const supabase = getSupabase()
  let query = supabase
    .from('kennels')
    .select(
      `
      id, slug, name_en, name_ar, cover_url, logo_url, is_verified, city_id,
      address_line, location, phone, whatsapp, years_active, about_en, about_ar,
      visiting_hours, rating_avg, rating_count, created_at
    `,
    )
    .is('deleted_at', null)
  query = isUuid(idOrSlug) ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug)
  const { data: row, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null

  const all = await listKennels({ locale })
  const found =
    all.find((k) => k.uuid === row.id || k.id === row.slug || k.slug === row.slug) || null
  if (found) {
    // Attach litters
    const { data: litters } = await supabase
      .from('litters')
      .select(
        'id, kennel_id, name_en, name_ar, dam_id, sire_id, breed_id, birth_date, total_count, available_count',
      )
      .eq('kennel_id', row.id)
      .is('deleted_at', null)
      .order('birth_date', { ascending: false })
    const breedMap = await fetchBreedMap((litters || []).map((l) => l.breed_id))
    found.litters = (litters || []).map((l) => {
      const breed = breedMap.get(l.breed_id)
      return {
        id: l.id,
        name: pickLocale(l.name_en, l.name_ar, locale),
        breed: breed ? pickLocale(breed.name_en, breed.name_ar, locale) : '',
        birthDate: l.birth_date,
        total: l.total_count,
        available: l.available_count,
        damId: l.dam_id,
        sireId: l.sire_id,
      }
    })
    return found
  }
  return null
}

export async function getKennelPuppies(kennelIdOrSlug, { locale = 'en' } = {}) {
  const kennel = await getKennel(kennelIdOrSlug, { locale })
  if (!kennel) return []
  const { items } = await browseListings({ limit: 100, locale })
  return items.filter(
    (card) =>
      card.kennelId === kennel.id ||
      card.kennelId === kennel.slug ||
      card.kennelId === kennel.uuid,
  )
}

/**
 * Resolve dam/sire parents for a listing UI object.
 */
export async function getListingParents(listing, { locale = 'en' } = {}) {
  if (!listing) return []
  const supabase = getSupabase()
  const parentIds = [listing.damId, listing.sireId].filter(Boolean)

  if (parentIds.length) {
    const { data } = await supabase
      .from('kennel_parents')
      .select('id, kennel_id, name, role, breed_id, breed_other, photo_url, health_tags')
      .in('id', parentIds)
      .is('deleted_at', null)
    const breedMap = await fetchBreedMap((data || []).map((p) => p.breed_id))
    return (data || []).map((p) => mapParent(p, breedMap, locale))
  }

  if (listing.litterId) {
    const { data: litter } = await supabase
      .from('litters')
      .select('dam_id, sire_id')
      .eq('id', listing.litterId)
      .is('deleted_at', null)
      .maybeSingle()
    if (litter) {
      const ids = [litter.dam_id, litter.sire_id].filter(Boolean)
      if (ids.length) {
        const { data } = await supabase
          .from('kennel_parents')
          .select('id, kennel_id, name, role, breed_id, breed_other, photo_url, health_tags')
          .in('id', ids)
          .is('deleted_at', null)
        const breedMap = await fetchBreedMap((data || []).map((p) => p.breed_id))
        return (data || []).map((p) => mapParent(p, breedMap, locale))
      }
    }
  }

  if (listing.kennelId) {
    const kennel = await getKennel(listing.kennelId, { locale })
    return kennel?.parents || []
  }
  return []
}

export function whatsappUrl(kennel) {
  const n = String(kennel?.whatsapp || '').replace(/\D/g, '')
  return n ? `https://wa.me/${n}` : ''
}

export function mapsUrl(kennel) {
  if (kennel?.lat != null && kennel?.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${kennel.lat},${kennel.lng}`
  }
  if (kennel?.address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(kennel.address)}`
  }
  return ''
}
