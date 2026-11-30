/**
 * Phase 4b — Marketplace listings (live Supabase).
 * Maps DB rows → UI shapes expected by marketplace / myListings / Market screens.
 */
import { getSupabase } from '../lib/supabase.js'
import { formatPetDate } from './pets.service.js'

const LISTING_PUBLIC_COLS = `
  id, slug, seller_profile_id, seller_kind, kennel_id, litter_id, dam_id, sire_id,
  pet_id, listing_type, status, title_en, title_ar, description_en, description_ar,
  species, breed_id, breed_other, gender, age_months, price_amount, currency, city_id,
  public_location, is_vaccinated, has_microchip, vet_checked, health_guarantee,
  health_guarantee_days, traits, adoption_requirements, looking_for, views_count,
  published_at, created_at, updated_at
`.replace(/\s+/g, ' ').trim()

const LISTING_OWNER_COLS = `
  id, slug, seller_profile_id, seller_kind, kennel_id, litter_id, dam_id, sire_id,
  pet_id, listing_type, status, title_en, title_ar, description_en, description_ar,
  species, breed_id, breed_other, gender, age_months, price_amount, currency, city_id,
  public_location, is_vaccinated, has_microchip, vet_checked, health_guarantee,
  health_guarantee_days, traits, adoption_requirements, looking_for, views_count,
  rejection_reason, published_at, created_at, updated_at, deleted_at
`.replace(/\s+/g, ' ').trim()

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value || ''),
  )
}

/** Strip PostgREST filter reserved chars and LIKE wildcards before .or() / ilike. */
function sanitizeSearchTerm(raw) {
  return String(raw || '')
    .replace(/[,.()":*%_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

function pickLocale(en, ar, locale) {
  if (locale === 'ar' && ar) return ar
  return en || ar || ''
}

function titleCaseGender(gender) {
  const g = String(gender || '').toLowerCase()
  if (g === 'female') return 'Female'
  if (g === 'male') return 'Male'
  return 'Unknown'
}

function uiType(listingType) {
  if (listingType === 'adoption') return 'adopt'
  if (listingType === 'swap') return 'swap'
  return 'sale'
}

function dbType(ui) {
  if (ui === 'adopt' || ui === 'adoption') return 'adoption'
  if (ui === 'swap') return 'swap'
  if (ui === 'sell') return 'sale'
  return 'sale'
}

function typeMeta(type) {
  const t = uiType(type === 'adoption' ? 'adoption' : type)
  if (t === 'adopt') return { type: 'adopt', badge: 'Adoption', tone: 'adopt', priceLabel: 'Free' }
  if (t === 'swap') return { type: 'swap', badge: 'Swap', tone: 'swap', priceLabel: 'Swap' }
  return { type: 'sale', badge: 'For sale', tone: 'sale', priceLabel: null }
}

function marketMode(listingType) {
  if (listingType === 'adoption') return 'adopt'
  if (listingType === 'swap') return 'swap'
  return 'buy'
}

function speciesCategory(species) {
  const s = String(species || 'dog').toLowerCase()
  if (s === 'cat') return 'cats'
  if (s === 'bird') return 'birds'
  if (s === 'other') return 'fish'
  return 'dogs'
}

function formatPriceLabel(amountPiastres, listingType, currency = 'EGP') {
  const meta = typeMeta(listingType)
  if (meta.priceLabel) return meta.priceLabel
  const egp = Math.round(Number(amountPiastres || 0) / 100)
  return `${egp.toLocaleString('en-EG')} ${currency || 'EGP'}`
}

function formatAgeLabel(months) {
  const n = Number(months)
  if (!Number.isFinite(n) || n < 0) return ''
  if (n < 12) return `${n} mo${n === 1 ? '' : 's'}`
  const yrs = Math.floor(n / 12)
  const rem = n % 12
  if (rem === 0) return `${yrs} yr${yrs === 1 ? '' : 's'}`
  return `${yrs} yr${yrs === 1 ? '' : 's'} ${rem} mo`
}

function parseAgeMonths(raw) {
  const text = String(raw || '').trim().toLowerCase()
  if (!text) return null
  const yr = text.match(/(\d+)\s*(y|yr|yrs|year|years)/)
  const mo = text.match(/(\d+)\s*(m|mo|mos|month|months)/)
  if (yr || mo) {
    return (yr ? Number(yr[1]) * 12 : 0) + (mo ? Number(mo[1]) : 0)
  }
  const n = Number(text.replace(/[^\d]/g, ''))
  if (!Number.isFinite(n) || n <= 0) return null
  if (/yr|year/i.test(text)) return Math.round(n * 12)
  if (/mo|month/i.test(text)) return n
  return n > 24 ? n : n * 12
}

function listStatusFromDb(row) {
  const status = row.status
  const type = row.listing_type
  if (status === 'available') return 'live'
  if (status === 'sold') return type === 'adoption' ? 'adopted' : 'sold'
  if (status === 'closed') return type === 'adoption' ? 'adopted' : 'sold'
  if (status === 'hidden') return 'rejected'
  if (status === 'draft' && row.rejection_reason) return 'rejected'
  if (status === 'pending') return 'pending'
  if (status === 'draft') return 'draft'
  return status || 'pending'
}

function memberSinceYear(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return String(d.getFullYear())
}

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

async function resolveListingId(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data } = await supabase
    .from('listings_public_v')
    .select('id')
    .eq('slug', idOrSlug)
    .maybeSingle()
  if (data?.id) return data.id
  const { data: own } = await supabase
    .from('listings')
    .select('id')
    .eq('slug', idOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  return own?.id || null
}

async function findCityIdByName(name) {
  if (!name) return null
  const supabase = getSupabase()
  const q = String(name).trim()
  const { data } = await supabase
    .from('cities')
    .select('id, name_en, name_ar, slug')
    .is('deleted_at', null)
    .eq('is_active', true)
  const match = (data || []).find(
    (c) =>
      c.name_en.toLowerCase() === q.toLowerCase() ||
      c.name_ar === q ||
      c.slug === q.toLowerCase().replace(/\s+/g, '-'),
  )
  return match?.id || null
}

async function findBreedIdByName(name, species = 'dog') {
  if (!name) return null
  const supabase = getSupabase()
  const q = String(name).trim()
  const { data } = await supabase
    .from('breeds')
    .select('id, name_en, name_ar, slug')
    .eq('species', species)
    .is('deleted_at', null)
  const match = (data || []).find(
    (b) =>
      b.name_en.toLowerCase() === q.toLowerCase() ||
      (b.name_ar && b.name_ar === q) ||
      b.slug === q.toLowerCase().replace(/\s+/g, '-'),
  )
  return match?.id || null
}

async function fetchMapByIds(table, ids, columns) {
  const unique = [...new Set((ids || []).filter(Boolean))]
  if (!unique.length) return new Map()
  const supabase = getSupabase()
  const { data, error } = await supabase.from(table).select(columns).in('id', unique)
  if (error) throw new Error(error.message)
  return new Map((data || []).map((row) => [row.id, row]))
}

async function fetchImagesByListingIds(listingIds) {
  const unique = [...new Set((listingIds || []).filter(Boolean))]
  if (!unique.length) return new Map()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('listing_images')
    .select('id, listing_id, url, sort_order')
    .in('listing_id', unique)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  const map = new Map()
  for (const row of data || []) {
    const list = map.get(row.listing_id) || []
    list.push(row)
    map.set(row.listing_id, list)
  }
  return map
}

async function fetchProfilesPublic(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))]
  if (!unique.length) return new Map()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('profiles_public_v')
    .select('id, display_name, first_name, avatar_url, is_verified, role, city_id')
    .in('id', unique)
  if (error) throw new Error(error.message)
  return new Map((data || []).map((row) => [row.id, row]))
}

function mapSellerCard(profile, kennel, locale = 'en') {
  if (kennel) {
    return {
      id: kennel.slug || kennel.id,
      name: pickLocale(kennel.name_en, kennel.name_ar, locale),
      avatar: kennel.logo_url || kennel.cover_url || '/photos/avatar.jpg',
      verified: Boolean(kennel.is_verified),
      rating: kennel.rating_avg != null ? String(kennel.rating_avg) : '4.8',
      reviews: kennel.rating_count || 0,
      memberSince: '',
      replyMinutes: null,
      replyTime: '',
      phone: kennel.phone || '',
    }
  }
  if (!profile) {
    return {
      id: 'seller',
      name: 'Seller',
      avatar: '/photos/avatar.jpg',
      verified: false,
      rating: '4.8',
      reviews: 0,
      memberSince: '',
      replyMinutes: null,
      replyTime: '',
      phone: '',
    }
  }
  return {
    id: profile.id,
    name: profile.display_name || profile.first_name || 'Seller',
    avatar: profile.avatar_url || '/photos/avatar.jpg',
    verified: Boolean(profile.is_verified),
    rating: '4.8',
    reviews: 0,
    memberSince: '',
    replyMinutes: null,
    replyTime: '',
    phone: '',
  }
}

function mapMarketCard(row, { city, breed, images, seller, kennel, locale = 'en' } = {}) {
  const meta = typeMeta(row.listing_type)
  const photos = (images || []).map((i) => i.url).filter(Boolean)
  const place = city
    ? pickLocale(city.name_en, city.name_ar, locale)
    : ''
  const sellerCard = mapSellerCard(seller, kennel, locale)
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug || null,
    name: pickLocale(row.title_en, row.title_ar, locale),
    title: pickLocale(row.title_en, row.title_ar, locale),
    ageMonths: row.age_months ?? 0,
    gender: titleCaseGender(row.gender),
    price: formatPriceLabel(row.price_amount, row.listing_type, row.currency),
    place,
    city: place,
    postedAtMs: row.published_at
      ? new Date(row.published_at).getTime()
      : row.created_at
        ? new Date(row.created_at).getTime()
        : Date.now(),
    updatedRecently: Boolean(
      row.updated_at &&
        Date.now() - new Date(row.updated_at).getTime() < 1000 * 60 * 60 * 48,
    ),
    photo: photos[0] || '/photos/buddy.jpg',
    photos: photos.length ? photos : ['/photos/buddy.jpg'],
    seller: sellerCard.name,
    sellerId: sellerCard.id,
    sellerPhoto: sellerCard.avatar,
    rating: sellerCard.rating,
    verified: sellerCard.verified,
    badge: meta.badge,
    tone: meta.tone,
    type: meta.type,
    mode: marketMode(row.listing_type),
    category: speciesCategory(row.species),
    species: row.species || 'dog',
    breed: breed
      ? pickLocale(breed.name_en, breed.name_ar, locale)
      : row.breed_other || '',
    kennelId: kennel?.slug || row.kennel_id || null,
    isOwn: false,
    status: row.status === 'available' ? 'available' : row.status,
    detail: `${formatAgeLabel(row.age_months)} · ${titleCaseGender(row.gender)}`,
    ago: '',
  }
}

function mapListingDetail(row, ctx) {
  const {
    city,
    breed,
    images,
    documents,
    seller,
    kennel,
    vaccinations = [],
    locale = 'en',
    viewerId = null,
  } = ctx
  const meta = typeMeta(row.listing_type)
  const photos = (images || []).map((i) => i.url).filter(Boolean)
  const place = city ? pickLocale(city.name_en, city.name_ar, locale) : ''
  const sellerCard = mapSellerCard(seller, row.seller_kind === 'kennel' ? kennel : null, locale)
  const looking = Array.isArray(row.looking_for)
    ? row.looking_for
    : row.looking_for
      ? [row.looking_for]
      : null

  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug || null,
    title: pickLocale(row.title_en, row.title_ar, locale),
    type: meta.type,
    badge: meta.badge,
    tone: meta.tone,
    status: row.status === 'available' ? 'available' : row.status,
    isOwn: Boolean(viewerId && row.seller_profile_id === viewerId),
    price: formatPriceLabel(row.price_amount, row.listing_type, row.currency),
    ageMonths: row.age_months ?? 0,
    gender: titleCaseGender(row.gender),
    place,
    city: place,
    distance: '',
    postedAtMs: row.published_at
      ? new Date(row.published_at).getTime()
      : new Date(row.created_at || Date.now()).getTime(),
    updatedRecently: Boolean(
      row.updated_at &&
        Date.now() - new Date(row.updated_at).getTime() < 1000 * 60 * 60 * 48,
    ),
    vaccinated: Boolean(row.is_vaccinated),
    microchip: Boolean(row.has_microchip),
    photos: photos.length ? photos : ['/photos/buddy.jpg'],
    seller: sellerCard,
    about: pickLocale(row.description_en, row.description_ar, locale),
    traits: Array.isArray(row.traits) ? row.traits : [],
    documents: (documents || []).map((d) => ({
      id: d.id,
      title: pickLocale(d.title_en, d.title_ar, locale),
      date: formatPetDate(d.issued_on),
      type: d.doc_type === 'image' ? 'image' : 'pdf',
      preview: d.preview_url || d.file_url || '',
      verified: Boolean(d.is_verified),
    })),
    vetChecked: Boolean(row.vet_checked),
    healthGuarantee: Boolean(row.health_guarantee),
    healthGuaranteeDays: row.health_guarantee_days || null,
    adoptionRequirements: Array.isArray(row.adoption_requirements)
      ? row.adoption_requirements
      : null,
    lookingFor: looking,
    kennelId: kennel?.slug || row.kennel_id || null,
    damId: row.dam_id || null,
    sireId: row.sire_id || null,
    litterId: row.litter_id || null,
    petId: row.pet_id || null,
    vaccinations,
    species: row.species || 'dog',
    breed: breed
      ? pickLocale(breed.name_en, breed.name_ar, locale)
      : row.breed_other || '',
    views: row.views_count || 0,
    rejectReason: row.rejection_reason || null,
  }
}

function mapMyListing(row, { city, breed, images, locale = 'en' } = {}) {
  const meta = typeMeta(row.listing_type)
  const photos = (images || []).map((i) => i.url).filter(Boolean)
  const listStatus = listStatusFromDb(row)
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug || null,
    title: pickLocale(row.title_en, row.title_ar, locale),
    type: meta.type,
    badge: meta.badge,
    tone: meta.tone,
    listStatus,
    price: formatPriceLabel(row.price_amount, row.listing_type, row.currency),
    age: formatAgeLabel(row.age_months),
    gender: titleCaseGender(row.gender),
    photo: photos[0] || '/photos/buddy.jpg',
    photos: photos.length ? photos : ['/photos/buddy.jpg'],
    species: row.species || 'dog',
    breed: breed
      ? pickLocale(breed.name_en, breed.name_ar, locale)
      : row.breed_other || '',
    description: pickLocale(row.description_en, row.description_ar, locale),
    area: city ? pickLocale(city.name_en, city.name_ar, locale) : '',
    vaccinated: Boolean(row.is_vaccinated),
    neutered: false,
    swapWishes: Array.isArray(row.looking_for) ? row.looking_for.join(', ') : '',
    views: row.views_count || 0,
    saves: 0,
    chats: 0,
    expiresInDays: null,
    rejectReason:
      listStatus === 'rejected' ? row.rejection_reason || null : null,
  }
}

/**
 * Browse available listings via listings_public_v.
 * @param {{
 *   type?: 'sale'|'adoption'|'swap'|'buy'|'adopt',
 *   species?: string,
 *   breed?: string,
 *   city?: string,
 *   priceMin?: number|string,
 *   priceMax?: number|string,
 *   age?: 'any'|'baby'|'young'|'adult',
 *   q?: string,
 *   sort?: string,
 *   cursor?: { publishedAt?: string, id?: string },
 *   limit?: number,
 *   locale?: string,
 *   viewerId?: string|null,
 * }} [opts]
 */
export async function browseListings(opts = {}) {
  const {
    type,
    species,
    breed,
    city,
    priceMin,
    priceMax,
    age = 'any',
    q = '',
    sort = 'newest',
    cursor = null,
    limit = 40,
    locale = 'en',
    viewerId = null,
  } = opts

  const supabase = getSupabase()
  let query = supabase.from('listings_public_v').select(LISTING_PUBLIC_COLS)

  let listingType = type
  if (listingType === 'buy') listingType = 'sale'
  if (listingType === 'adopt') listingType = 'adoption'
  if (listingType) query = query.eq('listing_type', listingType)

  if (species && species !== 'all') {
    const sp =
      species === 'dogs'
        ? 'dog'
        : species === 'cats'
          ? 'cat'
          : species === 'birds'
            ? 'bird'
            : species === 'fish'
              ? 'other'
              : species
    query = query.eq('species', sp)
  }

  if (breed) {
    const breedId = isUuid(breed) ? breed : await findBreedIdByName(breed)
    if (breedId) query = query.eq('breed_id', breedId)
    else query = query.ilike('breed_other', `%${breed}%`)
  }

  if (city) {
    const cityId = isUuid(city) ? city : await findCityIdByName(city)
    if (cityId) query = query.eq('city_id', cityId)
  }

  const minPiastres =
    priceMin === '' || priceMin == null ? null : Math.round(Number(priceMin) * 100)
  const maxPiastres =
    priceMax === '' || priceMax == null ? null : Math.round(Number(priceMax) * 100)
  if (minPiastres != null && Number.isFinite(minPiastres)) {
    query = query.gte('price_amount', minPiastres)
  }
  if (maxPiastres != null && Number.isFinite(maxPiastres)) {
    query = query.lte('price_amount', maxPiastres)
  }

  if (age === 'baby') query = query.lt('age_months', 6)
  else if (age === 'young') query = query.gte('age_months', 6).lt('age_months', 24)
  else if (age === 'adult') query = query.gte('age_months', 24)

  if (opts.gender && opts.gender !== 'any') {
    query = query.eq('gender', String(opts.gender).toLowerCase())
  }

  const search = sanitizeSearchTerm(q)
  if (search) {
    // Uses gin_trgm indexes on title_en / title_ar
    query = query.or(`title_en.ilike.%${search}%,title_ar.ilike.%${search}%`)
  }

  if (sort === 'price-asc') {
    query = query.order('price_amount', { ascending: true }).order('id', { ascending: false })
  } else if (sort === 'price-desc') {
    query = query.order('price_amount', { ascending: false }).order('id', { ascending: false })
  } else {
    // newest: compound order for cursor pagination
    query = query
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
  }

  if (cursor?.publishedAt && cursor?.id) {
    const pub = String(cursor.publishedAt).replace(/"/g, '')
    const cid = String(cursor.id).replace(/"/g, '')
    // (published_at, id) < (cursor) under desc ordering; quote ts (: is reserved)
    query = query.or(
      `and(published_at.lt."${pub}"),and(published_at.eq."${pub}",id.lt.${cid})`,
    )
  }

  query = query.limit(Math.min(Math.max(Number(limit) || 40, 1), 100))

  const { data, error } = await query
  if (error) throw new Error(error.message)
  const rows = data || []

  const cityMap = await fetchMapByIds(
    'cities',
    rows.map((r) => r.city_id),
    'id, name_en, name_ar, slug',
  )
  const breedMap = await fetchMapByIds(
    'breeds',
    rows.map((r) => r.breed_id),
    'id, name_en, name_ar, slug, species',
  )
  const imageMap = await fetchImagesByListingIds(rows.map((r) => r.id))
  const profileMap = await fetchProfilesPublic(rows.map((r) => r.seller_profile_id))
  const kennelMap = await fetchMapByIds(
    'kennels',
    rows.map((r) => r.kennel_id),
    'id, slug, name_en, name_ar, logo_url, cover_url, is_verified, rating_avg, rating_count, phone',
  )

  const items = rows.map((row) => {
    const card = mapMarketCard(row, {
      city: cityMap.get(row.city_id),
      breed: breedMap.get(row.breed_id),
      images: imageMap.get(row.id),
      seller: profileMap.get(row.seller_profile_id),
      kennel: row.kennel_id ? kennelMap.get(row.kennel_id) : null,
      locale,
    })
    card.isOwn = Boolean(viewerId && row.seller_profile_id === viewerId)
    return card
  })

  const last = rows[rows.length - 1]
  return {
    items,
    nextCursor: last
      ? { publishedAt: last.published_at, id: last.id }
      : null,
  }
}

export async function getListingDetail(idOrSlug, { locale = 'en' } = {}) {
  const supabase = getSupabase()
  let viewerId = null
  try {
    viewerId = await requireUserId()
  } catch {
    viewerId = null
  }

  let row = null
  if (isUuid(idOrSlug)) {
    const { data } = await supabase
      .from('listings_public_v')
      .select(LISTING_PUBLIC_COLS)
      .eq('id', idOrSlug)
      .maybeSingle()
    row = data
  } else {
    const { data } = await supabase
      .from('listings_public_v')
      .select(LISTING_PUBLIC_COLS)
      .eq('slug', idOrSlug)
      .maybeSingle()
    row = data
  }

  // Own (non-available) listings are not in the public view
  if (!row && viewerId) {
    let ownQuery = supabase
      .from('listings')
      .select(LISTING_OWNER_COLS)
      .eq('seller_profile_id', viewerId)
      .is('deleted_at', null)
    ownQuery = isUuid(idOrSlug)
      ? ownQuery.eq('id', idOrSlug)
      : ownQuery.eq('slug', idOrSlug)
    const { data, error } = await ownQuery.maybeSingle()
    if (error) throw new Error(error.message)
    row = data
  }

  if (!row) return null

  const [cityMap, breedMap, imageMap, profileMap, kennelMap, docsRes] = await Promise.all([
    fetchMapByIds('cities', [row.city_id], 'id, name_en, name_ar, slug'),
    fetchMapByIds('breeds', [row.breed_id], 'id, name_en, name_ar, slug, species'),
    fetchImagesByListingIds([row.id]),
    fetchProfilesPublic([row.seller_profile_id]),
    fetchMapByIds(
      'kennels',
      [row.kennel_id],
      'id, slug, name_en, name_ar, logo_url, cover_url, is_verified, rating_avg, rating_count, phone',
    ),
    supabase
      .from('listing_documents')
      .select(
        'id, listing_id, title_en, title_ar, doc_type, file_url, preview_url, issued_on, is_verified',
      )
      .eq('listing_id', row.id)
      .is('deleted_at', null),
  ])

  let vaccinations = []
  if (row.pet_id) {
    const { data: vax } = await supabase
      .from('pet_vaccinations_v')
      .select(
        'id, pet_id, name_en, name_ar, administered_on, due_on, status, vet_name, notes',
      )
      .eq('pet_id', row.pet_id)
      .is('deleted_at', null)
      .order('due_on', { ascending: true })
    vaccinations = (vax || []).map((v) => ({
      id: v.id,
      name: pickLocale(v.name_en, v.name_ar, locale),
      date: formatPetDate(v.administered_on || v.due_on),
      status: v.status || 'due',
      vet: v.vet_name || '',
    }))
  }

  return mapListingDetail(row, {
    city: cityMap.get(row.city_id),
    breed: breedMap.get(row.breed_id),
    images: imageMap.get(row.id),
    documents: docsRes.data || [],
    seller: profileMap.get(row.seller_profile_id),
    kennel: row.kennel_id ? kennelMap.get(row.kennel_id) : null,
    vaccinations,
    locale,
    viewerId,
  })
}

export async function incrementListingView(idOrSlug) {
  const supabase = getSupabase()
  const id = await resolveListingId(idOrSlug)
  if (!id) return { ok: false }
  const { error } = await supabase.rpc('increment_listing_view', { p_listing_id: id })
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function getSimilarListings(listing, limit = 6, { locale = 'en' } = {}) {
  if (!listing) return []
  const type =
    listing.type === 'adopt'
      ? 'adoption'
      : listing.type === 'swap'
        ? 'swap'
        : listing.type === 'sale'
          ? 'sale'
          : null
  const { items } = await browseListings({
    type: type || undefined,
    limit: limit + 2,
    locale,
    sort: 'newest',
  })
  return items
    .filter((item) => item.id !== listing.id && item.uuid !== listing.uuid)
    .slice(0, limit)
    .map((card) => ({
      id: card.id,
      title: card.name || card.title,
      badge: card.badge,
      tone: card.tone,
      type: card.type,
      price: card.price,
      ageMonths: card.ageMonths,
      gender: card.gender,
      photos: card.photos,
      photo: card.photo,
    }))
}

export async function listMyListings({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const { data, error } = await supabase
    .from('listings')
    .select(LISTING_OWNER_COLS)
    .eq('seller_profile_id', ownerId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const rows = data || []
  const cityMap = await fetchMapByIds(
    'cities',
    rows.map((r) => r.city_id),
    'id, name_en, name_ar, slug',
  )
  const breedMap = await fetchMapByIds(
    'breeds',
    rows.map((r) => r.breed_id),
    'id, name_en, name_ar, slug, species',
  )
  const imageMap = await fetchImagesByListingIds(rows.map((r) => r.id))
  return rows.map((row) =>
    mapMyListing(row, {
      city: cityMap.get(row.city_id),
      breed: breedMap.get(row.breed_id),
      images: imageMap.get(row.id),
      locale,
    }),
  )
}

export async function getMyListingById(idOrSlug, { locale = 'en' } = {}) {
  const list = await listMyListings({ locale })
  return (
    list.find((item) => item.id === idOrSlug || item.uuid === idOrSlug || item.slug === idOrSlug) ||
    null
  )
}

async function replaceListingImages(listingId, photoUrls) {
  const supabase = getSupabase()
  const urls = (photoUrls || []).filter(Boolean).slice(0, 6)
  const { data: existing } = await supabase
    .from('listing_images')
    .select('id')
    .eq('listing_id', listingId)
    .is('deleted_at', null)
  if (existing?.length) {
    await supabase
      .from('listing_images')
      .update({ deleted_at: new Date().toISOString() })
      .in(
        'id',
        existing.map((r) => r.id),
      )
  }
  if (!urls.length) return
  const rows = urls.map((url, sort_order) => ({
    listing_id: listingId,
    url,
    sort_order,
  }))
  const { error } = await supabase.from('listing_images').insert(rows)
  if (error) throw new Error(error.message)
}

function formToListingRow(form, ownerId, { existingSlug = null } = {}) {
  const listingType = dbType(form.listingType === 'sell' ? 'sale' : form.listingType)
  const meta = typeMeta(listingType)
  const species = String(form.species || 'dog').toLowerCase()
  const ageMonths = parseAgeMonths(form.age)
  const priceDigits = String(form.price || '').replace(/[^\d]/g, '')
  const priceAmount =
    listingType === 'sale' ? Math.round(Number(priceDigits || 0) * 100) : 0
  const slugBase = String(form.title || 'listing')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  const slug =
    existingSlug ||
    `${slugBase || 'listing'}-${Date.now().toString(36)}`

  return {
    seller_profile_id: ownerId,
    seller_kind: 'individual',
    listing_type: listingType,
    status: 'pending',
    slug,
    title_en: String(form.title || '').trim(),
    description_en: String(form.description || '').trim(),
    species,
    gender: String(form.gender || 'unknown').toLowerCase(),
    age_months: ageMonths,
    price_amount: priceAmount,
    currency: 'EGP',
    is_vaccinated: Boolean(form.vaccinated),
    looking_for:
      listingType === 'swap' && form.swapWishes
        ? [String(form.swapWishes).trim()]
        : [],
    traits: [
      ...(form.vaccinated ? ['Vaccinated'] : []),
      ...(form.neutered ? ['Neutered'] : []),
      ...(form.breed ? [String(form.breed).trim()] : []),
    ].filter(Boolean),
  }
}

export async function createListing(form) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const row = formToListingRow(form, ownerId)
  const breedId = await findBreedIdByName(form.breed, row.species)
  row.breed_id = breedId
  row.breed_other = breedId ? null : form.breed || null
  row.city_id = await findCityIdByName(form.area)

  const { data, error } = await supabase
    .from('listings')
    .insert(row)
    .select(LISTING_OWNER_COLS)
    .single()
  if (error) throw new Error(error.message)

  await replaceListingImages(data.id, form.photos)
  return getMyListingById(data.slug || data.id)
}

export async function updateListing(idOrSlug, form) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const current = await getMyListingById(idOrSlug)
  if (!current) throw new Error('listing_not_found')

  const row = formToListingRow(form, ownerId, { existingSlug: current.slug })
  delete row.seller_profile_id
  delete row.slug
  const breedId = await findBreedIdByName(form.breed, row.species)
  row.breed_id = breedId
  row.breed_other = breedId ? null : form.breed || null
  row.city_id = await findCityIdByName(form.area)
  row.status = 'pending'

  const { data, error } = await supabase
    .from('listings')
    .update(row)
    .eq('id', current.uuid)
    .eq('seller_profile_id', ownerId)
    .select(LISTING_OWNER_COLS)
    .single()
  if (error) throw new Error(error.message)

  if (form.photos?.length) {
    await replaceListingImages(data.id, form.photos)
  }
  return getMyListingById(data.slug || data.id)
}

export async function deleteListing(idOrSlug) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const current = await getMyListingById(idOrSlug)
  if (!current) return { ok: true }
  const { error } = await supabase
    .from('listings')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', current.uuid)
    .eq('seller_profile_id', ownerId)
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function markListingClosed(idOrSlug) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const current = await getMyListingById(idOrSlug)
  if (!current) throw new Error('listing_not_found')
  const status = current.type === 'adopt' ? 'sold' : 'sold'
  const { error } = await supabase
    .from('listings')
    .update({ status })
    .eq('id', current.uuid)
    .eq('seller_profile_id', ownerId)
  if (error) throw new Error(error.message)
  return getMyListingById(current.id)
}

export async function listFavoriteListingIds() {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const { data, error } = await supabase
    .from('favorites')
    .select('target_id')
    .eq('profile_id', ownerId)
    .eq('target_type', 'listing')
  if (error) throw new Error(error.message)
  const ids = (data || []).map((r) => r.target_id)
  if (!ids.length) return []

  const { data: listings } = await supabase
    .from('listings_public_v')
    .select('id, slug')
    .in('id', ids)
  return (listings || []).map((l) => l.slug || l.id)
}

export async function saveFavorite(idOrSlug) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const listingId = await resolveListingId(idOrSlug)
  if (!listingId) throw new Error('listing_not_found')
  const { error } = await supabase.from('favorites').upsert(
    {
      profile_id: ownerId,
      target_type: 'listing',
      target_id: listingId,
    },
    { onConflict: 'profile_id,target_type,target_id' },
  )
  if (error) throw new Error(error.message)
  return idOrSlug
}

export async function unsaveFavorite(idOrSlug) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const listingId = await resolveListingId(idOrSlug)
  if (!listingId) return null
  const { error } = await supabase
    .from('favorites')
    .delete()
    .eq('profile_id', ownerId)
    .eq('target_type', 'listing')
    .eq('target_id', listingId)
  if (error) throw new Error(error.message)
  return idOrSlug
}

export async function getVerifiedSellerCards(limit = 0, { locale = 'en' } = {}) {
  const { items } = await browseListings({ limit: 60, locale, sort: 'newest' })
  const map = new Map()
  for (const item of items) {
    if (item.isOwn) continue
    if (!item.verified) continue
    const key = item.kennelId || item.sellerId || item.seller
    if (!key || map.has(key)) continue
    map.set(key, {
      id: key,
      name: item.seller,
      photo: item.sellerPhoto,
      verified: item.verified,
      rating: item.rating || '4.8',
      listingId: item.id,
      kennelId: item.kennelId || null,
    })
  }
  const list = [...map.values()]
  return limit > 0 ? list.slice(0, limit) : list
}

export { typeMeta, formatPriceLabel, parseAgeMonths, uiType, dbType, isUuid }
