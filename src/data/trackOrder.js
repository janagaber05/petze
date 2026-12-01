import { getMyOrder } from './myOrders.js'

export const trackSteps = [
  { id: 'placed', label: 'Order placed' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'on_the_way', label: 'On the way' },
  { id: 'delivered', label: 'Delivered' },
]

export const cancelReasons = [
  { id: 'changed-mind', label: 'Changed my mind' },
  { id: 'wrong-address', label: 'Wrong address' },
  { id: 'too-long', label: 'Taking too long' },
  { id: 'other', label: 'Something else' },
]

export const helpTopics = [
  { id: 'missing', label: 'Missing item' },
  { id: 'wrong', label: 'Wrong item' },
  { id: 'late', label: 'Late order' },
  { id: 'support', label: 'Talk to support' },
]

export const storeRatingChips = ['Fresh', 'Well packed', 'Pet loved it']

const demoOrder = {
  id: 'ord-204',
  number: '#PZ-20418',
  storeId: 'paws-kitchen',
  storeName: 'Paws Kitchen',
  storeLogo: '/photos/seller1.jpg',
  storeVerified: true,
  status: 'on_the_way',
  etaMinutes: 12,
  etaClock: '9:42 PM',
  deliveredAt: '9:41 PM',
  delayed: false,
  delayedEta: '9:50 PM',
  contactless: true,
  address: {
    label: 'Home',
    line: 'Maadi, St. 9',
    detail: 'Building 12, Apt 4',
  },
  riderNote: 'Ring the bell, dog at home',
  paymentMethod: 'Cash on delivery',
  rider: {
    name: 'Mahmoud',
    rating: 4.9,
    vehicle: 'Scooter',
    plate: 'ABC 123',
    photo: '/photos/vet-ahmed.jpg',
  },
  items: [
    { id: '1', name: 'Chicken & rice bowl', qty: 1, price: 180 },
    { id: '2', name: 'Beef stew pack', qty: 1, price: 210 },
  ],
  totals: {
    subtotal: 390,
    deliveryFee: 15,
    serviceFee: 5,
    discount: 0,
    total: 410,
  },
  map: {
    // Maadi, Cairo — store near St. 9 → home a few blocks east
    center: [29.9602, 31.2738],
    zoom: 15,
    store: { lat: 29.9618, lng: 31.2688 },
    home: { lat: 29.9584, lng: 31.2792 },
    route: [
      [29.9618, 31.2688],
      [29.9626, 31.2712],
      [29.9612, 31.2736],
      [29.9598, 31.2764],
      [29.9584, 31.2792],
    ],
  },
}

/** Status timeline for the live demo (ms after mount). */
export const statusTimeline = [
  { status: 'placed', at: 0, etaMinutes: 28, etaClock: '10:05 PM' },
  { status: 'preparing', at: 4500, etaMinutes: 22, etaClock: '9:58 PM' },
  { status: 'on_the_way', at: 10000, etaMinutes: 12, etaClock: '9:42 PM' },
  { status: 'delayed', at: 16000, etaMinutes: 18, etaClock: '9:50 PM', delayed: true },
  { status: 'on_the_way', at: 21000, etaMinutes: 8, etaClock: '9:48 PM', delayed: false },
  { status: 'delivered', at: 28000, etaMinutes: 0, etaClock: '9:41 PM' },
]

export function formatTrackClock(ms, locale = 'en') {
  if (!ms) return ''
  return new Date(ms).toLocaleTimeString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function fromMyOrder(mine) {
  if (!mine) return null
  const statusMap = {
    placed: 'placed',
    scheduled: 'placed',
    preparing: 'preparing',
    ready: 'preparing',
    on_the_way: 'on_the_way',
    delivered: 'delivered',
    cancelled: 'cancelled',
  }
  const status = statusMap[mine.status] || mine.status || 'placed'
  const etaMatch = String(mine.eta || '').match(/(\d+)/)
  const prepMin = Number(mine.prepMin) || (etaMatch ? Number(etaMatch[1]) : 15)
  const riderMins = Number(mine.rider?.etaMin) || Number(mine.etaMinutes) || 15
  const etaMinutes =
    status === 'preparing' || status === 'placed'
      ? prepMin
      : status === 'on_the_way'
        ? riderMins
        : 0
  const etaAtMs =
    mine.etaAtMs ||
    (status === 'on_the_way' ? Date.now() + etaMinutes * 60 * 1000 : null)
  const deliveredAtMs = mine.deliveredAtMs || null
  const deliveredAt =
    mine.deliveredAt ||
    (deliveredAtMs ? formatTrackClock(deliveredAtMs) : '') ||
    ''
  return {
    ...demoOrder,
    id: mine.id,
    number: mine.number,
    storeId: mine.storeId,
    storeName: mine.storeName,
    storeLogo: mine.storeLogo,
    storeVerified: mine.storeVerified,
    status,
    customerStatus: mine.status,
    statusLabel: mine.statusLabel,
    etaMinutes,
    etaAtMs,
    etaClock: etaAtMs ? formatTrackClock(etaAtMs) : '',
    deliveredAt,
    deliveredAtMs,
    delayed: false,
    contactless: Boolean(mine.contactless),
    address: mine.address,
    riderNote: mine.riderNote || '',
    paymentMethod: mine.paymentMethod,
    rider: mine.rider,
    items: (mine.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      qty: item.qty,
      price: item.price,
      available: item.available !== false,
    })),
    totals: {
      subtotal: mine.totals?.subtotal,
      deliveryFee: mine.totals?.deliveryFee,
      serviceFee: mine.totals?.serviceFee,
      discount: mine.totals?.discount,
      total: mine.totals?.total ?? mine.totalEgp,
    },
    pharmacyStatus: mine.pharmacyStatus,
    cancelReason: mine.cancelReason,
    refundNote: mine.refundNote,
    live: true,
  }
}

export function getTrackOrder(orderId) {
  const live = fromMyOrder(getMyOrder(orderId))
  if (live) return live

  if (!orderId || orderId === demoOrder.id) {
    return { ...demoOrder }
  }

  if (orderId === 'ord-delivered') {
    return {
      ...demoOrder,
      id: orderId,
      status: 'delivered',
      etaMinutes: 0,
      delayed: false,
    }
  }

  if (orderId === 'ord-preparing') {
    return {
      ...demoOrder,
      id: orderId,
      number: '#PZ-20455',
      storeId: 'pet-mart',
      storeName: 'Pet Mart Maadi',
      storeLogo: '/photos/seller2.jpg',
      status: 'preparing',
      etaMinutes: 20,
      etaClock: '3:30 PM',
      delayed: false,
    }
  }

  const digits = String(orderId).replace(/\D/g, '').slice(-5)

  return {
    ...demoOrder,
    id: orderId,
    number: `#PZ-${digits || '10001'}`,
    status: 'placed',
    etaMinutes: 28,
    etaClock: '10:05 PM',
    delayed: false,
  }
}

export function statusCopy(order, status = order.status) {
  if (status === 'placed') {
    return {
      title: 'Waiting for the store to accept',
      pill: 'Confirming order',
      etaLabel: `${order.etaMinutes} min`,
    }
  }
  if (status === 'preparing') {
    return {
      title: `${order.storeName} is preparing your order`,
      pill: `Ready in ${order.etaMinutes} min`,
      etaLabel: `${order.etaMinutes} min`,
    }
  }
  if (status === 'on_the_way') {
    return {
      title: 'Your order is on the way',
      pill: `Arriving in ${order.etaMinutes} min`,
      etaLabel: `${order.etaMinutes} min`,
    }
  }
  if (status === 'delivered') {
    const when = order.deliveredAt || ''
    return {
      title: when ? `Delivered at ${when}` : 'Delivered',
      pill: 'Delivered',
      etaLabel: 'Done',
    }
  }
  return {
    title: 'Tracking your order',
    pill: 'Updating…',
    etaLabel: `${order.etaMinutes} min`,
  }
}

export function stepIndex(status) {
  const index = trackSteps.findIndex((step) => step.id === status)
  return index < 0 ? 0 : index
}
