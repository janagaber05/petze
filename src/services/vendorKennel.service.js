/**
 * Phase 4h — Kennel vendor tools (live Supabase).
 * Profile, parents, litters, kennel listings (pending moderation).
 */
import { getSupabase } from '../lib/supabase.js'
import { isUuid, pickLocale } from './providers.service.js'

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

/** Resolve store slug/uuid → kennel row the user owns/manages via store. */
export async function resolveKennelForStore(storeIdOrSlug) {
  const supabase = getSupabase()
  await requireUserId()
  let storeId = storeIdOrSlug
  if (!isUuid(storeIdOrSlug)) {
    const { data } = await supabase
      .from('stores')
      .select('id')
      .eq('slug', storeIdOrSlug)
      .is('deleted_at', null)
      .maybeSingle()
    storeId = data?.id
  }
  if (!storeId) throw new Error('store_not_found')

  const { data: kennel, error } = await supabase
    .from('kennels')
    .select(
      `
      id, slug, store_id, owner_id, name_en, name_ar, cover_url, logo_url, is_verified,
      city_id, address_line, location, phone, whatsapp, years_active, about_en, about_ar,
      visiting_hours, rating_avg, rating_count
    `,
    )
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!kennel) throw new Error('kennel_not_found')
  return { kennel, storeId, storeSlug: storeIdOrSlug }
}

function mapParent(row, storeSlug, breedName = '') {
  return {
    id: row.id,
    storeId: storeSlug,
    kennelId: row.kennel_id,
    name: row.name,
    role: row.role === 'sire' ? 'sire' : 'dam',
    breed: breedName || row.breed_other || '',
    breedId: row.breed_id,
    photo: row.photo_url || '/photos/buddy.jpg',
    health: Array.isArray(row.health_tags) ? row.health_tags : [],
    live: true,
  }
}

function mapLitter(row, storeSlug, damName = '', sireName = '', breedName = '') {
  return {
    id: row.id,
    storeId: storeSlug,
    kennelId: row.kennel_id,
    name: pickLocale(row.name_en, row.name_ar, 'en') || 'Litter',
    nameAr: row.name_ar || '',
    dam: damName,
    sire: sireName,
    damId: row.dam_id,
    sireId: row.sire_id,
    breed: breedName || '',
    breedId: row.breed_id,
    birthDate: row.birth_date || '',
    available: Number(row.available_count) || 0,
    total: Number(row.total_count) || 0,
    live: true,
  }
}

function mapListing(row, storeSlug, photo = '/photos/buddy.jpg') {
  const status =
    row.status === 'available'
      ? 'live'
      : row.status === 'pending'
        ? 'pending'
        : row.status === 'sold'
          ? 'sold'
          : row.status === 'draft'
            ? 'draft'
            : row.status
  return {
    id: row.id,
    publicListingId: row.id,
    storeId: storeSlug,
    kennelId: row.kennel_id,
    litterId: row.litter_id,
    damId: row.dam_id,
    sireId: row.sire_id,
    listingType: row.listing_type || 'sale',
    title: pickLocale(row.title_en, row.title_ar, 'en'),
    titleAr: row.title_ar || '',
    photo,
    breed: row.breed_other || '',
    age: row.age_months != null ? `${row.age_months} months` : '—',
    ageMonths: row.age_months,
    gender: row.gender === 'female' ? 'female' : 'male',
    price: Math.round(Number(row.price_amount || 0) / 100),
    status,
    moderationStatus: row.status,
    rejectionReason: row.rejection_reason || null,
    moderatedAt: row.moderated_at,
    vetChecked: Boolean(row.vet_checked),
    views: Number(row.views_count) || 0,
    chats: 0,
    live: true,
  }
}

async function breedNameMap(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))]
  if (!unique.length) return new Map()
  const supabase = getSupabase()
  const { data } = await supabase.from('breeds').select('id, name_en, name_ar').in('id', unique)
  return new Map((data || []).map((b) => [b.id, pickLocale(b.name_en, b.name_ar, 'en')]))
}

export async function getMyKennelProfile(storeIdOrSlug, { locale = 'en' } = {}) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  return {
    id: kennel.slug || kennel.id,
    uuid: kennel.id,
    storeId: storeSlug || storeIdOrSlug,
    name: pickLocale(kennel.name_en, kennel.name_ar, locale),
    nameAr: kennel.name_ar || '',
    cover: kennel.cover_url || '/photos/feature-pup.jpg',
    logo: kennel.logo_url || '/photos/buddy.jpg',
    verified: Boolean(kennel.is_verified),
    phone: kennel.phone || '',
    whatsapp: kennel.whatsapp || '',
    address: kennel.address_line || '',
    about: pickLocale(kennel.about_en, kennel.about_ar, locale),
    aboutAr: kennel.about_ar || '',
    yearsActive: kennel.years_active,
    visitingHours: kennel.visiting_hours || [],
    rating: Number(kennel.rating_avg) || 0,
    reviews: kennel.rating_count || 0,
    live: true,
  }
}

export async function updateKennelProfile(storeIdOrSlug, patch = {}) {
  const { kennel } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const row = {}
  if (patch.name != null) row.name_en = patch.name
  if (patch.nameAr != null) row.name_ar = patch.nameAr
  if (patch.phone != null) row.phone = patch.phone
  if (patch.whatsapp != null) row.whatsapp = patch.whatsapp
  if (patch.address != null) row.address_line = patch.address
  if (patch.about != null) row.about_en = patch.about
  if (patch.aboutAr != null) row.about_ar = patch.aboutAr
  if (patch.cover != null) row.cover_url = patch.cover
  if (patch.logo != null) row.logo_url = patch.logo
  if (patch.visitingHours != null) row.visiting_hours = patch.visitingHours
  if (patch.yearsActive != null) row.years_active = Number(patch.yearsActive) || null
  // is_verified stays staff-only — never set here

  if (Object.keys(row).length) {
    const { error } = await supabase.from('kennels').update(row).eq('id', kennel.id)
    if (error) throw new Error(error.message)
  }
  return getMyKennelProfile(storeIdOrSlug)
}

export async function listParents(storeIdOrSlug) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('kennel_parents')
    .select('*')
    .eq('kennel_id', kennel.id)
    .is('deleted_at', null)
    .order('name', { ascending: true })
  if (error) throw new Error(error.message)
  const breeds = await breedNameMap((data || []).map((r) => r.breed_id))
  return (data || []).map((r) => mapParent(r, storeSlug || storeIdOrSlug, breeds.get(r.breed_id)))
}

export async function saveParent(storeIdOrSlug, parentId, draft = {}) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const health =
    typeof draft.healthText === 'string'
      ? draft.healthText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : Array.isArray(draft.health)
        ? draft.health
        : []
  const payload = {
    kennel_id: kennel.id,
    name: String(draft.name || '').trim() || 'Unnamed',
    role: draft.role === 'sire' ? 'sire' : 'dam',
    breed_other: String(draft.breed || '').trim() || null,
    photo_url: draft.photo || draft.photos?.[0] || '/photos/buddy.jpg',
    health_tags: health,
  }

  if (parentId && isUuid(parentId)) {
    const { data, error } = await supabase
      .from('kennel_parents')
      .update(payload)
      .eq('id', parentId)
      .eq('kennel_id', kennel.id)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapParent(data, storeSlug || storeIdOrSlug, draft.breed)
  }

  const { data, error } = await supabase
    .from('kennel_parents')
    .insert(payload)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapParent(data, storeSlug || storeIdOrSlug, draft.breed)
}

export async function deleteParent(storeIdOrSlug, parentId) {
  const { kennel } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const { error } = await supabase
    .from('kennel_parents')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', parentId)
    .eq('kennel_id', kennel.id)
  if (error) throw new Error(error.message)
  return true
}

export async function listLitters(storeIdOrSlug) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('litters')
    .select('*')
    .eq('kennel_id', kennel.id)
    .is('deleted_at', null)
    .order('birth_date', { ascending: false })
  if (error) throw new Error(error.message)
  const parentIds = [
    ...new Set((data || []).flatMap((l) => [l.dam_id, l.sire_id]).filter(Boolean)),
  ]
  let parents = new Map()
  if (parentIds.length) {
    const { data: ps } = await supabase
      .from('kennel_parents')
      .select('id, name')
      .in('id', parentIds)
    parents = new Map((ps || []).map((p) => [p.id, p.name]))
  }
  const breeds = await breedNameMap((data || []).map((r) => r.breed_id))
  return (data || []).map((r) =>
    mapLitter(
      r,
      storeSlug || storeIdOrSlug,
      parents.get(r.dam_id) || '',
      parents.get(r.sire_id) || '',
      breeds.get(r.breed_id) || '',
    ),
  )
}

export async function saveLitter(storeIdOrSlug, draft = {}) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const name = String(draft.name || '').trim() || 'Litter'
  const payload = {
    kennel_id: kennel.id,
    name_en: name,
    name_ar: draft.nameAr || null,
    dam_id: draft.damId && isUuid(draft.damId) ? draft.damId : null,
    sire_id: draft.sireId && isUuid(draft.sireId) ? draft.sireId : null,
    birth_date: draft.birthDate || null,
    total_count: Math.max(1, Number(draft.total) || 1),
    available_count: Math.max(0, Number(draft.available) || 0),
  }
  if (payload.available_count > payload.total_count) {
    payload.available_count = payload.total_count
  }

  if (draft.id && isUuid(draft.id)) {
    const { data, error } = await supabase
      .from('litters')
      .update(payload)
      .eq('id', draft.id)
      .eq('kennel_id', kennel.id)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapLitter(data, storeSlug || storeIdOrSlug, draft.dam, draft.sire, draft.breed)
  }

  const { data, error } = await supabase.from('litters').insert(payload).select('*').single()
  if (error) throw new Error(error.message)
  return mapLitter(data, storeSlug || storeIdOrSlug, draft.dam, draft.sire, draft.breed)
}

function parseAgeMonths(age) {
  if (age == null || age === '') return null
  if (typeof age === 'number' && Number.isFinite(age)) return Math.max(0, Math.round(age))
  const s = String(age).trim().toLowerCase()
  const weeks = s.match(/(\d+)\s*w/)
  if (weeks) return Math.max(0, Math.round(Number(weeks[1]) / 4.345))
  const months = s.match(/(\d+)\s*m/)
  if (months) return Number(months[1])
  const n = Number(s.replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? Math.round(n) : null
}

async function firstListingPhoto(listingId) {
  const supabase = getSupabase()
  const { data } = await supabase
    .from('listing_images')
    .select('url')
    .eq('listing_id', listingId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .limit(1)
    .maybeSingle()
  return data?.url || '/photos/buddy.jpg'
}

export async function listKennelListings(storeIdOrSlug) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('listings')
    .select('*')
    .eq('kennel_id', kennel.id)
    .eq('seller_kind', 'kennel')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const mapped = []
  for (const r of data || []) {
    const photo = await firstListingPhoto(r.id)
    mapped.push(mapListing(r, storeSlug || storeIdOrSlug, photo))
  }
  return mapped
}

export async function saveKennelListing(storeIdOrSlug, listingId, draft = {}, { publish = true } = {}) {
  const { kennel, storeSlug } = await resolveKennelForStore(storeIdOrSlug)
  const uid = await requireUserId()
  const supabase = getSupabase()

  let litterId = draft.litterId && isUuid(draft.litterId) ? draft.litterId : null
  let damId = draft.damId && isUuid(draft.damId) ? draft.damId : null
  let sireId = draft.sireId && isUuid(draft.sireId) ? draft.sireId : null
  let breedId = null
  if (litterId && (!damId || !sireId || !breedId)) {
    const { data: lit } = await supabase
      .from('litters')
      .select('dam_id, sire_id, breed_id')
      .eq('id', litterId)
      .eq('kennel_id', kennel.id)
      .maybeSingle()
    if (lit) {
      damId = damId || lit.dam_id
      sireId = sireId || lit.sire_id
      breedId = lit.breed_id
    }
  }

  const listingType = ['sale', 'adoption', 'swap'].includes(draft.listingType)
    ? draft.listingType
    : 'sale'
  let ageMonths = parseAgeMonths(draft.age ?? draft.ageMonths)
  // Sale dog/cat under 2 months is blocked by DB — bump to 2 for "8 weeks" etc.
  if (listingType === 'sale' && ageMonths != null && ageMonths < 2) ageMonths = 2
  if (listingType === 'sale' && ageMonths == null) ageMonths = 2

  const price =
    listingType === 'adoption' || listingType === 'swap'
      ? 0
      : Math.round(Math.max(0, Number(String(draft.price || '').replace(/[^\d]/g, '')) || 0) * 100)

  const photos = (draft.photos || [draft.photo]).filter(Boolean)
  const slugBase = String(draft.title || 'kennel-pup')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36)

  const payload = {
    seller_profile_id: uid,
    seller_kind: 'kennel',
    kennel_id: kennel.id,
    litter_id: litterId,
    dam_id: damId,
    sire_id: sireId,
    listing_type: listingType,
    species: 'dog',
    breed_id: breedId,
    breed_other: breedId ? null : String(draft.breed || '').trim() || null,
    title_en: String(draft.title || '').trim() || 'Untitled',
    title_ar: draft.titleAr || null,
    gender: draft.gender === 'female' ? 'female' : 'male',
    age_months: ageMonths,
    price_amount: price,
    health_guarantee: Boolean(draft.healthGuarantee),
    health_guarantee_days: draft.healthGuarantee
      ? Math.max(1, Number(draft.healthGuaranteeDays) || 14)
      : 0,
    // Non-staff must create as pending; vet_checked stays staff-only
    status: publish ? 'pending' : 'draft',
    slug: `${slugBase || 'kennel-pup'}-${Date.now().toString(36).slice(-4)}`,
  }

  let row
  if (listingId && isUuid(listingId)) {
    delete payload.slug
    delete payload.seller_profile_id
    const { data, error } = await supabase
      .from('listings')
      .update({
        ...payload,
        status: publish ? 'pending' : payload.status,
      })
      .eq('id', listingId)
      .eq('kennel_id', kennel.id)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    row = data
  } else {
    const { data, error } = await supabase.from('listings').insert(payload).select('*').single()
    if (error) throw new Error(error.message)
    row = data
  }

  if (photos.length) {
    await supabase
      .from('listing_images')
      .update({ deleted_at: new Date().toISOString() })
      .eq('listing_id', row.id)
      .is('deleted_at', null)
    const { error: imgErr } = await supabase.from('listing_images').insert(
      photos.slice(0, 6).map((url, sort_order) => ({
        listing_id: row.id,
        url,
        sort_order,
      })),
    )
    if (imgErr) throw new Error(imgErr.message)
  }

  return mapListing(row, storeSlug || storeIdOrSlug, photos[0] || '/photos/buddy.jpg')
}
