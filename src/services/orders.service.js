/**
 * Phase 4c — Orders (live Supabase). place_order RPC only — never insert orders.
 */
import { getSupabase } from '../lib/supabase.js'
import { syncCart } from './cart.service.js'
import { egp, pickLocale } from './stores.service.js'

const CUSTOMER_STATUS = {
  new: 'placed',
  scheduled: 'scheduled',
  preparing: 'preparing',
  ready: 'ready',
  out: 'on_the_way',
  delivered: 'delivered',
  cancelled: 'cancelled',
}

const STATUS_LABEL = {
  placed: 'Order placed',
  scheduled: 'Scheduled',
  preparing: 'Preparing',
  ready: 'Ready',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

const PLACE_ERROR_MAP = [
  [/cart is empty/i, 'cart_empty'],
  [/store is closed/i, 'store_closed'],
  [/store is not available/i, 'store_unavailable'],
  [/out of delivery zone/i, 'out_of_zone'],
  [/below store minimum/i, 'below_minimum'],
  [/insufficient stock/i, 'out_of_stock'],
  [/product unavailable/i, 'out_of_stock'],
  [/invalid promo|promo /i, 'promo_invalid'],
  [/insufficient wallet/i, 'insufficient_wallet'],
  [/delivery address required|invalid delivery address/i, 'address_invalid'],
  [/kennel stores/i, 'store_unavailable'],
  [/not authenticated/i, 'not_authenticated'],
]

function mapPlaceError(message) {
  const msg = String(message || '')
  for (const [re, code] of PLACE_ERROR_MAP) {
    if (re.test(msg)) return { code, message: msg }
  }
  return { code: 'place_failed', message: msg || 'place_failed' }
}

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

function formatOptions(options) {
  if (!options || typeof options !== 'object') return ''
  return Object.values(options).filter(Boolean).join(' · ')
}

function paymentLabel(method) {
  if (method === 'wallet') return 'Petze Wallet'
  if (method === 'card') return 'Card'
  return 'Cash on delivery'
}

function mapAddressLine(addr) {
  if (!addr) return { label: '', line: '', detail: '', area: '' }
  const parts = [addr.street, addr.building, addr.floor && `Fl ${addr.floor}`, addr.apartment]
    .filter(Boolean)
    .join(', ')
  return {
    label: addr.label || 'Address',
    line: parts,
    detail: addr.landmark || '',
    area: addr.area || '',
  }
}

function mapOrder(row, { store, items, history, tracking, locale = 'en' } = {}) {
  const status = CUSTOMER_STATUS[row.status] || row.status
  const active = ['placed', 'scheduled', 'preparing', 'ready', 'on_the_way'].includes(status)
  const totals = {
    subtotal: egp(row.subtotal_amount),
    deliveryFee: egp(row.delivery_fee_amount),
    serviceFee: egp(row.service_fee_amount),
    discount: egp(row.discount_amount),
    total: egp(row.total_amount),
  }
  const delivery = row.delivery_address || {}
  return {
    id: row.id,
    number: row.number ? `#${row.number}` : '',
    tab: active ? 'active' : 'past',
    status,
    statusLabel: STATUS_LABEL[status] || status,
    eta: tracking?.eta_minutes != null ? `${tracking.eta_minutes} min` : store?.eta || '',
    etaMinutes: tracking?.eta_minutes ?? null,
    etaKind: status === 'ready' ? 'ready' : 'arriving',
    etaAtMs: null,
    prepMin: row.prep_minutes || null,
    progress: status === 'delivered' ? 1 : status === 'cancelled' ? 0 : 0.35,
    placedAt: row.placed_at
      ? new Date(row.placed_at).toLocaleString('en-EG')
      : '',
    placedAtMs: row.placed_at ? new Date(row.placed_at).getTime() : Date.now(),
    storeId: store?.slug || row.store_id,
    storeUuid: row.store_id,
    storeName: store ? pickLocale(store.name_en, store.name_ar, locale) : 'Store',
    storeLogo: store?.logo_url || '/photos/seller1.jpg',
    storeVerified: Boolean(store?.is_verified),
    itemCount: (items || []).reduce((s, i) => s + i.qty, 0),
    totalEgp: totals.total,
    rated: false,
    rating: null,
    paymentMethod: paymentLabel(row.payment_method),
    paymentMethodKey: row.payment_method,
    address: mapAddressLine({
      ...delivery,
      area: delivery.area || '',
    }),
    contactless: false,
    riderNote: '',
    phone: delivery.phone || '',
    pet: null,
    rider: tracking?.rider_name
      ? {
          name: tracking.rider_name,
          rating: null,
          vehicle: '',
          plate: '',
          photo: '/photos/avatar.jpg',
        }
      : null,
    vendorStatus: row.status,
    pharmacyStatus: null,
    prescriptionId: row.prescription_id || null,
    requiresPrescription: Boolean(row.requires_prescription),
    cancelReason: row.reject_reason || null,
    refundNote: null,
    deliveredAt: row.delivered_at
      ? new Date(row.delivered_at).toLocaleString('en-EG')
      : null,
    deliveredAtMs: row.delivered_at ? new Date(row.delivered_at).getTime() : null,
    promoCode: row.promo_code || null,
    scheduleLabel: row.scheduled_for
      ? new Date(row.scheduled_for).toLocaleString('en-EG')
      : null,
    issueLabel: null,
    items: (items || []).map((item) => ({
      id: item.id,
      productId: item.product_id,
      name: pickLocale(item.name_en, item.name_ar, locale),
      options: formatOptions(item.options),
      qty: item.qty,
      price: egp(item.unit_price_amount),
      image: item.image_url || '/photos/food.jpg',
      available: !item.is_unavailable,
      requiresPrescription: false,
    })),
    totals,
    history: (history || []).map((h) => ({
      id: h.id,
      from: h.from_status,
      to: h.to_status,
      note: h.note || '',
      at: h.created_at,
      atMs: new Date(h.created_at).getTime(),
    })),
    live: true,
  }
}

const ORDER_COLS = `
  id, number, store_id, customer_id, status, fulfillment, payment_method,
  address_id, delivery_address, pet_id, prescription_id, requires_prescription,
  promo_id, promo_code, subtotal_amount, delivery_fee_amount, discount_amount,
  service_fee_amount, total_amount, currency, customer_note, reject_reason,
  prep_minutes, scheduled_for, placed_at, accepted_at, ready_at, out_at,
  delivered_at, cancelled_at, created_at, updated_at
`.replace(/\s+/g, ' ').trim()

export async function listMyOrders({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLS)
    .eq('customer_id', ownerId)
    .is('deleted_at', null)
    .order('placed_at', { ascending: false })
  if (error) throw new Error(error.message)
  const rows = data || []
  if (!rows.length) return []

  const storeIds = [...new Set(rows.map((r) => r.store_id))]
  const orderIds = rows.map((r) => r.id)
  const [{ data: stores }, { data: items }] = await Promise.all([
    supabase
      .from('stores')
      .select('id, slug, name_en, name_ar, logo_url, is_verified, eta_min_minutes, eta_max_minutes')
      .in('id', storeIds),
    supabase
      .from('order_items')
      .select(
        'id, order_id, product_id, name_en, name_ar, qty, unit_price_amount, options, is_unavailable',
      )
      .in('order_id', orderIds),
  ])
  const storeMap = new Map((stores || []).map((s) => [s.id, s]))
  const itemsByOrder = new Map()
  for (const item of items || []) {
    const list = itemsByOrder.get(item.order_id) || []
    list.push(item)
    itemsByOrder.set(item.order_id, list)
  }

  // hydrate product images
  const productIds = [...new Set((items || []).map((i) => i.product_id).filter(Boolean))]
  const { data: products } = productIds.length
    ? await supabase.from('products').select('id, image_url').in('id', productIds)
    : { data: [] }
  const imageMap = new Map((products || []).map((p) => [p.id, p.image_url]))
  for (const item of items || []) {
    item.image_url = imageMap.get(item.product_id) || null
  }

  return rows.map((row) =>
    mapOrder(row, {
      store: storeMap.get(row.store_id),
      items: itemsByOrder.get(row.id) || [],
      locale,
    }),
  )
}

export async function getMyOrder(idOrNumber, { locale = 'en' } = {}) {
  const list = await listMyOrders({ locale })
  const needle = String(idOrNumber || '').replace(/^#/, '')
  return (
    list.find(
      (o) =>
        o.id === idOrNumber ||
        o.number === idOrNumber ||
        o.number.replace(/^#/, '') === needle,
    ) || null
  )
}

export async function getOrderDetail(id, { locale = 'en' } = {}) {
  const supabase = getSupabase()
  await requireUserId()
  const { data: row, error } = await supabase
    .from('orders')
    .select(ORDER_COLS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null

  const [{ data: store }, { data: items }, { data: history }, { data: tracking }] =
    await Promise.all([
      supabase
        .from('stores')
        .select(
          'id, slug, name_en, name_ar, logo_url, is_verified, eta_min_minutes, eta_max_minutes',
        )
        .eq('id', row.store_id)
        .maybeSingle(),
      supabase
        .from('order_items')
        .select(
          'id, order_id, product_id, name_en, name_ar, qty, unit_price_amount, options, is_unavailable',
        )
        .eq('order_id', row.id),
      supabase
        .from('order_status_history')
        .select('id, from_status, to_status, note, created_at')
        .eq('order_id', row.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('delivery_tracking')
        .select('rider_name, rider_phone, status_note, eta_minutes, updated_at')
        .eq('order_id', row.id)
        .maybeSingle(),
    ])

  const productIds = [...new Set((items || []).map((i) => i.product_id).filter(Boolean))]
  const { data: products } = productIds.length
    ? await supabase.from('products').select('id, image_url').in('id', productIds)
    : { data: [] }
  const imageMap = new Map((products || []).map((p) => [p.id, p.image_url]))
  for (const item of items || []) {
    item.image_url = imageMap.get(item.product_id) || null
  }

  return mapOrder(row, {
    store,
    items: items || [],
    history: history || [],
    tracking,
    locale,
  })
}

/**
 * Sync UI cart → DB, then place_order RPC.
 */
export async function placeOrder({
  uiCart,
  addressId,
  paymentMethod = 'cash',
  fulfillment = 'delivery',
  promoCode = null,
  petId = null,
  customerNote = null,
  scheduledFor = null,
  prescriptionImageUrl = null,
  locale = 'en',
} = {}) {
  const supabase = getSupabase()
  await requireUserId()

  if (uiCart) {
    await syncCart({
      ...uiCart,
      promoCode: promoCode || uiCart.promoCode || null,
    })
  }

  let method = paymentMethod
  if (method === 'apple-pay') method = 'card'

  const { data: orderId, error } = await supabase.rpc('place_order', {
    p_address_id: addressId || null,
    p_fulfillment: fulfillment,
    p_payment_method: method,
    p_promo_code: promoCode || null,
    p_pet_id: petId || null,
    p_customer_note: customerNote || null,
    p_scheduled_for: scheduledFor || null,
  })

  if (error) {
    const mapped = mapPlaceError(error.message)
    const err = new Error(mapped.message)
    err.code = mapped.code
    throw err
  }

  if (prescriptionImageUrl && orderId) {
    try {
      await submitPrescription({
        orderId,
        imageUrls: [prescriptionImageUrl],
        petId,
      })
    } catch (rxErr) {
      // Order already placed — surface Rx attach failure separately
      console.warn('[petze] submit_prescription failed', rxErr)
    }
  }

  const order = await getOrderDetail(orderId, { locale })
  return {
    orderId,
    number: order?.number || orderId,
    eta: order?.eta || '',
    totals: order?.totals || null,
    order,
  }
}

/** Create + attach prescription via submit_prescription RPC (no direct inserts). */
export async function submitPrescription({
  orderId,
  imageUrls = [],
  imageUrl = null,
  petId = null,
  notes = null,
}) {
  const supabase = getSupabase()
  await requireUserId()
  const urls = (Array.isArray(imageUrls) ? imageUrls : [])
    .concat(imageUrl ? [imageUrl] : [])
    .filter(Boolean)
  const { data, error } = await supabase.rpc('submit_prescription', {
    p_order_id: orderId,
    p_image_urls: urls,
    p_pet_id: petId || null,
    p_notes: notes || null,
  })
  if (error) throw new Error(error.message)
  return data?.prescription_id || data?.id || null
}

/** @deprecated use submitPrescription */
export async function createAndAttachPrescription(args) {
  return submitPrescription(args)
}

export async function cancelOrder(orderId, note = 'Cancelled by customer') {
  const supabase = getSupabase()
  await requireUserId()
  const { data, error } = await supabase.rpc('transition_order_status', {
    p_order_id: orderId,
    p_to_status: 'cancelled',
    p_note: note || 'Cancelled by customer',
  })
  if (error) {
    const err = new Error(error.message)
    err.code = /not allowed/i.test(error.message) ? 'too_late' : 'cancel_failed'
    throw err
  }
  return data
}

export async function listAddresses() {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const { data, error } = await supabase
    .from('addresses')
    .select(
      `
      id, label, street, building, floor, apartment, landmark, phone,
      is_default, out_of_zone, city_id, map_image_url,
      cities ( name_en, name_ar, slug )
    `,
    )
    .eq('profile_id', ownerId)
    .is('deleted_at', null)
    .order('is_default', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((a) => {
    const area = a.cities?.name_en || ''
    const line1 = [a.street, a.building].filter(Boolean).join(', ')
    const detail = [a.floor && `Floor ${a.floor}`, a.apartment, a.landmark]
      .filter(Boolean)
      .join(' · ')
    return {
      id: a.id,
      label: a.label || 'Address',
      area,
      street: a.street || '',
      building: a.building || '',
      line1,
      line: line1,
      detail,
      mapImage: a.map_image_url || '/photos/food-b.jpg',
      phone: a.phone || '',
      outOfZone: Boolean(a.out_of_zone),
      isDefault: Boolean(a.is_default),
    }
  })
}

export async function getWallet() {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const { data: wallet, error } = await supabase
    .from('wallets')
    .select('id, balance_amount, currency')
    .eq('profile_id', ownerId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!wallet) {
    return { balance: 0, currency: 'EGP', transactions: [] }
  }
  const { data: txs } = await supabase
    .from('wallet_transactions')
    .select('id, tx_type, amount, title_en, title_ar, created_at')
    .eq('wallet_id', wallet.id)
    .order('created_at', { ascending: false })
    .limit(20)
  return {
    balance: egp(wallet.balance_amount),
    currency: wallet.currency || 'EGP',
    transactions: (txs || []).map((t) => ({
      id: t.id,
      type: t.tx_type,
      title: t.title_en || t.tx_type,
      amount: egp(t.amount),
      date: t.created_at,
      dateLabel: new Date(t.created_at).toLocaleDateString('en-EG'),
    })),
  }
}

export function getCheckoutPaymentMethods(walletBalance = 0) {
  return [
    {
      id: 'cash',
      type: 'cash',
      title: 'Cash on delivery',
      subtitle: 'Pay when your order arrives',
    },
    {
      id: 'wallet',
      type: 'wallet',
      title: 'Petze Wallet',
      subtitle: `Balance ${walletBalance} EGP`,
      balance: walletBalance,
    },
    {
      id: 'card',
      type: 'card',
      title: 'Card',
      subtitle: 'Pay by card',
    },
  ]
}

export { CUSTOMER_STATUS, mapPlaceError }
