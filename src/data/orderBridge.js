/**
 * Shared Order Now bridge: customer app ↔ vendor panel.
 * Vendor panel data is the source of truth; myOrders + vendorLiveOrders stay in sync.
 * Live mode: place/cancel go through orders.service RPCs.
 */
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as OrdersService from '../services/orders.service.js'
import { canCustomerPost } from './adminUsers.js'
import { pushCustomerNotification } from './notifications.js'
import { addMyOrder, getMyOrder, patchMyOrder, removeMyOrder, subscribeMyOrders } from './myOrders.js'
import { getDefaultAddress, shortDisplayName, toCheckoutAddress } from './profile.js'
import { getStoreSeed, registerStoreEnhancer, SERVICE_FEE_EGP } from './stores.js'
import {
  acceptVendorOrder as acceptVendorOrderCore,
  getVendorOrder,
  getVendorSettings,
  getVendorStoreStatus,
  handVendorOrderToRider as handVendorOrderToRiderCore,
  markVendorItemUnavailable as markVendorItemUnavailableCore,
  markVendorOrderDelivered as markVendorOrderDeliveredCore,
  markVendorOrderReady as markVendorOrderReadyCore,
  playVendorOrderChime,
  pushVendorLiveOrder,
  rejectVendorOrder as rejectVendorOrderCore,
  removeVendorLiveOrder,
  subscribeVendor,
} from './vendor.js'
import {
  addCustomerPrescription,
  getNearestProductExpiry,
  getPharmacyBatches,
  getProductStockTotal,
} from './vendorPharmacy.js'

const STORE_ALIASES = {
  'vet-pharma': 'nile-pharmacy',
}

const CUSTOMER_STATUS = {
  new: { status: 'placed', statusLabel: 'Waiting for store', tab: 'active', progress: 0.12 },
  scheduled: { status: 'scheduled', statusLabel: 'Scheduled', tab: 'active', progress: 0.1 },
  preparing: { status: 'preparing', statusLabel: 'Preparing', tab: 'active', progress: 0.35 },
  ready: { status: 'ready', statusLabel: 'Ready for pickup', tab: 'active', progress: 0.55 },
  out: { status: 'on_the_way', statusLabel: 'On the way', tab: 'active', progress: 0.72 },
  delivered: { status: 'delivered', statusLabel: 'Delivered', tab: 'past', progress: 1 },
  cancelled: { status: 'cancelled', statusLabel: 'Cancelled', tab: 'past', progress: 0 },
}

function resolveStoreId(id) {
  return STORE_ALIASES[id] || id
}

function formatEtaRange(prepMin, prepMax, busy) {
  const lo = Number(prepMin) || 20
  const hi = Number(prepMax) || lo + 10
  const pad = busy ? 15 : 0
  return `${lo + pad}–${hi + pad} min`
}

function isOpenFromHours(hours = []) {
  if (!hours.length) return true
  const map = { 0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat' }
  const now = new Date()
  const day = map[now.getDay()]
  const row = hours.find((h) => h.day === day)
  if (!row || row.closed) return false
  const cur = now.getHours() * 60 + now.getMinutes()
  const [oh, om] = String(row.open || '00:00').split(':').map(Number)
  const [ch, cm] = String(row.close || '23:59').split(':').map(Number)
  const a = oh * 60 + om
  const b = ch * 60 + cm
  return cur >= a && cur < b
}

function enhanceProduct(storeId, item) {
  if (!item) return item
  let soldOut = Boolean(item.soldOut)
  let hidden = false
  if (storeId === 'nile-pharmacy') {
    const stock = getProductStockTotal(item.id)
    const expiry = getNearestProductExpiry(item.id)
    const batches = getPharmacyBatches('nile-pharmacy', { productId: item.id })
    if (stock <= 0) soldOut = true
    // Tracked batches exist but none are valid → hide (expired / empty)
    if (batches.length > 0 && !expiry) hidden = true
  }
  return { ...item, soldOut, hidden }
}

function enhanceStore(seed) {
  if (!seed) return null
  const id = resolveStoreId(seed.id)
  const base = id === seed.id ? seed : getStoreSeed(id) || seed
  let settings = null
  let status = 'open'
  try {
    settings = getVendorSettings(id)
    status = getVendorStoreStatus(id)
  } catch {
    settings = null
  }

  const tempClosed = Boolean(settings?.tempClosed)
  const hoursOpen = settings?.hours ? isOpenFromHours(settings.hours) : Boolean(base.open)
  const vendorOpen = status === 'open' || status === 'busy'
  const open = !tempClosed && vendorOpen && hoursOpen
  const busy = status === 'busy'
  const prepMin = settings?.prepMin ?? 20
  const prepMax = settings?.prepMax ?? 35
  const eta = formatEtaRange(prepMin, prepMax, busy)
  const deliveryFeeEgp = settings?.deliveryFee ?? base.deliveryFeeEgp ?? 0
  const minOrder = settings?.minOrder ?? base.minOrder ?? 0

  const sections = (base.sections || [])
    .map((section) => ({
      ...section,
      items: (section.items || [])
        .map((item) => enhanceProduct(id, item))
        .filter((item) => !item.hidden),
    }))
    .filter((section) => section.id === 'popular' || (section.items && section.items.length))

  return {
    ...base,
    id,
    name: settings?.name || base.name,
    nameAr: settings?.nameAr || base.nameAr,
    logo: settings?.logo || base.logo,
    cover: settings?.cover || base.cover,
    description: settings?.description || base.description,
    descriptionAr: settings?.descriptionAr || base.descriptionAr,
    category: settings?.category || base.category,
    address: settings?.address || base.address,
    phone: settings?.phone || base.phone,
    area: settings?.area || base.area,
    open,
    busy,
    vendorStatus: status,
    tempClosed,
    tempReason: settings?.tempReason || '',
    closedBanner: tempClosed
      ? settings?.tempReason || 'Temporarily closed'
      : !open
        ? 'Closed now'
        : '',
    deliveryFeeEgp,
    deliveryFee: deliveryFeeEgp ? `${deliveryFeeEgp} EGP delivery` : 'Free delivery',
    minOrder,
    eta,
    prepMin,
    prepMax,
    pickupEnabled: settings?.pickup !== false,
    deliveryAreas: settings?.deliveryAreas || [],
    hours: settings?.hours || base.hours || [],
    sections,
    scheduleAllowed: true,
  }
}

registerStoreEnhancer(enhanceStore)

export function getCustomerStore(id) {
  return enhanceStore(getStoreSeed(resolveStoreId(id)) || getStoreSeed(id))
}

function addressHaystack(address) {
  if (!address) return ''
  return [
    address.area,
    address.line1,
    address.line,
    address.street,
    address.detail,
    address.label,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function resolveAddressArea(address) {
  if (address?.area) return String(address.area).trim()
  const line = address?.line1 || address?.line || address?.street || ''
  return String(line).split(',')[0]?.trim() || ''
}

export function isAddressInDeliveryArea(storeId, address) {
  const store = getCustomerStore(storeId)
  if (!store) return false
  const areas = store.deliveryAreas || []
  if (!areas.length) return true
  const hay = addressHaystack(address)
  return areas.some((a) => hay.includes(String(a).toLowerCase()))
}

/** Sanity: default Maadi address is in-zone for every seeded store that lists Maadi. */
export function checkDefaultMaadiDeliveryZones() {
  const raw = getDefaultAddress()
  const address = raw ? toCheckoutAddress(raw) : null
  if (!address) return { ok: false, misses: ['no-default-address'] }
  const misses = []
  ;['paws-kitchen', 'pet-mart', 'nile-pharmacy'].forEach((id) => {
    const store = getCustomerStore(id)
    const coversMaadi = (store?.deliveryAreas || []).some((a) => /maadi/i.test(String(a)))
    if (!coversMaadi) return
    if (!isAddressInDeliveryArea(id, address)) misses.push(id)
  })
  return { ok: misses.length === 0, misses, address: address.line1 }
}

try {
  const zoneCheck = checkDefaultMaadiDeliveryZones()
  if (!zoneCheck.ok) {
    console.warn('[petze] delivery zone check failed', zoneCheck)
  }
} catch {
  /* ignore during early boot */
}

function formatPlacedAt(ms = Date.now()) {
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function orderRef(order) {
  return String(order?.number || order?.id || '').replace(/^#/, '')
}

function notifyCustomer(order, title, body, titleAr, bodyAr) {
  const id = orderRef(order)
  pushCustomerNotification({
    id: `n-order-${id}-${Date.now()}`,
    type: 'orders',
    filter: 'orders',
    title,
    titleAr: titleAr || title,
    body,
    bodyAr: bodyAr || body,
    to: `/orders/track/${id}`,
    image: order.storeLogo || '/photos/food.jpg',
  })
}

function formatClockFromMs(ms) {
  if (!ms) return ''
  return new Date(ms).toLocaleTimeString('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function customerPatchFromVendor(vendorOrder, existing = null) {
  const map = CUSTOMER_STATUS[vendorOrder.status] || CUSTOMER_STATUS.new
  const prep = vendorOrder.prepMin
  let eta = null
  const extra = {}
  if (vendorOrder.status === 'preparing' && prep) {
    eta = `Ready in ~${prep} min`
    extra.prepMin = prep
    extra.etaMinutes = prep
  }
  if (vendorOrder.status === 'ready') {
    eta =
      vendorOrder.fulfillment === 'pickup' ? 'Ready for pickup' : 'Ready — handing to rider'
  }
  if (vendorOrder.status === 'out') {
    const mins = Number(vendorOrder.rider?.etaMin) || 15
    eta = `Arriving in ~${mins} min`
    extra.etaMinutes = mins
    extra.etaAtMs =
      existing?.vendorStatus === 'out' && existing?.etaAtMs
        ? existing.etaAtMs
        : Date.now() + mins * 60 * 1000
  }
  if (vendorOrder.status === 'delivered') {
    const deliveredAtMs = vendorOrder.timeline?.delivered || Date.now()
    extra.deliveredAtMs = deliveredAtMs
    extra.deliveredAt = formatClockFromMs(deliveredAtMs)
    eta = null
  }
  if (vendorOrder.status === 'cancelled') {
    const reason = vendorOrder.rejectReason
    eta = null
    return {
      ...map,
      statusLabel:
        reason === 'timeout' ? 'Cancelled · Not accepted in time' : map.statusLabel,
      cancelReason: reason || vendorOrder.rejectReason || '',
      refundNote: reason ? 'Refund will appear on your payment method' : '',
      eta,
      rider: vendorOrder.rider || null,
      vendorStatus: vendorOrder.status,
      pharmacyStatus: vendorOrder.pharmacyStatus || null,
      items: (vendorOrder.items || []).map((item, i) => ({
        id: String(i + 1),
        productId: item.id,
        name: item.name,
        options: Array.isArray(item.options) ? item.options.join(' · ') : item.options || '',
        qty: item.qty,
        price: item.price,
        image: item.image,
        available: !item.unavailable,
        unavailableAction: item.unavailableAction || null,
      })),
      totals: {
        subtotal: vendorOrder.totals?.subtotal,
        deliveryFee: vendorOrder.totals?.delivery,
        serviceFee: vendorOrder.totals?.serviceFee,
        discount: vendorOrder.totals?.discount,
        total: vendorOrder.totals?.total,
      },
      totalEgp: vendorOrder.totals?.total,
      itemCount: vendorOrder.itemCount,
    }
  }
  return {
    ...map,
    eta,
    rider: vendorOrder.rider || null,
    vendorStatus: vendorOrder.status,
    pharmacyStatus: vendorOrder.pharmacyStatus || null,
    prepMin: prep,
    ...extra,
  }
}

export function syncCustomerOrderFromVendor(vendorOrderId) {
  const vendorOrder = getVendorOrder(vendorOrderId)
  if (!vendorOrder) return null
  const customerId = vendorOrder.customerOrderId || vendorOrder.id
  const existing = getMyOrder(customerId)
  if (!existing) return null
  const patch = customerPatchFromVendor(vendorOrder, existing)
  return patchMyOrder(customerId, patch)
}

/**
 * Checkout → shared order in myOrders + vendor live queue.
 */
export async function placeSharedOrder({
  storeId,
  cart,
  address,
  phone,
  payment,
  timing,
  scheduleLabel,
  contactless,
  riderNote,
  pet,
  promo,
  totals,
  prescriptionImage,
}) {
  if (!canCustomerPost()) return null

  if (useLiveBackend()) {
    const method =
      payment?.type === 'wallet'
        ? 'wallet'
        : payment?.type === 'card' || payment?.type === 'apple-pay'
          ? 'card'
          : 'cash'
    try {
      const result = await OrdersService.placeOrder({
        uiCart: { storeId, items: cart?.items || [], promoCode: promo?.code || cart?.promoCode },
        addressId: address?.id,
        paymentMethod: method,
        fulfillment: timing === 'pickup' ? 'pickup' : 'delivery',
        promoCode: promo?.code || cart?.promoCode || null,
        petId: pet?.id || pet?.uuid || null,
        customerNote: riderNote || null,
        scheduledFor: null,
        prescriptionImageUrl:
          typeof prescriptionImage === 'string' &&
          (prescriptionImage.startsWith('http') || prescriptionImage.startsWith('/'))
            ? prescriptionImage
            : prescriptionImage
              ? '/photos/clinic1.jpg'
              : null,
      })
      await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      await queryClient.invalidateQueries({ queryKey: ['wallet'] })
      await queryClient.invalidateQueries({ queryKey: ['store-cart'] })
      return result
    } catch (err) {
      err.placeFailed = true
      throw err
    }
  }

  const store = getCustomerStore(storeId)
  if (!store || !cart?.items?.length) return null

  const placedAtMs = Date.now()
  const seq = String(placedAtMs).slice(-5)
  const orderId = `PZ-${seq}`
  const number = orderId
  const customerName = shortDisplayName()
  const area = resolveAddressArea(address)
  const line =
    address?.line1 ||
    address?.line ||
    [address?.area, address?.street].filter(Boolean).join(', ') ||
    ''
  const requiresRx = cart.items.some((lineItem) => {
    const product = store.sections
      ?.flatMap((s) => s.items || [])
      .find((p) => p.id === lineItem.productId)
    return Boolean(product?.requiresPrescription || lineItem.requiresPrescription)
  })

  const vendorItems = cart.items.map((lineItem) => ({
    id: lineItem.productId,
    name: lineItem.name,
    nameAr: lineItem.nameAr || '',
    image: lineItem.image,
    qty: lineItem.qty,
    price: lineItem.unitPrice,
    options: lineItem.options
      ? String(lineItem.options)
          .split('·')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
    note: lineItem.note || '',
    requiresPrescription: Boolean(lineItem.requiresPrescription),
  }))

  const fulfillment = timing === 'pickup' ? 'pickup' : 'delivery'
  const status = timing === 'schedule' ? 'scheduled' : 'new'
  const pharmacyStatus = requiresRx ? 'awaiting_approval' : null

  let prescriptionId = null
  if (requiresRx) {
    const rx = addCustomerPrescription({
      storeId,
      orderId,
      orderNumber: number,
      customer: customerName,
      pet: pet || { name: 'Pet', species: 'Dog', weightKg: 0 },
      image: prescriptionImage || '',
      items: vendorItems
        .filter((i) => i.requiresPrescription)
        .map((i) => ({
          productId: i.id,
          name: i.name,
          qty: i.qty,
          requiresRx: true,
        })),
      notes: riderNote || '',
    })
    prescriptionId = rx?.id || null
  }

  const vendorOrder = pushVendorLiveOrder({
    id: orderId,
    customerOrderId: orderId,
    number,
    storeId,
    status,
    pharmacyStatus,
    requiresPrescription: requiresRx,
    prescriptionId,
    placedAtMs,
    highlight: true,
    paid: payment?.type !== 'cash',
    payment: payment?.type || 'cash',
    fulfillment,
    contactless: Boolean(contactless),
    riderNote: riderNote || '',
    customerNote: '',
    petTag: pet?.name || null,
    petEmoji: pet?.species === 'Cat' ? '🐈' : '🐕',
    deliveryFee: totals.deliveryFee,
    discount: totals.discount,
    serviceFee: totals.serviceFee,
    customer: {
      name: customerName,
      firstName: customerName,
      area,
      phone: phone || address?.phone || '',
      phoneFull: phone || address?.phone || '',
      address: [line, address?.detail].filter(Boolean).join(' · '),
      notes: riderNote || '',
    },
    items: vendorItems,
    scheduleLabel: timing === 'schedule' ? scheduleLabel : null,
  })

  const myOrder = {
    id: orderId,
    number,
    tab: 'active',
    status: status === 'scheduled' ? 'scheduled' : 'placed',
    statusLabel: status === 'scheduled' ? 'Scheduled' : 'Waiting for store',
    eta: timing === 'schedule' ? scheduleLabel : store.eta,
    progress: 0.12,
    placedAt: formatPlacedAt(placedAtMs),
    placedAtMs,
    storeId,
    storeName: store.name,
    storeLogo: store.logo,
    storeVerified: Boolean(store.verified),
    itemCount: cart.items.reduce((s, i) => s + i.qty, 0),
    totalEgp: totals.total,
    rated: false,
    paymentMethod: payment?.title || payment?.type || 'Cash',
    paymentId: payment?.id,
    contactless: Boolean(contactless),
    riderNote: riderNote || '',
    phone: phone || '',
    pet: pet || null,
    address: {
      label: address?.label || 'Home',
      line,
      detail: address?.detail || '',
      area,
    },
    rider: null,
    vendorStatus: status,
    pharmacyStatus,
    prescriptionId,
    requiresPrescription: requiresRx,
    items: cart.items.map((line, i) => ({
      id: String(i + 1),
      productId: line.productId,
      name: line.name,
      options: line.options || '',
      qty: line.qty,
      price: line.unitPrice,
      image: line.image,
      available: true,
      requiresPrescription: Boolean(line.requiresPrescription),
    })),
    totals: {
      subtotal: totals.subtotal,
      deliveryFee: totals.deliveryFee,
      serviceFee: totals.serviceFee,
      discount: totals.discount,
      total: totals.total,
    },
    promoCode: promo?.code || null,
    scheduleLabel: timing === 'schedule' ? scheduleLabel : null,
  }

  addMyOrder(myOrder)
  playVendorOrderChime()
  notifyCustomer(
    myOrder,
    'Order placed',
    `Order ${number} was sent to ${store.name}.`,
    'تم تقديم الطلب',
    `تم إرسال الطلب ${number} إلى ${store.name}.`,
  )

  return { orderId, number, eta: myOrder.eta, vendorOrder, myOrder }
}

export async function cancelCustomerOrder(orderId, reason = 'customer') {
  if (useLiveBackend()) {
    try {
      await OrdersService.cancelOrder(orderId, reason)
      await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      await queryClient.invalidateQueries({ queryKey: ['my-order', orderId] })
      await queryClient.invalidateQueries({ queryKey: ['wallet'] })
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.code || 'too_late' }
    }
  }
  const mine = getMyOrder(orderId)
  if (!mine) return null
  if (!['placed', 'scheduled'].includes(mine.status) && mine.vendorStatus !== 'new') {
    return { ok: false, error: 'too_late' }
  }
  removeVendorLiveOrder(orderId)
  patchMyOrder(orderId, {
    tab: 'past',
    status: 'cancelled',
    statusLabel: 'Cancelled',
    cancelReason: reason,
    progress: 0,
    eta: null,
  })
  notifyCustomer(
    mine,
    'Order cancelled',
    `You cancelled ${mine.number}.`,
    'تم إلغاء الطلب',
    `ألغيت الطلب ${mine.number}.`,
  )
  return { ok: true }
}

function afterVendorMutation(vendorOrder, notif) {
  if (!vendorOrder) return null
  const synced = syncCustomerOrderFromVendor(vendorOrder.id)
  if (synced && notif) {
    notifyCustomer(synced, notif.title, notif.body, notif.titleAr, notif.bodyAr)
  }
  return synced
}

export async function bridgeAcceptVendorOrder(orderId, prepMin = 15) {
  const next = await acceptVendorOrderCore(orderId, prepMin)
  if (!next || next.error) return next
  if (useLiveBackend()) {
    await queryClient.invalidateQueries({ queryKey: ['vendor-orders'] })
    await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    return next
  }
  return afterVendorMutation(next, {
    title: 'Order accepted',
    body: `${next.number} is being prepared (~${prepMin} min).`,
    titleAr: 'تم قبول الطلب',
    bodyAr: `${next.number} قيد التحضير (~${prepMin} د).`,
  })
}

export async function bridgeRejectVendorOrder(orderId, reason = 'other') {
  const next = await rejectVendorOrderCore(orderId, reason)
  if (!next) return null
  if (useLiveBackend()) {
    await queryClient.invalidateQueries({ queryKey: ['vendor-orders'] })
    await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    return next
  }
  const label =
    reason === 'timeout' ? 'Cancelled · Not accepted in time' : 'Order cancelled by store'
  return afterVendorMutation(next, {
    title: label,
    body:
      reason === 'timeout'
        ? `${next.number} was not accepted in time. Refund on the way.`
        : `${next.number} was cancelled. Refund on the way.`,
    titleAr: reason === 'timeout' ? 'ألغي · لم يُقبل في الوقت' : 'ألغى المتجر الطلب',
    bodyAr: `تم إلغاء ${next.number}. سيتم استرداد المبلغ.`,
  })
}

export async function bridgeMarkVendorOrderReady(orderId) {
  const next = await markVendorOrderReadyCore(orderId)
  if (!next) return null
  if (useLiveBackend()) {
    await queryClient.invalidateQueries({ queryKey: ['vendor-orders'] })
    await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    return next
  }
  const pickup = next.fulfillment === 'pickup'
  return afterVendorMutation(next, {
    title: pickup ? 'Ready for pickup' : 'Order ready',
    body: pickup
      ? `${next.number} is ready for pickup.`
      : `${next.number} is ready — rider on the way soon.`,
    titleAr: pickup ? 'جاهز للاستلام' : 'الطلب جاهز',
    bodyAr: `${next.number} جاهز.`,
  })
}

export async function bridgeHandVendorOrderToRider(orderId) {
  const next = await handVendorOrderToRiderCore(orderId)
  if (!next) return null
  if (useLiveBackend()) {
    await queryClient.invalidateQueries({ queryKey: ['vendor-orders'] })
    await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    return next
  }
  if (next.status === 'delivered') {
    return afterVendorMutation(next, {
      title: 'Order delivered',
      body: `${next.number} was picked up. Enjoy!`,
      titleAr: 'تم التسليم',
      bodyAr: `تم استلام ${next.number}.`,
    })
  }
  return afterVendorMutation(next, {
    title: 'On the way',
    body: `${next.rider?.name || 'Your rider'} is heading to you with ${next.number}.`,
    titleAr: 'في الطريق',
    bodyAr: `${next.number} في الطريق إليك.`,
  })
}

export async function bridgeMarkVendorOrderDelivered(orderId) {
  const next = await markVendorOrderDeliveredCore(orderId)
  if (!next) return null
  if (useLiveBackend()) {
    await queryClient.invalidateQueries({ queryKey: ['vendor-orders'] })
    await queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    return next
  }
  return afterVendorMutation(next, {
    title: 'Order delivered',
    body: `${next.number} was delivered. Rate your order!`,
    titleAr: 'تم التوصيل',
    bodyAr: `تم توصيل ${next.number}. قيّم طلبك!`,
  })
}

export function bridgeMarkVendorItemUnavailable(orderId, itemId, action = 'refund') {
  const next = markVendorItemUnavailableCore(orderId, itemId, action)
  if (!next) return null
  return afterVendorMutation(next, {
    title: action === 'refund' ? 'Item refunded' : 'Item replaced',
    body: `An item on ${next.number} was marked unavailable (${action}).`,
    titleAr: action === 'refund' ? 'تم استرداد صنف' : 'تم استبدال صنف',
    bodyAr: `صنف في ${next.number} غير متاح (${action}).`,
  })
}

export { SERVICE_FEE_EGP, subscribeMyOrders, subscribeVendor, CUSTOMER_STATUS }
