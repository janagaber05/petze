/**
 * Phase 4g — Vendor panel core (live Supabase).
 * Scoped to stores the user is a member of. Order status ONLY via transition_order_status.
 */
import { getSupabase } from '../lib/supabase.js'
import { isUuid, pickLocale } from './providers.service.js'
import { replyToReview } from './reviews.service.js'

function egp(piastres) {
  return Math.round(Number(piastres || 0) / 100)
}

function toPiastres(egpAmount) {
  return Math.round(Number(egpAmount || 0) * 100)
}

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

export async function resolveStoreId(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('stores')
    .select('id')
    .eq('slug', idOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.id || null
}

export async function assertMember(storeId) {
  const uuid = await resolveStoreId(storeId)
  if (!uuid) throw new Error('store_not_found')
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase
    .from('store_members')
    .select('id, member_role')
    .eq('store_id', uuid)
    .eq('profile_id', uid)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('not_a_store_member')
  return { storeId: uuid, role: data.member_role, uid }
}

function storeTypeToVendorType(storeType) {
  if (storeType === 'pet_kitchen') return 'kitchen'
  if (storeType === 'pharmacy') return 'pharmacy'
  if (storeType === 'kennel') return 'kennel'
  return 'store'
}

function mapStoreCard(row, locale = 'en') {
  const vendorType = storeTypeToVendorType(row.store_type)
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug,
    name: pickLocale(row.name_en, row.name_ar, locale),
    nameAr: row.name_ar || '',
    logo: row.logo_url || '/photos/food.jpg',
    cover: row.cover_url || row.logo_url || '/photos/food.jpg',
    type: row.store_type,
    vendorType,
    kind: vendorType,
    category:
      vendorType === 'kitchen'
        ? 'Pet Kitchen'
        : vendorType === 'pharmacy'
          ? 'Pharmacy'
          : vendorType === 'kennel'
            ? 'Kennel'
            : 'Pet Store',
    verified: Boolean(row.is_verified),
    openStatus: row.open_status || 'open',
    rating: Number(row.rating_avg) || 0,
    reviews: row.rating_count || 0,
    deliveryFee: egp(row.delivery_fee_amount),
    minOrder: egp(row.min_order_amount),
    address: row.address_line || '',
    phone: row.phone || '',
    hours: Array.isArray(row.hours) ? row.hours : [],
    isActive: row.is_active !== false,
    live: true,
  }
}

export async function listMyStores({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data: members, error } = await supabase
    .from('store_members')
    .select('store_id, member_role')
    .eq('profile_id', uid)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  const ids = (members || []).map((m) => m.store_id)
  if (!ids.length) return []
  const { data: stores, error: se } = await supabase
    .from('stores')
    .select(
      `
      id, slug, store_type, name_en, name_ar, logo_url, cover_url, is_verified,
      open_status, rating_avg, rating_count, delivery_fee_amount, min_order_amount,
      address_line, phone, hours, is_active
    `,
    )
    .in('id', ids)
    .is('deleted_at', null)
  if (se) throw new Error(se.message)
  const roleBy = new Map((members || []).map((m) => [m.store_id, m.member_role]))
  return (stores || []).map((row) => ({
    ...mapStoreCard(row, locale),
    memberRole: roleBy.get(row.id) || 'staff',
  }))
}

export async function getMyStore(idOrSlug, { locale = 'en' } = {}) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('stores')
    .select(
      `
      id, slug, store_type, name_en, name_ar, logo_url, cover_url, is_verified,
      open_status, rating_avg, rating_count, delivery_fee_amount, min_order_amount,
      address_line, phone, hours, is_active, owner_id
    `,
    )
    .eq('id', storeId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return mapStoreCard(data, locale)
}

/** Dashboard KPIs for today — revenue from delivered only. */
export async function getDashboardKpis(idOrSlug) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const start = new Date()
  start.setHours(0, 0, 0, 0)

  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, status, total_amount, created_at, delivered_at')
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .gte('created_at', start.toISOString())
  if (error) throw new Error(error.message)

  const list = orders || []
  const delivered = list.filter((o) => o.status === 'delivered')
  const pending = list.filter((o) =>
    ['new', 'scheduled', 'preparing', 'ready', 'out'].includes(o.status),
  )
  const { data: store } = await supabase
    .from('stores')
    .select('rating_avg, rating_count')
    .eq('id', storeId)
    .maybeSingle()

  return {
    sales: delivered.reduce((s, o) => s + egp(o.total_amount), 0),
    salesChange: 0,
    orders: list.length,
    ordersChange: 0,
    pending: pending.length,
    prepMin: 15,
    prepChange: 0,
    rating: Number(store?.rating_avg) || 0,
    ratingChange: 0,
    revenueDelivered: delivered.reduce((s, o) => s + egp(o.total_amount), 0),
    deliveredCount: delivered.length,
  }
}

function mapVendorOrder(row, items = [], customer = null, rx = null) {
  const status = row.status === 'new' ? 'new' : row.status
  const requiresRx = Boolean(row.requires_prescription)
  let pharmacyStatus = null
  if (requiresRx) {
    if (rx?.status === 'approved') pharmacyStatus = 'approved'
    else if (rx?.status === 'rejected') pharmacyStatus = 'rejected'
    else pharmacyStatus = 'awaiting_approval'
  }
  return {
    id: row.id,
    number: row.number || String(row.id).slice(0, 8),
    storeId: row.store_id,
    status,
    requiresPrescription: requiresRx,
    prescriptionId: row.prescription_id || null,
    pharmacyStatus,
    placedAtMs: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    promisedAtMs: row.scheduled_for ? new Date(row.scheduled_for).getTime() : null,
    customer: customer
      ? {
          firstName: customer.display_name || customer.first_name || 'Customer',
          name: customer.display_name || customer.first_name || 'Customer',
          area: row.area_label || '',
          phone: row.phone || '',
          phoneFull: row.phone || '',
          address: row.address_line || '',
          notes: row.customer_note || '',
        }
      : {
          firstName: 'Customer',
          name: 'Customer',
          area: row.area_label || '',
          phone: row.phone || '',
          address: row.address_line || '',
          notes: row.customer_note || '',
        },
    fulfillment: row.fulfillment || 'delivery',
    payment: row.payment_method || 'cash',
    paid: ['card', 'wallet'].includes(row.payment_method),
    items: items.map((it) => ({
      id: it.id,
      productId: it.product_id,
      name: it.name_en || it.name_snapshot || 'Item',
      nameAr: it.name_ar || '',
      image: it.image_url || '/photos/food.jpg',
      qty: it.qty || 1,
      price: egp(it.unit_price_amount),
      options: formatOptions(it.options),
    })),
    itemCount: items.reduce((s, it) => s + (it.qty || 1), 0),
    totals: {
      subtotal: egp(row.subtotal_amount),
      delivery: egp(row.delivery_fee_amount),
      discount: egp(row.discount_amount),
      total: egp(row.total_amount),
    },
    total: egp(row.total_amount),
    deliveryFee: egp(row.delivery_fee_amount),
    rejectReason: row.reject_reason || null,
    timeline: {
      placed: row.created_at ? new Date(row.created_at).getTime() : null,
      accepted: row.accepted_at ? new Date(row.accepted_at).getTime() : null,
      preparing: row.accepted_at ? new Date(row.accepted_at).getTime() : null,
      ready: row.ready_at ? new Date(row.ready_at).getTime() : null,
      out: row.out_at ? new Date(row.out_at).getTime() : null,
      delivered: row.delivered_at ? new Date(row.delivered_at).getTime() : null,
      cancelled: row.cancelled_at ? new Date(row.cancelled_at).getTime() : null,
    },
    highlight: status === 'new',
    live: true,
  }
}

function formatOptions(options) {
  if (!options || typeof options !== 'object') return []
  return Object.entries(options).map(([k, v]) => `${k}: ${v}`)
}

export async function listOrders(idOrSlug, { tab, query, date, limit = 80 } = {}) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  let q = supabase
    .from('orders')
    .select(
      `
      id, number, store_id, customer_id, status, fulfillment, payment_method,
      address_line, area_label, phone, customer_note, reject_reason,
      subtotal_amount, delivery_fee_amount, discount_amount, total_amount,
      scheduled_for, accepted_at, ready_at, out_at, delivered_at, cancelled_at, created_at,
      prescription_id, requires_prescription
    `,
    )
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (tab === 'live') q = q.in('status', ['new', 'preparing', 'ready', 'out'])
  else if (tab === 'scheduled') q = q.eq('status', 'scheduled')
  else if (tab === 'completed') q = q.eq('status', 'delivered')
  else if (tab === 'cancelled') q = q.eq('status', 'cancelled')

  if (date === 'today') {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    q = q.gte('created_at', start.toISOString())
  }

  const { data, error } = await q
  if (error) throw new Error(error.message)
  const rows = data || []
  if (!rows.length) return []

  const ids = rows.map((r) => r.id)
  const { data: items } = await supabase
    .from('order_items')
    .select(
      'id, order_id, product_id, name_en, name_ar, name_snapshot, image_url, qty, unit_price_amount, options',
    )
    .in('order_id', ids)
    .is('deleted_at', null)

  const itemsBy = new Map()
  for (const it of items || []) {
    const list = itemsBy.get(it.order_id) || []
    list.push(it)
    itemsBy.set(it.order_id, list)
  }

  const customerIds = [...new Set(rows.map((r) => r.customer_id).filter(Boolean))]
  let customers = new Map()
  if (customerIds.length) {
    const { data: pubs } = await supabase
      .from('profiles_public_v')
      .select('id, display_name, first_name, avatar_url')
      .in('id', customerIds)
    customers = new Map((pubs || []).map((p) => [p.id, p]))
  }

  const rxIds = [...new Set(rows.map((r) => r.prescription_id).filter(Boolean))]
  let rxBy = new Map()
  if (rxIds.length) {
    const { data: rxs } = await supabase
      .from('prescriptions')
      .select('id, status')
      .in('id', rxIds)
      .is('deleted_at', null)
    rxBy = new Map((rxs || []).map((r) => [r.id, r]))
  }

  let mapped = rows.map((row) =>
    mapVendorOrder(
      row,
      itemsBy.get(row.id) || [],
      customers.get(row.customer_id),
      row.prescription_id ? rxBy.get(row.prescription_id) : null,
    ),
  )
  // UI storeId stays as the requested slug/id for filtering parity
  mapped = mapped.map((o) => ({ ...o, storeId: idOrSlug }))

  if (query) {
    const qq = String(query).trim().toLowerCase()
    mapped = mapped.filter(
      (o) =>
        o.number.toLowerCase().includes(qq) ||
        o.id.toLowerCase().includes(qq) ||
        (o.customer?.name || '').toLowerCase().includes(qq),
    )
  }
  return mapped
}

export async function getOrder(orderId) {
  const supabase = getSupabase()
  await requireUserId()
  const { data: row, error } = await supabase
    .from('orders')
    .select(
      `
      id, number, store_id, customer_id, status, fulfillment, payment_method,
      address_line, area_label, phone, customer_note, reject_reason,
      subtotal_amount, delivery_fee_amount, discount_amount, total_amount,
      scheduled_for, accepted_at, ready_at, out_at, delivered_at, cancelled_at, created_at,
      prescription_id, requires_prescription
    `,
    )
    .eq('id', orderId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null
  await assertMember(row.store_id)

  const { data: items } = await supabase
    .from('order_items')
    .select(
      'id, order_id, product_id, name_en, name_ar, name_snapshot, image_url, qty, unit_price_amount, options',
    )
    .eq('order_id', orderId)
    .is('deleted_at', null)

  let customer = null
  if (row.customer_id) {
    const { data } = await supabase
      .from('profiles_public_v')
      .select('id, display_name, first_name, avatar_url')
      .eq('id', row.customer_id)
      .maybeSingle()
    customer = data
  }
  let rx = null
  if (row.prescription_id) {
    const { data } = await supabase
      .from('prescriptions')
      .select('id, status')
      .eq('id', row.prescription_id)
      .maybeSingle()
    rx = data
  }
  return mapVendorOrder(row, items || [], customer, rx)
}

async function transition(orderId, toStatus, note = null) {
  const supabase = getSupabase()
  await requireUserId()
  // Membership enforced by RPC / RLS via store on order
  const { data, error } = await supabase.rpc('transition_order_status', {
    p_order_id: orderId,
    p_to_status: toStatus,
    p_note: note,
  })
  if (error) throw new Error(error.message)
  return getOrder(data?.id || orderId)
}

export async function acceptOrder(orderId, _prepMin = 15) {
  return transition(orderId, 'preparing')
}

export async function rejectOrder(orderId, reason = 'other') {
  return transition(orderId, 'cancelled', reason || 'rejected')
}

export async function markReady(orderId) {
  return transition(orderId, 'ready')
}

export async function markOut(orderId) {
  return transition(orderId, 'out')
}

export async function markDelivered(orderId) {
  return transition(orderId, 'delivered')
}

function draftOptionsToDb(optionGroups = []) {
  if (!Array.isArray(optionGroups) || !optionGroups.length) return {}
  return {
    groups: optionGroups.map((g) => ({
      key: g.key || g.id || 'option',
      required: Boolean(g.required),
      choices: (g.choices || g.options || []).map((c) => ({
        key: c.key || c.id,
        label: c.label || c.key || c.id,
        price_delta_amount: toPiastres(c.priceDelta ?? c.price_delta ?? 0),
      })),
    })),
  }
}

function mapProductRow(row, locale = 'en') {
  const groups = row.options?.groups || []
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug,
    categoryId: row.category_id,
    name: pickLocale(row.name_en, row.name_ar, locale),
    nameAr: row.name_ar || '',
    description: pickLocale(row.description_en, row.description_ar, locale),
    descriptionAr: row.description_ar || '',
    price: egp(row.price_amount),
    oldPrice: row.compare_at_amount != null ? egp(row.compare_at_amount) : null,
    image: row.image_url || '/photos/food.jpg',
    images: row.image_url ? [row.image_url] : ['/photos/food.jpg'],
    tags: Array.isArray(row.tags) ? row.tags : [],
    available: Boolean(row.is_available) && !row.is_draft,
    soldOut: !row.is_available || (!row.stock_unlimited && Number(row.stock_qty || 0) <= 0),
    bestseller: Boolean(row.is_bestseller),
    draft: Boolean(row.is_draft),
    stockQty: row.stock_unlimited ? null : Number(row.stock_qty || 0),
    stockUnlimited: Boolean(row.stock_unlimited),
    lowStockAt: Number(row.low_stock_threshold || 0),
    optionGroups: groups.map((g) => ({
      key: g.key,
      required: Boolean(g.required),
      choices: (g.choices || []).map((c) => ({
        id: c.key,
        key: c.key,
        label: c.label || c.key,
        priceDelta: egp(c.price_delta_amount),
      })),
    })),
    live: true,
  }
}

export async function listCategories(idOrSlug) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('product_categories')
    .select('id, slug, name_en, name_ar, sort_order, layout, is_active')
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return (data || []).map((c) => ({
    id: c.slug || c.id,
    uuid: c.id,
    label: c.name_en,
    labelAr: c.name_ar || '',
    layout: c.layout || 'list',
    active: c.is_active !== false,
  }))
}

export async function createCategory(idOrSlug, { label, labelAr, slug } = {}) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const s =
    slug ||
    String(label || 'category')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  const { data, error } = await supabase
    .from('product_categories')
    .insert({
      store_id: storeId,
      slug: s,
      name_en: label || s,
      name_ar: labelAr || null,
      sort_order: 99,
      layout: 'list',
      is_active: true,
    })
    .select('id, slug, name_en, name_ar')
    .single()
  if (error) throw new Error(error.message)
  return { id: data.slug || data.id, uuid: data.id, label: data.name_en, labelAr: data.name_ar }
}

export async function listProducts(idOrSlug, { locale = 'en' } = {}) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('products')
    .select(
      `
      id, store_id, category_id, slug, name_en, name_ar, description_en, description_ar,
      price_amount, compare_at_amount, image_url, tags, options,
      stock_qty, stock_unlimited, low_stock_threshold, is_available, is_bestseller, is_draft
    `,
    )
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return (data || []).map((row) => mapProductRow(row, locale))
}

async function resolveCategoryUuid(storeId, categoryIdOrSlug) {
  if (!categoryIdOrSlug) return null
  if (isUuid(categoryIdOrSlug)) return categoryIdOrSlug
  const supabase = getSupabase()
  const { data } = await supabase
    .from('product_categories')
    .select('id')
    .eq('store_id', storeId)
    .eq('slug', categoryIdOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  return data?.id || null
}

export async function saveProduct(idOrSlug, productId, draft, { publish = true } = {}) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const categoryId = await resolveCategoryUuid(storeId, draft.categoryId)
  const photos = (draft.photos || []).filter(Boolean)
  const price = Number(draft.price) || 0
  const sale =
    draft.salePrice === '' || draft.salePrice == null ? null : Number(draft.salePrice)
  const customerPrice = sale != null && sale > 0 && sale < price ? sale : price
  const compareAt = sale != null && sale > 0 && sale < price ? price : null

  const payload = {
    store_id: storeId,
    category_id: categoryId,
    name_en: draft.name || 'Untitled',
    name_ar: draft.nameAr || null,
    description_en: draft.description || null,
    description_ar: draft.descriptionAr || null,
    price_amount: toPiastres(customerPrice),
    compare_at_amount: compareAt != null ? toPiastres(compareAt) : null,
    image_url: photos[0] || draft.image || '/photos/food.jpg',
    tags: draft.tags || [],
    options: draftOptionsToDb(draft.optionGroups),
    stock_unlimited: Boolean(draft.stockUnlimited),
    stock_qty: draft.stockUnlimited ? 0 : Number(draft.stockQty) || 0,
    low_stock_threshold: Number(draft.lowStockAt) || 0,
    is_available: Boolean(draft.available ?? true) && publish,
    is_bestseller: Boolean(draft.bestseller),
    is_draft: !publish,
    pet_type: draft.petType || null,
  }

  const isNew = !productId || productId === 'new'
  if (isNew) {
    const slugBase = String(draft.name || 'product')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    payload.slug = `${slugBase}-${Date.now().toString(36).slice(-4)}`
    const { data, error } = await supabase
      .from('products')
      .insert(payload)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapProductRow(data)
  }

  let uuid = productId
  if (!isUuid(productId)) {
    const { data: found } = await supabase
      .from('products')
      .select('id')
      .eq('store_id', storeId)
      .eq('slug', productId)
      .is('deleted_at', null)
      .maybeSingle()
    uuid = found?.id
  }
  if (!uuid) throw new Error('product_not_found')

  const { data, error } = await supabase
    .from('products')
    .update(payload)
    .eq('id', uuid)
    .eq('store_id', storeId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapProductRow(data)
}

export async function setProductStock(idOrSlug, productId, qty) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  let uuid = productId
  if (!isUuid(productId)) {
    const { data: found } = await supabase
      .from('products')
      .select('id')
      .eq('store_id', storeId)
      .eq('slug', productId)
      .maybeSingle()
    uuid = found?.id
  }
  const { data, error } = await supabase
    .from('products')
    .update({ stock_qty: Number(qty) || 0, stock_unlimited: false })
    .eq('id', uuid)
    .eq('store_id', storeId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapProductRow(data)
}

export async function setProductAvailable(idOrSlug, productId, available) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  let uuid = productId
  if (!isUuid(productId)) {
    const { data: found } = await supabase
      .from('products')
      .select('id')
      .eq('store_id', storeId)
      .eq('slug', productId)
      .maybeSingle()
    uuid = found?.id
  }
  const { error } = await supabase
    .from('products')
    .update({ is_available: Boolean(available) })
    .eq('id', uuid)
    .eq('store_id', storeId)
  if (error) throw new Error(error.message)
  return true
}

export async function listPromotions(idOrSlug) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('promotions')
    .select('*')
    .eq('store_id', storeId)
    .eq('scope', 'store')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((p) => {
    const startDate = p.starts_at ? String(p.starts_at).slice(0, 10) : ''
    const endDate = p.ends_at ? String(p.ends_at).slice(0, 10) : ''
    const today = new Date().toISOString().slice(0, 10)
    let status = 'active'
    if (endDate && endDate < today) status = 'ended'
    else if (startDate && startDate > today) status = 'scheduled'
    const title = p.name_en || p.offer_label_en || p.code
    const titleAr = p.name_ar || p.offer_label_ar || ''
    return {
      id: p.id,
      storeId: idOrSlug,
      code: p.code,
      title,
      titleAr,
      label: title,
      labelAr: titleAr,
      offerLabel: p.offer_label_en || title,
      offerLabelAr: p.offer_label_ar || titleAr,
      type: p.discount_type,
      value: p.discount_type === 'percent' ? Number(p.discount_value) : egp(p.discount_value),
      minOrder: egp(p.min_order_amount),
      enabled: Boolean(p.is_enabled),
      startsAt: p.starts_at,
      endsAt: p.ends_at,
      startDate,
      endDate,
      usageCount: Number(p.used_count) || 0,
      usageLimit: Number(p.usage_limit) || 0,
      status,
      buyQty: p.buy_qty || 2,
      getQty: p.get_qty || 1,
      appliesTo: p.applies_to || 'all',
      categories: [],
      products: [],
      newCustomersOnly: Boolean(p.new_customers_only),
      live: true,
    }
  })
}

export async function savePromotion(idOrSlug, draft) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const isPercent = draft.type === 'percent'
  const start =
    draft.startsAt ||
    (draft.startDate ? `${draft.startDate}T00:00:00.000Z` : new Date().toISOString())
  const end =
    draft.endsAt || (draft.endDate ? `${draft.endDate}T23:59:59.000Z` : null)
  const title = draft.title || draft.label || draft.offerLabel || draft.code
  const titleAr = draft.titleAr || draft.labelAr || draft.offerLabelAr || null
  const payload = {
    scope: 'store',
    store_id: storeId,
    code: String(draft.code || '').trim().toUpperCase(),
    name_en: title,
    name_ar: titleAr,
    offer_label_en: draft.offerLabel || title,
    offer_label_ar: draft.offerLabelAr || titleAr,
    discount_type: draft.type || 'percent',
    discount_value: isPercent
      ? Number(draft.value) || 0
      : toPiastres(draft.value),
    min_order_amount: toPiastres(draft.minOrder || 0),
    is_enabled: draft.enabled !== false,
    starts_at: start,
    ends_at: end,
    is_public: false,
  }
  if (draft.id && isUuid(draft.id)) {
    const { data, error } = await supabase
      .from('promotions')
      .update(payload)
      .eq('id', draft.id)
      .eq('store_id', storeId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return data
  }
  const { data, error } = await supabase.from('promotions').insert(payload).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export async function togglePromotion(promoId, enabled) {
  const supabase = getSupabase()
  await requireUserId()
  const { data: promo, error: ge } = await supabase
    .from('promotions')
    .select('id, store_id')
    .eq('id', promoId)
    .maybeSingle()
  if (ge) throw new Error(ge.message)
  if (!promo) throw new Error('promo_not_found')
  await assertMember(promo.store_id)
  const { error } = await supabase
    .from('promotions')
    .update({ is_enabled: Boolean(enabled) })
    .eq('id', promoId)
  if (error) throw new Error(error.message)
  return true
}

export async function listStoreReviews(idOrSlug) {
  const { storeId } = await assertMember(idOrSlug)
  const { listReviewsFor } = await import('./reviews.service.js')
  const rows = await listReviewsFor('store', storeId)
  return rows.map((r) => ({
    ...r,
    storeId: idOrSlug,
    author: r.name,
    petTag: r.pet || null,
    orderNumber: r.orderId ? String(r.orderId).slice(0, 8) : '',
    reply: r.reply || null,
  }))
}

export async function getReviewsSummary(idOrSlug) {
  const reviews = await listStoreReviews(idOrSlug)
  const bars = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: reviews.filter((r) => r.rating === stars).length,
  }))
  const total = reviews.length
  const average =
    total === 0 ? 0 : reviews.reduce((s, r) => s + (r.rating || 0), 0) / total
  return { average, total, bars }
}

export async function getStoreSettings(idOrSlug) {
  const store = await getMyStore(idOrSlug)
  if (!store) return null
  const team = await listTeam(idOrSlug)
  return {
    logo: store.logo,
    cover: store.cover,
    name: store.name,
    nameAr: store.nameAr,
    description: '',
    descriptionAr: '',
    category: store.category,
    phone: store.phone,
    whatsapp: store.phone,
    address: store.address,
    area: '',
    hours: store.hours?.length
      ? store.hours
      : ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'].map((day) => ({
          day,
          open: '10:00',
          close: '22:00',
          closed: false,
        })),
    deliveryFee: store.deliveryFee,
    minOrder: store.minOrder,
    selfDelivery: true,
    deliveryAreas: [],
    team: team.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role === 'owner' ? 'Owner' : m.role === 'manager' ? 'Manager' : 'Staff',
      phone: '',
      profileId: m.profileId,
    })),
    notifications: { orderSound: true, emailSummary: true, lowStock: true },
    autoAccept: false,
    documents: [],
    verified: store.verified,
    openStatus: store.openStatus,
    live: true,
  }
}

export async function replyStoreReview(reviewId, text) {
  return replyToReview(reviewId, text)
}

export async function listPayouts(idOrSlug) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('payouts')
    .select('*')
    .eq('store_id', storeId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((p) => ({
    id: p.id,
    status:
      p.status === 'requested'
        ? 'scheduled'
        : p.status === 'paid' || p.status === 'completed'
          ? 'paid'
          : p.status === 'vendor_owes'
            ? 'processing'
            : 'processing',
    adminStatus: p.status,
    date: p.created_at
      ? new Date(p.created_at).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '',
    period: p.period_label || `${p.period_start} → ${p.period_end}`,
    periodLabel: p.period_label || `${p.period_start} → ${p.period_end}`,
    periodStart: p.period_start,
    periodEnd: p.period_end,
    orders: p.orders_count,
    ordersCount: p.orders_count,
    gross: egp(p.gross_amount),
    commission: egp(p.commission_amount),
    refunds: egp(p.refunds_amount),
    net: egp(p.net_amount),
    onlineGross: egp(p.online_gross),
    cashGross: egp(p.cash_gross),
    cashCommissionOwed: egp(p.cash_commission_owed),
    breakdown: {
      subtotal: egp(p.gross_amount) - egp(p.refunds_amount),
      deliveryFees: 0,
      commissionPct: 12,
      refunds: egp(p.refunds_amount),
      net: egp(p.net_amount),
      onlineGross: egp(p.online_gross),
      cashGross: egp(p.cash_gross),
      cashCommissionOwed: egp(p.cash_commission_owed),
    },
    live: true,
  }))
}

export async function requestPayout(idOrSlug, periodStart, periodEnd) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('request_payout', {
    p_store_id: storeId,
    p_period_start: periodStart,
    p_period_end: periodEnd,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function getPayoutSummary(idOrSlug) {
  const payouts = await listPayouts(idOrSlug)
  const latest = payouts[0]
  const paid = payouts.filter((p) => p.status === 'paid')
  return {
    available: payouts
      .filter((p) => p.status === 'scheduled' || p.adminStatus === 'requested')
      .reduce((s, p) => s + (p.net || 0), latest?.net || 0),
    nextPayout: latest?.periodEnd || '—',
    bankMasked: '•••• ****',
    monthEarnings: paid.reduce((s, p) => s + (p.gross || 0), 0) || latest?.gross || 0,
    commission: paid.reduce((s, p) => s + (p.commission || 0), 0) || latest?.commission || 0,
    refunds: paid.reduce((s, p) => s + (p.refunds || 0), 0) || latest?.refunds || 0,
    pending: payouts
      .filter((p) => p.status === 'scheduled' || p.adminStatus === 'requested')
      .reduce((s, p) => s + p.net, 0),
    cashCommissionOwed: latest?.cashCommissionOwed || 0,
    onlineGross: latest?.onlineGross || 0,
    payouts,
  }
}

export async function updateStoreSettings(idOrSlug, patch = {}) {
  const { storeId, role } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const row = {}
  if (patch.name != null) row.name_en = patch.name
  if (patch.nameAr != null) row.name_ar = patch.nameAr
  if (patch.phone != null) row.phone = patch.phone
  if (patch.address != null) row.address_line = patch.address
  if (patch.deliveryFee != null) row.delivery_fee_amount = toPiastres(patch.deliveryFee)
  if (patch.minOrder != null) row.min_order_amount = toPiastres(patch.minOrder)
  if (patch.hours != null) row.hours = patch.hours
  if (patch.openStatus != null) row.open_status = patch.openStatus
  if (patch.logo != null) row.logo_url = patch.logo
  if (patch.cover != null) row.cover_url = patch.cover

  if (Object.keys(row).length) {
    const { error } = await supabase.from('stores').update(row).eq('id', storeId)
    if (error) throw new Error(error.message)
  }

  // Kennel vendors: keep kennels row in sync (is_verified stays staff-only).
  const store = await getMyStore(idOrSlug)
  if (store?.vendorType === 'kennel') {
    const { updateKennelProfile } = await import('./vendorKennel.service.js')
    await updateKennelProfile(idOrSlug, {
      name: patch.name,
      nameAr: patch.nameAr,
      phone: patch.phone,
      whatsapp: patch.whatsapp || patch.phone,
      address: patch.address,
      about: patch.description,
      aboutAr: patch.descriptionAr,
      cover: patch.cover,
      logo: patch.logo,
    })
  }

  return store
}

export async function setStoreOpenStatus(idOrSlug, status) {
  return updateStoreSettings(idOrSlug, { openStatus: status })
}

export async function listTeam(idOrSlug) {
  const { storeId } = await assertMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('store_members')
    .select('id, profile_id, member_role, created_at')
    .eq('store_id', storeId)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  const ids = (data || []).map((m) => m.profile_id)
  const { data: pubs } = await supabase
    .from('profiles_public_v')
    .select('id, display_name, first_name, avatar_url')
    .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
  const byId = new Map((pubs || []).map((p) => [p.id, p]))
  return (data || []).map((m) => ({
    id: m.id,
    profileId: m.profile_id,
    role: m.member_role,
    name: byId.get(m.profile_id)?.display_name || byId.get(m.profile_id)?.first_name || 'Member',
    avatar: byId.get(m.profile_id)?.avatar_url || '/photos/avatar.jpg',
  }))
}

export async function addTeamMember(idOrSlug, profileId, role = 'staff') {
  const { storeId, role: myRole } = await assertMember(idOrSlug)
  if (!['owner', 'manager'].includes(myRole)) throw new Error('owner_manager_only')
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('store_members')
    .insert({ store_id: storeId, profile_id: profileId, member_role: role })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function removeTeamMember(idOrSlug, memberRowId) {
  const { storeId, role: myRole } = await assertMember(idOrSlug)
  if (!['owner', 'manager'].includes(myRole)) throw new Error('owner_manager_only')
  const supabase = getSupabase()
  const { error } = await supabase
    .from('store_members')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', memberRowId)
    .eq('store_id', storeId)
  if (error) throw new Error(error.message)
  return true
}
