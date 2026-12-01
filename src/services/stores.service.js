/**
 * Phase 4c — Order Now stores + products (live Supabase).
 */
import { getSupabase } from '../lib/supabase.js'

const DAY_ORDER = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']
const DAY_LABEL = {
  sat: 'Sat',
  sun: 'Sun',
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
}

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
  return Math.round(Number(piastres || 0) / 100)
}

function storeKind(storeType) {
  if (storeType === 'pet_kitchen') return 'kitchen'
  if (storeType === 'pharmacy') return 'pharmacy'
  if (storeType === 'kennel') return 'kennel'
  return 'store'
}

function storeCategory(storeType) {
  if (storeType === 'pet_kitchen') return 'Pet Kitchen'
  if (storeType === 'pharmacy') return 'Pharmacy'
  return 'Pet Store'
}

function categoryIdOf(storeType) {
  if (storeType === 'pet_kitchen') return 'kitchens'
  if (storeType === 'pharmacy') return 'pharmacy'
  return 'stores'
}

function formatTimeLabel(hhmm) {
  if (!hhmm) return ''
  const [hStr, mStr] = String(hhmm).split(':')
  let h = Number(hStr)
  const m = Number(mStr) || 0
  if (!Number.isFinite(h)) return hhmm
  const am = h < 12
  const h12 = h % 12 || 12
  const suffix = am ? 'AM' : 'PM'
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`
}

function todayHoursRow(hours) {
  if (!Array.isArray(hours) || !hours.length) return null
  const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]
  return hours.find((h) => String(h.day || '').toLowerCase() === day) || null
}

function isOpenNow(row, openStatus) {
  if (openStatus === 'closed') return false
  if (!row || row.closed) return openStatus === 'open' || openStatus === 'busy'
  const now = new Date()
  const mins = now.getHours() * 60 + now.getMinutes()
  const [oh, om] = String(row.open || '00:00').split(':').map(Number)
  const [ch, cm] = String(row.close || '23:59').split(':').map(Number)
  const openMins = oh * 60 + (om || 0)
  const closeMins = ch * 60 + (cm || 0)
  if (closeMins > openMins) return mins >= openMins && mins < closeMins
  return mins >= openMins || mins < closeMins
}

function mapHoursDisplay(hours) {
  if (!Array.isArray(hours) || !hours.length) return []
  const byDay = new Map(
    hours.map((h) => [String(h.day || '').toLowerCase(), h]),
  )
  const parts = []
  let i = 0
  while (i < DAY_ORDER.length) {
    const day = DAY_ORDER[i]
    const row = byDay.get(day)
    if (!row || row.closed) {
      i += 1
      continue
    }
    const key = `${row.open}|${row.close}`
    let j = i + 1
    while (j < DAY_ORDER.length) {
      const next = byDay.get(DAY_ORDER[j])
      if (!next || next.closed || `${next.open}|${next.close}` !== key) break
      j += 1
    }
    const start = DAY_LABEL[DAY_ORDER[i]]
    const end = DAY_LABEL[DAY_ORDER[j - 1]]
    parts.push({
      label: start === end ? start : `${start}–${end}`,
      value: `${formatTimeLabel(row.open)} – ${formatTimeLabel(row.close)}`,
    })
    i = j
  }
  return parts
}

function mapOptionGroups(optionsJson) {
  const groups = optionsJson?.groups
  if (!Array.isArray(groups)) return { portions: [], weights: [], optionGroups: [] }
  const optionGroups = groups.map((g) => ({
    key: g.key,
    required: Boolean(g.required),
    choices: (g.choices || []).map((c) => ({
      id: c.key,
      key: c.key,
      label: c.label || String(c.key || ''),
      priceDelta: egp(c.price_delta_amount),
    })),
  }))
  const portion = optionGroups.find((g) => g.key === 'portion')
  const weight = optionGroups.find((g) => g.key === 'weight')
  return {
    optionGroups,
    portions: portion?.choices || [],
    weights: weight?.choices || [],
  }
}

function mapProduct(row, locale = 'en') {
  const opts = mapOptionGroups(row.options)
  const soldOut =
    !row.is_available ||
    (!row.stock_unlimited && Number(row.stock_qty || 0) <= 0)
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug || null,
    name: pickLocale(row.name_en, row.name_ar, locale),
    nameAr: row.name_ar || '',
    description: pickLocale(row.description_en, row.description_ar, locale),
    descriptionAr: row.description_ar || '',
    price: egp(row.price_amount),
    oldPrice: row.compare_at_amount != null ? egp(row.compare_at_amount) : null,
    image: row.image_url || '/photos/food.jpg',
    tags: Array.isArray(row.tags) ? row.tags : [],
    soldOut,
    requiresPrescription: Boolean(row.requires_prescription),
    liveOptions: true,
    optionType: opts.portions.length
      ? 'kitchen'
      : opts.weights.length
        ? 'store'
        : null,
    petSizes: [],
    proteins: [],
    portions: opts.portions,
    weights: opts.weights,
    optionGroups: opts.optionGroups,
    ingredients: pickLocale(row.ingredients_en, row.ingredients_ar, locale) || '',
    nutrition: pickLocale(row.nutrition_en, row.nutrition_ar, locale) || '',
    isBestseller: Boolean(row.is_bestseller),
    categoryId: row.category_id || null,
  }
}

function mapStoreCard(row, locale = 'en') {
  const today = todayHoursRow(row.hours)
  const open = isOpenNow(today, row.open_status)
  const fee = egp(row.delivery_fee_amount)
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug || null,
    name: pickLocale(row.name_en, row.name_ar, locale),
    nameAr: row.name_ar || '',
    kind: storeKind(row.store_type),
    storeType: row.store_type,
    verified: Boolean(row.is_verified),
    category: storeCategory(row.store_type),
    categoryId: categoryIdOf(row.store_type),
    specialty: pickLocale(row.specialty_en, row.specialty_ar, locale),
    rating: row.rating_avg != null ? Number(row.rating_avg) : 4.8,
    reviews: row.rating_count || 0,
    eta:
      row.eta_min_minutes != null && row.eta_max_minutes != null
        ? `${row.eta_min_minutes}–${row.eta_max_minutes} min`
        : '',
    deliveryFee: fee > 0 ? `${fee} EGP delivery` : 'Free delivery',
    deliveryFeeEgp: fee,
    minOrder: egp(row.min_order_amount),
    open,
    busy: row.open_status === 'busy',
    closesAt: today && !today.closed ? formatTimeLabel(today.close) : null,
    opensAt: today && today.closed ? null : today ? formatTimeLabel(today.open) : null,
    closedBanner: !open ? 'Closed now' : null,
    tempClosed: row.open_status === 'closed',
    scheduleAllowed: true,
    pickupEnabled: true,
    cover: row.cover_url || '/photos/food.jpg',
    logo: row.logo_url || '/photos/seller1.jpg',
    offers: Array.isArray(row.offers) ? row.offers : [],
    address: row.address_line || '',
    phone: row.phone || '',
    mapImage: row.cover_url || '/photos/food-b.jpg',
    area: '',
    deliveryAreas: [],
    hours: mapHoursDisplay(row.hours),
    tag: null,
    tagTone: null,
    featured: false,
  }
}

const STORE_COLS = `
  id, slug, store_type, name_en, name_ar, specialty_en, specialty_ar,
  cover_url, logo_url, is_verified, open_status, city_id, address_line, phone,
  delivery_fee_amount, min_order_amount, eta_min_minutes, eta_max_minutes,
  hours, offers, is_active, rating_avg, rating_count, deleted_at
`.replace(/\s+/g, ' ').trim()

/**
 * @param {{ locale?: string, area?: string }} [opts]
 */
export async function listStores({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('stores')
    .select(STORE_COLS)
    .eq('is_active', true)
    .eq('is_verified', true)
    .is('deleted_at', null)
    .neq('store_type', 'kennel')
    .order('name_en', { ascending: true })
  if (error) throw new Error(error.message)
  return (data || []).map((row) => mapStoreCard(row, locale))
}

/**
 * @param {string} idOrSlug
 * @param {{ locale?: string }} [opts]
 */
export async function getStore(idOrSlug, { locale = 'en' } = {}) {
  if (!idOrSlug) return null
  const supabase = getSupabase()
  let query = supabase
    .from('stores')
    .select(STORE_COLS)
    .eq('is_active', true)
    .eq('is_verified', true)
    .is('deleted_at', null)
    .neq('store_type', 'kennel')
  query = isUuid(idOrSlug) ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug)
  const { data: row, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null

  const [{ data: cats }, { data: products }] = await Promise.all([
    supabase
      .from('product_categories')
      .select('id, store_id, slug, name_en, name_ar, sort_order, layout, is_active')
      .eq('store_id', row.id)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true }),
    supabase
      .from('products')
      .select(
        `
        id, store_id, category_id, slug, name_en, name_ar, description_en, description_ar,
        price_amount, compare_at_amount, image_url, tags, options,
        ingredients_en, ingredients_ar, nutrition_en, nutrition_ar,
        stock_unlimited, stock_qty, requires_prescription, is_available,
        is_bestseller, is_draft, sort_order
      `,
      )
      .eq('store_id', row.id)
      .eq('is_available', true)
      .eq('is_draft', false)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true }),
  ])

  const items = (products || []).map((p) => mapProduct(p, locale))
  const byCat = new Map()
  for (const item of items) {
    const list = byCat.get(item.categoryId) || []
    list.push(item)
    byCat.set(item.categoryId, list)
  }

  const activeCats = (cats || []).filter((c) => c.is_active !== false)
  const tabs = [
    { id: 'popular', label: 'Popular' },
    ...activeCats.map((c) => ({
      id: c.slug,
      label: pickLocale(c.name_en, c.name_ar, locale),
      labelAr: c.name_ar || '',
    })),
  ]

  const popular = items.filter((i) => i.isBestseller)
  const sections = [
    {
      id: 'popular',
      title: 'Popular',
      layout: 'cards',
      items: popular.length ? popular : items.slice(0, 6),
    },
    ...activeCats.map((c) => ({
      id: c.slug,
      title: pickLocale(c.name_en, c.name_ar, locale),
      titleAr: c.name_ar || '',
      layout: c.layout === 'list' ? 'rows' : 'cards',
      items: byCat.get(c.id) || [],
    })),
  ]

  return {
    ...mapStoreCard(row, locale),
    tabs,
    sections,
    products: items,
  }
}

export async function resolveStoreId(idOrSlug) {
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

export async function resolveProductId(storeId, productIdOrSlug) {
  if (!productIdOrSlug) return null
  if (isUuid(productIdOrSlug)) return productIdOrSlug
  const supabase = getSupabase()
  let q = supabase
    .from('products')
    .select('id')
    .eq('slug', productIdOrSlug)
    .is('deleted_at', null)
  if (storeId) q = q.eq('store_id', storeId)
  const { data } = await q.maybeSingle()
  return data?.id || null
}

export { isUuid, egp, pickLocale, mapProduct, formatTimeLabel }
