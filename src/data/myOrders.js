import { DEMO_STORAGE_KEYS, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as OrdersService from '../services/orders.service.js'

export const myOrdersQueryKey = ['my-orders']
export const myOrderQueryKey = (id) => ['my-order', id]

export async function fetchMyOrders(locale = 'en') {
  if (!useLiveBackend()) return getMyOrders()
  return OrdersService.listMyOrders({ locale })
}

export async function fetchMyOrder(id, locale = 'en') {
  if (!useLiveBackend()) return getMyOrder(id)
  const detail = await OrdersService.getOrderDetail(id, { locale })
  if (detail) return detail
  return OrdersService.getMyOrder(id, { locale })
}

export async function cancelMyOrder(id, reason) {
  if (!useLiveBackend()) {
    const mine = getMyOrder(id)
    if (!mine) return null
    if (!['placed', 'scheduled'].includes(mine.status)) {
      return { ok: false, error: 'too_late' }
    }
    patchMyOrder(id, {
      tab: 'past',
      status: 'cancelled',
      statusLabel: 'Cancelled',
      cancelReason: reason,
      progress: 0,
      eta: null,
    })
    return { ok: true }
  }
  await OrdersService.cancelOrder(id, reason)
  await queryClient.invalidateQueries({ queryKey: myOrdersQueryKey })
  await queryClient.invalidateQueries({ queryKey: myOrderQueryKey(id) })
  return { ok: true }
}

const listeners = new Set()

const seedOrders = [
  {
    id: 'ord-204',
    number: '#PZ-20418',
    tab: 'active',
    status: 'on_the_way',
    statusLabel: 'On the way',
    etaMinutes: 12,
    etaKind: 'arriving',
    progress: 0.68,
    placedAtMs: new Date(new Date().getFullYear(), 10, 2, 21, 20).getTime(),
    placedAt: '2 Nov, 9:20 PM',
    storeId: 'paws-kitchen',
    storeName: 'Paws Kitchen',
    storeLogo: '/photos/seller1.jpg',
    storeVerified: true,
    itemCount: 2,
    totalEgp: 410,
    rated: false,
    paymentMethod: 'Cash on delivery',
    address: {
      label: 'Home',
      line: 'Maadi, St. 9',
      detail: 'Building 12, Apt 4',
    },
    rider: {
      name: 'Mahmoud',
      rating: 4.9,
      vehicle: 'Scooter',
      plate: 'ABC 123',
      photo: '/photos/vet-ahmed.jpg',
    },
    items: [
      {
        id: '1',
        productId: 'pk-chicken',
        name: 'Chicken & rice bowl',
        options: 'Regular · No onion',
        qty: 1,
        price: 180,
        image: '/photos/food.jpg',
        available: true,
      },
      {
        id: '2',
        productId: 'pk-beef',
        name: 'Beef stew pack',
        options: 'Large',
        qty: 1,
        price: 210,
        image: '/photos/food-b.jpg',
        available: true,
      },
    ],
    totals: {
      subtotal: 390,
      deliveryFee: 15,
      serviceFee: 5,
      discount: 0,
      total: 410,
    },
  },
  {
    id: 'ord-preparing',
    number: '#PZ-20455',
    tab: 'active',
    status: 'preparing',
    statusLabel: 'Preparing',
    etaMinutes: 20,
    etaKind: 'ready',
    progress: 0.35,
    placedAtMs: Date.now() - 2 * 3600000,
    placedAt: 'Today, 3:10 PM',
    storeId: 'pet-mart',
    storeName: 'Pet Mart Maadi',
    storeLogo: '/photos/seller2.jpg',
    storeVerified: true,
    itemCount: 3,
    totalEgp: 540,
    rated: false,
    paymentMethod: 'Card ···· 4242',
    address: {
      label: 'Home',
      line: 'Maadi, St. 9',
      detail: 'Building 12, Apt 4',
    },
    rider: null,
    items: [
      {
        id: '1',
        productId: 'pm-rc',
        name: 'Royal Canin 2kg',
        options: null,
        qty: 1,
        price: 320,
        image: '/photos/food-c.jpg',
        available: true,
      },
      {
        id: '2',
        productId: 'pm-treats',
        name: 'Dental treats',
        options: 'Chicken',
        qty: 2,
        price: 95,
        image: '/photos/food-d.jpg',
        available: true,
      },
      {
        id: '3',
        productId: 'pm-bowl',
        name: 'Steel bowl',
        options: 'Medium',
        qty: 1,
        price: 30,
        image: '/photos/food.jpg',
        available: false,
      },
    ],
    totals: {
      subtotal: 510,
      deliveryFee: 20,
      serviceFee: 10,
      discount: 0,
      total: 540,
    },
  },
  {
    id: 'ord-delivered',
    number: '#PZ-20390',
    tab: 'past',
    status: 'delivered',
    statusLabel: 'Delivered',
    eta: null,
    progress: 1,
    placedAtMs: new Date(new Date().getFullYear(), 10, 2, 21, 41).getTime(),
    placedAt: '2 Nov, 9:41 PM',
    storeId: 'paws-kitchen',
    storeName: 'Paws Kitchen',
    storeLogo: '/photos/seller1.jpg',
    storeVerified: true,
    itemCount: 6,
    totalEgp: 540,
    rated: false,
    rating: null,
    paymentMethod: 'Cash on delivery',
    address: {
      label: 'Home',
      line: 'Maadi, St. 9',
      detail: 'Building 12, Apt 4',
    },
    rider: {
      name: 'Mahmoud',
      rating: 4.9,
      vehicle: 'Scooter',
      plate: 'ABC 123',
      photo: '/photos/vet-ahmed.jpg',
    },
    items: [
      {
        id: '1',
        productId: 'pk-chicken',
        name: 'Chicken & rice bowl',
        options: 'Regular',
        qty: 2,
        price: 180,
        image: '/photos/food.jpg',
        available: true,
      },
      {
        id: '2',
        productId: 'pk-beef',
        name: 'Beef stew pack',
        options: null,
        qty: 1,
        price: 180,
        image: '/photos/food-b.jpg',
        available: true,
      },
      {
        id: '3',
        productId: 'pk-treat',
        name: 'Pumpkin biscuits',
        options: null,
        qty: 1,
        price: 0,
        image: '/photos/food-c.jpg',
        available: true,
      },
      {
        id: '4',
        productId: 'pk-water',
        name: 'Fresh water top-up',
        options: null,
        qty: 1,
        price: 0,
        image: '/photos/food-d.jpg',
        available: true,
      },
      {
        id: '5',
        productId: 'pk-napkin',
        name: 'Napkins',
        options: null,
        qty: 1,
        price: 0,
        image: '/photos/food.jpg',
        available: true,
      },
      {
        id: '6',
        productId: 'pk-sauce',
        name: 'Extra gravy',
        options: null,
        qty: 1,
        price: 0,
        image: '/photos/food-b.jpg',
        available: true,
      },
    ],
    totals: {
      subtotal: 510,
      deliveryFee: 20,
      serviceFee: 10,
      discount: 0,
      total: 540,
    },
  },
  {
    id: 'ord-rated',
    number: '#PZ-20310',
    tab: 'past',
    status: 'delivered',
    statusLabel: 'Delivered',
    eta: null,
    progress: 1,
    placedAtMs: new Date(new Date().getFullYear(), 9, 28, 19, 15).getTime(),
    placedAt: '28 Oct, 7:15 PM',
    storeId: 'bark-bites',
    storeName: 'Bark Bites',
    storeLogo: '/photos/seller3.jpg',
    storeVerified: true,
    itemCount: 2,
    totalEgp: 265,
    rated: true,
    rating: { stars: 5, comment: 'Fresh and well packed. Luna loved it.' },
    paymentMethod: 'Petze Wallet',
    address: {
      label: 'Home',
      line: 'Maadi, St. 9',
      detail: 'Building 12, Apt 4',
    },
    rider: {
      name: 'Sara',
      rating: 4.8,
      vehicle: 'Scooter',
      plate: 'XYZ 88',
      photo: '/photos/seller4.jpg',
    },
    items: [
      {
        id: '1',
        productId: 'bb-mix',
        name: 'Salmon mix',
        options: '500g',
        qty: 1,
        price: 190,
        image: '/photos/food-d.jpg',
        available: true,
      },
      {
        id: '2',
        productId: 'bb-chew',
        name: 'Yak chew',
        options: null,
        qty: 1,
        price: 60,
        image: '/photos/food-b.jpg',
        available: true,
      },
    ],
    totals: {
      subtotal: 250,
      deliveryFee: 10,
      serviceFee: 5,
      discount: 0,
      total: 265,
    },
  },
  {
    id: 'ord-cancelled',
    number: '#PZ-20288',
    tab: 'past',
    status: 'cancelled',
    statusLabel: 'Cancelled',
    eta: null,
    progress: 0,
    placedAtMs: new Date(new Date().getFullYear(), 9, 20, 13, 2).getTime(),
    placedAt: '20 Oct, 1:02 PM',
    storeId: 'pet-mart',
    storeName: 'Pet Mart Maadi',
    storeLogo: '/photos/seller2.jpg',
    storeVerified: true,
    itemCount: 1,
    totalEgp: 320,
    rated: false,
    paymentMethod: 'Card ···· 4242',
    address: {
      label: 'Home',
      line: 'Maadi, St. 9',
      detail: 'Building 12, Apt 4',
    },
    rider: null,
    items: [
      {
        id: '1',
        productId: 'pm-rc',
        name: 'Royal Canin 2kg',
        options: null,
        qty: 1,
        price: 320,
        image: '/photos/food-c.jpg',
        available: true,
      },
    ],
    totals: {
      subtotal: 320,
      deliveryFee: 0,
      serviceFee: 0,
      discount: 0,
      total: 320,
    },
  },
  {
    id: 'ord-refunded',
    number: '#PZ-20201',
    tab: 'past',
    status: 'refunded',
    statusLabel: 'Refunded',
    eta: null,
    progress: 0,
    placedAtMs: new Date(new Date().getFullYear(), 9, 12, 18, 40).getTime(),
    placedAt: '12 Oct, 6:40 PM',
    storeId: 'vet-pharma',
    storeName: 'Vet Pharma Plus',
    storeLogo: '/photos/seller3.jpg',
    storeVerified: false,
    itemCount: 2,
    totalEgp: 180,
    rated: false,
    paymentMethod: 'Card ···· 4242',
    address: {
      label: 'Home',
      line: 'Maadi, St. 9',
      detail: 'Building 12, Apt 4',
    },
    rider: null,
    items: [
      {
        id: '1',
        productId: 'vp-flea',
        name: 'Flea treatment',
        options: 'Dogs 10–20kg',
        qty: 1,
        price: 140,
        image: '/photos/food.jpg',
        available: true,
      },
      {
        id: '2',
        productId: 'vp-wipe',
        name: 'Ear wipes',
        options: null,
        qty: 1,
        price: 40,
        image: '/photos/food-d.jpg',
        available: false,
      },
    ],
    totals: {
      subtotal: 180,
      deliveryFee: 0,
      serviceFee: 0,
      discount: 0,
      total: 180,
    },
  },
]

let orders = loadDemo(DEMO_STORAGE_KEYS.myOrders, seedOrders)

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.myOrders, orders)
}

function emit() {
  listeners.forEach((listener) => listener())
}

function notify() {
  persist()
  emit()
}

export function subscribeMyOrders(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const EMPTY_ORDERS = []

export function getMyOrders() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(myOrdersQueryKey) || EMPTY_ORDERS
  }
  return orders
}

function normalizeOrderId(id) {
  return String(id || '').replace(/^#/, '')
}

export function getMyOrder(id) {
  const raw = normalizeOrderId(id)
  const list = getMyOrders()
  return (
    list.find(
      (item) =>
        item.id === id ||
        normalizeOrderId(item.id) === raw ||
        normalizeOrderId(item.number) === raw,
    ) ||
    (useLiveBackend() ? queryClient.getQueryData(myOrderQueryKey(id)) : null) ||
    null
  )
}

registerDemoReload(DEMO_STORAGE_KEYS.myOrders, (data) => {
  if (!Array.isArray(data)) return
  orders = data
  emit()
})

export function getActiveOrders() {
  return getMyOrders().filter((item) => item.tab === 'active')
}

export function getPastOrders() {
  return getMyOrders().filter((item) => item.tab === 'past')
}

export function rateMyOrder(id, rating) {
  const found = getMyOrder(id)
  orders = orders.map((item) =>
    item.id === id ? { ...item, rated: true, rating } : item,
  )
  notify()
  if (found?.storeId) {
    import('./vendor.js').then((v) => {
      v.pushCustomerVendorReview?.({
        storeId: found.storeId,
        orderNumber: String(found.number || '').replace(/^#/, ''),
        rating: typeof rating === 'object' ? rating.store || rating.stars || 5 : rating,
        text: typeof rating === 'object' ? rating.comment || '' : '',
        tags: typeof rating === 'object' ? rating.tags || [] : [],
        petTag: found.pet?.name || null,
        author: 'You',
      })
    })
  }
  return getMyOrder(id)
}

export function patchMyOrder(id, patch) {
  orders = orders.map((item) => (item.id === id ? { ...item, ...patch } : item))
  notify()
  return getMyOrder(id)
}

export function addMyOrder(order) {
  orders = [order, ...orders.filter((o) => o.id !== order.id)]
  notify()
  return order
}

export function removeMyOrder(id) {
  const before = orders.length
  orders = orders.filter((o) => o.id !== id)
  if (orders.length !== before) notify()
  return before !== orders.length
}

export const orderHelpTopics = [
  { id: 'missing', label: 'Missing item' },
  { id: 'wrong', label: 'Wrong item' },
  { id: 'damaged', label: 'Damaged' },
  { id: 'refund', label: 'Refund request' },
]

export function buildReorderCart(order) {
  const available = []
  const unavailable = []
  order.items.forEach((item) => {
    if (item.available === false) {
      unavailable.push(item)
      return
    }
    available.push({
      key: `${item.productId || item.id}-${item.options || 'plain'}`,
      productId: item.productId || item.id,
      name: item.name,
      image: item.image,
      options: item.options || '',
      note: '',
      qty: item.qty,
      unitPrice: item.price,
    })
  })
  return {
    storeId: available.length ? order.storeId : null,
    promoCode: null,
    items: available,
    unavailable,
  }
}
