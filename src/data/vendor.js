import {
  DEMO_STORAGE_KEYS,
  cloneDemo,
  loadDemo,
  registerDemoReload,
  saveDemo,
} from './demoPersist.js'
import { seedVendorStoreReviews, syncVendorReviewReply } from './reviews.js'
import { getStore } from './stores.js'
import { buildPharmacyOrders } from './vendorPharmacyOrders.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as VendorService from '../services/vendor.service.js'

const listeners = new Set()

export const vendorOrdersQueryKey = (storeId, params = {}) => ['vendor-orders', storeId, params]
export const vendorOrderQueryKey = (id) => ['vendor-order', id]
export const vendorKpisQueryKey = (storeId) => ['vendor-kpis', storeId]
export const vendorStoresQueryKey = ['vendor-my-stores']
export const vendorPromosQueryKey = (storeId) => ['vendor-promos', storeId]
export const vendorReviewsQueryKey = (storeId) => ['vendor-reviews', storeId]
export const vendorPayoutsQueryKey = (storeId) => ['vendor-payouts', storeId]
export const vendorSettingsQueryKey = (storeId) => ['vendor-settings', storeId]

export async function fetchVendorStores() {
  if (!useLiveBackend()) return null
  const stores = await VendorService.listMyStores()
  queryClient.setQueryData(vendorStoresQueryKey, stores)
  return stores
}

export async function fetchVendorOrders(storeId, params = {}) {
  if (!useLiveBackend()) return getVendorOrders(storeId, params)
  const list = await VendorService.listOrders(storeId, params)
  queryClient.setQueryData(vendorOrdersQueryKey(storeId, params), list)
  // also seed common live tab cache when fetching all/live
  if (!params.tab || params.tab === 'live') {
    queryClient.setQueryData(vendorOrdersQueryKey(storeId, { tab: 'live' }), list)
  }
  list.forEach((o) => queryClient.setQueryData(vendorOrderQueryKey(o.id), o))
  return list
}

export async function fetchVendorOrder(orderId) {
  if (!useLiveBackend()) return getVendorOrder(orderId)
  const order = await VendorService.getOrder(orderId)
  if (order) queryClient.setQueryData(vendorOrderQueryKey(orderId), order)
  return order
}

export async function fetchVendorKpis(storeId) {
  if (!useLiveBackend()) return getVendorKpis(storeId)
  const kpis = await VendorService.getDashboardKpis(storeId)
  queryClient.setQueryData(vendorKpisQueryKey(storeId), kpis)
  return kpis
}

export async function fetchVendorPromotions(storeId) {
  if (!useLiveBackend()) return getVendorPromotions(storeId)
  const list = await VendorService.listPromotions(storeId)
  queryClient.setQueryData(vendorPromosQueryKey(storeId), list)
  return list
}

export async function fetchVendorReviews(storeId) {
  if (!useLiveBackend()) return getVendorStoreReviews(storeId)
  const list = await VendorService.listStoreReviews(storeId)
  queryClient.setQueryData(vendorReviewsQueryKey(storeId), list)
  return list
}

export async function fetchVendorReviewsSummary(storeId) {
  if (!useLiveBackend()) return getVendorReviewsSummary(storeId)
  return VendorService.getReviewsSummary(storeId)
}

export async function fetchVendorPayouts(storeId) {
  if (!useLiveBackend()) return getVendorPayouts(storeId)
  const list = await VendorService.listPayouts(storeId)
  queryClient.setQueryData(vendorPayoutsQueryKey(storeId), list)
  return list
}

export async function fetchVendorPayoutSummary(storeId) {
  if (!useLiveBackend()) return getVendorPayoutSummary(storeId)
  const summary = await VendorService.getPayoutSummary(storeId)
  queryClient.setQueryData(['vendor-payout-summary', storeId], summary)
  return summary
}

export async function fetchVendorSettings(storeId) {
  if (!useLiveBackend()) return getVendorSettings(storeId)
  const settings = await VendorService.getStoreSettings(storeId)
  queryClient.setQueryData(vendorSettingsQueryKey(storeId), settings)
  return settings
}

export async function requestVendorPayout(storeId, periodStart, periodEnd) {
  if (!useLiveBackend()) {
    return { ok: true }
  }
  const row = await VendorService.requestPayout(storeId, periodStart, periodEnd)
  await queryClient.invalidateQueries({ queryKey: vendorPayoutsQueryKey(storeId) })
  notify()
  return row
}

async function invalidateVendorOrders(storeId) {
  await queryClient.invalidateQueries({ queryKey: ['vendor-orders', storeId] })
  await queryClient.invalidateQueries({ queryKey: vendorKpisQueryKey(storeId) })
}

const seedOpenByStore = {
  'paws-kitchen': true,
  'pet-mart': true,
  'nile-pharmacy': true,
  'nilegold-kennel': true,
}

/** open | busy | closed */
const seedStatusByStore = {
  'paws-kitchen': 'open',
  'pet-mart': 'open',
  'nile-pharmacy': 'open',
  'nilegold-kennel': 'open',
}

let revision = 0
const AUTO_REJECT_MS = 12 * 60 * 1000

const seedKitchenCapacityByStore = {
  'paws-kitchen': { dailyCap: 120, usedToday: 47, pauseNew: false },
}

export function getKitchenCapacity(storeId) {
  return (
    kitchenCapacityByStore[storeId] || {
      dailyCap: 80,
      usedToday: 0,
      pauseNew: false,
    }
  )
}

export function setKitchenCapacity(storeId, patch) {
  kitchenCapacityByStore[storeId] = {
    ...getKitchenCapacity(storeId),
    ...patch,
  }
  notify()
  return kitchenCapacityByStore[storeId]
}

function persistVendor() {
  saveDemo(DEMO_STORAGE_KEYS.vendor, {
    openByStore,
    statusByStore,
    nextSimNumber,
    soundEnabled,
    kitchenCapacityByStore,
    vendorLiveOrders,
    vendorStoreReviews,
    vendorNotifications,
    vendorPromotions,
    vendorSettingsByStore,
  })
}

function emitVendor() {
  revision += 1
  listeners.forEach((listener) => listener())
}

function notify() {
  persistVendor()
  emitVendor()
}

export function notifyVendor() {
  notify()
}

/** Notify UI without writing storage (used for cross-tab reload). */
export function emitVendorChange() {
  emitVendor()
}

export function subscribeVendor(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getVendorRevision() {
  return revision
}

export function isVendorStoreOpen(storeId) {
  const status = getVendorStoreStatus(storeId)
  return status === 'open' || status === 'busy'
}

export function getVendorStoreStatus(storeId) {
  if (useLiveBackend()) {
    const stores = queryClient.getQueryData(vendorStoresQueryKey) || []
    const found = stores.find((s) => s.id === storeId || s.slug === storeId || s.uuid === storeId)
    if (found?.openStatus) return found.openStatus
  }
  return statusByStore[storeId] || (openByStore[storeId] ? 'open' : 'closed')
}

export function setVendorStoreStatus(storeId, status) {
  const next = ['open', 'busy', 'closed'].includes(status) ? status : 'closed'
  if (useLiveBackend()) {
    return VendorService.setStoreOpenStatus(storeId, next).then((store) => {
      const stores = queryClient.getQueryData(vendorStoresQueryKey) || []
      queryClient.setQueryData(
        vendorStoresQueryKey,
        stores.map((s) =>
          s.id === storeId || s.slug === storeId || s.uuid === storeId
            ? { ...s, openStatus: next }
            : s,
        ),
      )
      notify()
      return store?.openStatus || next
    })
  }
  statusByStore = { ...statusByStore, [storeId]: next }
  openByStore = { ...openByStore, [storeId]: next !== 'closed' }
  notify()
  return next
}

export function setVendorStoreOpen(storeId, open) {
  return setVendorStoreStatus(storeId, open ? 'open' : 'closed')
}

export function getVendorAutoRejectMs() {
  return AUTO_REJECT_MS
}

/** Pause auto-reject while Rx awaits review only if a pharmacist is on shift. */
let pharmacistOnShiftFn = null
export function registerPharmacistOnShiftChecker(fn) {
  pharmacistOnShiftFn = fn
}

export function isVendorAutoRejectPaused(order) {
  if (!order || order.pharmacyStatus !== 'awaiting_approval') return false
  if (typeof pharmacistOnShiftFn === 'function') {
    try {
      return Boolean(pharmacistOnShiftFn(order.storeId))
    } catch {
      return false
    }
  }
  return false
}

export function getOrderAutoRejectAt(order) {
  if (!order || order.status !== 'new') return null
  if (isVendorAutoRejectPaused(order)) return null
  return (order.placedAtMs || Date.now()) + AUTO_REJECT_MS
}

export function toggleVendorStoreOpen(storeId) {
  const order = ['open', 'busy', 'closed']
  const cur = getVendorStoreStatus(storeId)
  const idx = Math.max(0, order.indexOf(cur))
  const next = order[(idx + 1) % order.length]
  return setVendorStoreStatus(storeId, next)
}

export function isVendorOrderSoundOn() {
  return soundEnabled
}

export function setVendorOrderSoundOn(on) {
  soundEnabled = Boolean(on)
  notify()
  return soundEnabled
}

export function toggleVendorOrderSound() {
  return setVendorOrderSoundOn(!soundEnabled)
}

export const vendorOrderStatuses = [
  { id: 'new', label: 'New', tone: 'sky' },
  { id: 'preparing', label: 'Preparing', tone: 'orange' },
  { id: 'ready', label: 'Ready', tone: 'green' },
  { id: 'out', label: 'Out for delivery', tone: 'navy' },
  { id: 'delivered', label: 'Delivered', tone: 'muted' },
  { id: 'scheduled', label: 'Scheduled', tone: 'sky' },
  { id: 'cancelled', label: 'Cancelled', tone: 'muted' },
]

export const vendorKanbanColumns = ['new', 'preparing', 'ready', 'out']

export const vendorRejectReasons = ['outOfStock', 'tooBusy', 'closingSoon', 'timeout', 'other']

export const vendorPrepOptions = [10, 15, 20, 30]

const now = Date.now()

function minsAgo(n) {
  return now - n * 60 * 1000
}

function line(partial) {
  return {
    options: [],
    note: '',
    unavailable: false,
    ...partial,
  }
}

function order(partial) {
  const items = partial.items || []
  const itemCount = items.reduce((sum, i) => sum + i.qty, 0)
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const delivery = partial.fulfillment === 'pickup' ? 0 : (partial.deliveryFee ?? 15)
  const discount = partial.discount ?? 0
  const serviceFee = partial.serviceFee ?? 5
  const total = partial.total ?? subtotal + delivery - discount + serviceFee
  return {
    highlight: false,
    paid: true,
    petTag: null,
    petEmoji: '🐕',
    prepMin: null,
    rider: null,
    rating: null,
    rejectReason: null,
    customerNote: '',
    contactless: false,
    riderNote: '',
    mapImage: '/photos/food-b.jpg',
    timeline: {},
    ...partial,
    items,
    itemCount: partial.itemCount ?? itemCount,
    totals: {
      subtotal,
      delivery,
      discount,
      serviceFee,
      total,
      ...(partial.totals || {}),
    },
  }
}

const seedVendorLiveOrders = [
  order({
    id: 'vo-1042',
    number: 'PZ-20418',
    storeId: 'paws-kitchen',
    status: 'new',
    placedAtMs: minsAgo(2),
    promisedAtMs: null,
    customer: {
      firstName: 'Nour',
      area: 'Maadi',
      phone: '0100••••567',
      phoneFull: '01001234567',
      address: '12 St. 9, Maadi, Cairo',
      notes: 'Leave with the doorman · gate code 4412',
    },
    fulfillment: 'delivery',
    payment: 'card',
    paid: true,
    petTag: 'Luna',
    items: [
      line({
        id: 'pk-chicken-bowl',
        name: 'Chicken & rice bowl',
        nameAr: 'وعاء دجاج وأرز',
        image: '/photos/food.jpg',
        qty: 2,
        price: 180,
        options: ['Large', 'Chicken'],
      }),
      line({
        id: 'pk-liver-bites',
        name: 'Liver training bites',
        nameAr: 'قطع كبد للتدريب',
        image: '/photos/food-d.jpg',
        qty: 1,
        price: 60,
        options: [],
        note: 'Extra soft please',
      }),
    ],
    discount: 20,
    promo: 'PAWS20',
    customerNote: 'Please knock softly — puppy naps.',
    contactless: true,
    riderNote: 'Leave at the door — do not ring. Puppy is napping.',
  }),
  order({
    id: 'vo-1041',
    number: 'PZ-20417',
    storeId: 'paws-kitchen',
    status: 'new',
    placedAtMs: minsAgo(6),
    customer: {
      firstName: 'Omar',
      area: 'Zamalek',
      phone: '0111••••221',
      phoneFull: '01112345221',
      address: '5 Brazil St, Zamalek, Cairo',
      notes: '',
    },
    fulfillment: 'delivery',
    payment: 'cash',
    paid: false,
    petTag: 'Max',
    items: [
      line({
        id: 'pk-beef-stew',
        name: 'Beef stew pack',
        nameAr: 'علبة يخنة لحم',
        image: '/photos/food-b.jpg',
        qty: 1,
        price: 220,
        options: ['Regular', 'Beef'],
      }),
      line({
        id: 'pk-turkey-lite',
        name: 'Turkey light bowl',
        nameAr: 'وعاء ديك رومي خفيف',
        image: '/photos/food-d.jpg',
        qty: 1,
        price: 160,
        options: ['No onion'],
      }),
    ],
  }),
  order({
    id: 'vo-1040',
    number: 'PZ-20412',
    storeId: 'paws-kitchen',
    status: 'preparing',
    placedAtMs: minsAgo(14),
    promisedAtMs: minsAgo(14) + 20 * 60 * 1000,
    prepMin: 20,
    customer: {
      firstName: 'Layla',
      area: 'New Cairo',
      phone: '0122••••908',
      phoneFull: '01229876908',
      address: '90th Street, New Cairo',
      notes: 'Call on arrival',
    },
    fulfillment: 'pickup',
    payment: 'wallet',
    petTag: null,
    items: [
      line({
        id: 'pk-salmon-cat',
        name: 'Salmon kitty bowl',
        nameAr: 'وعاء سلمون للقطط',
        image: '/photos/food-c.jpg',
        qty: 1,
        price: 180,
        options: ['Cat', 'Salmon'],
      }),
    ],
    timeline: {
      placed: minsAgo(14),
      accepted: minsAgo(13),
      preparing: minsAgo(13),
    },
  }),
  order({
    id: 'vo-1039',
    number: 'PZ-20408',
    storeId: 'paws-kitchen',
    status: 'ready',
    placedAtMs: minsAgo(22),
    promisedAtMs: minsAgo(22) + 25 * 60 * 1000,
    prepMin: 25,
    customer: {
      firstName: 'Hassan',
      area: 'Maadi',
      phone: '0109••••334',
      phoneFull: '01093344334',
      address: 'Degla, Street 206, Maadi',
      notes: '',
    },
    fulfillment: 'delivery',
    payment: 'card',
    petTag: 'Bella',
    rider: {
      name: 'Karim F.',
      phone: '01005551234',
      vehicle: 'Scooter · ABC 1234',
      etaMin: 8,
    },
    items: [
      line({
        id: 'pk-chicken-bowl',
        name: 'Chicken & rice bowl',
        nameAr: 'وعاء دجاج وأرز',
        image: '/photos/food.jpg',
        qty: 2,
        price: 180,
        options: ['Large'],
      }),
      line({
        id: 'pk-beef-stew',
        name: 'Beef stew pack',
        nameAr: 'علبة يخنة لحم',
        image: '/photos/food-b.jpg',
        qty: 2,
        price: 220,
        options: [],
      }),
    ],
    timeline: {
      placed: minsAgo(22),
      accepted: minsAgo(21),
      preparing: minsAgo(21),
      ready: minsAgo(3),
    },
  }),
  order({
    id: 'vo-1038',
    number: 'PZ-20401',
    storeId: 'paws-kitchen',
    status: 'out',
    placedAtMs: minsAgo(35),
    promisedAtMs: minsAgo(35) + 30 * 60 * 1000,
    prepMin: 20,
    customer: {
      firstName: 'Reem',
      area: 'Heliopolis',
      phone: '0155••••770',
      phoneFull: '01557770770',
      address: 'Korba, Heliopolis, Cairo',
      notes: 'Building B, flat 12',
    },
    fulfillment: 'delivery',
    payment: 'wallet',
    petTag: 'Mimi',
    petEmoji: '🐈',
    rider: {
      name: 'Ahmed S.',
      phone: '01004448888',
      vehicle: 'Bike · XYZ 8821',
      etaMin: 12,
    },
    items: [
      line({
        id: 'pk-turkey-lite',
        name: 'Turkey light bowl',
        nameAr: 'وعاء ديك رومي خفيف',
        image: '/photos/food-d.jpg',
        qty: 2,
        price: 160,
        options: ['No onion'],
        note: 'Extra gravy on the side',
      }),
    ],
    timeline: {
      placed: minsAgo(35),
      accepted: minsAgo(34),
      preparing: minsAgo(34),
      ready: minsAgo(18),
      out: minsAgo(12),
    },
  }),
  order({
    id: 'vo-1037',
    number: 'PZ-20390',
    storeId: 'paws-kitchen',
    status: 'delivered',
    placedAtMs: minsAgo(95),
    promisedAtMs: minsAgo(95) + 30 * 60 * 1000,
    prepMin: 15,
    customer: {
      firstName: 'Sara',
      area: 'Maadi',
      phone: '0102••••119',
      phoneFull: '01021119119',
      address: 'Sarayat El Maadi',
      notes: '',
    },
    fulfillment: 'delivery',
    payment: 'card',
    petTag: 'Rocky',
    rating: 5,
    items: [
      line({
        id: 'pk-chicken-bowl',
        name: 'Chicken & rice bowl',
        nameAr: 'وعاء دجاج وأرز',
        image: '/photos/food.jpg',
        qty: 2,
        price: 180,
        options: [],
      }),
      line({
        id: 'pk-liver-bites',
        name: 'Liver training bites',
        nameAr: 'قطع كبد للتدريب',
        image: '/photos/food-d.jpg',
        qty: 1,
        price: 95,
        options: [],
      }),
    ],
    timeline: {
      placed: minsAgo(95),
      accepted: minsAgo(94),
      preparing: minsAgo(94),
      ready: minsAgo(75),
      out: minsAgo(70),
      delivered: minsAgo(55),
    },
  }),
  order({
    id: 'vo-1036',
    number: 'PZ-20388',
    storeId: 'paws-kitchen',
    status: 'delivered',
    placedAtMs: minsAgo(180),
    promisedAtMs: minsAgo(180) + 25 * 60 * 1000,
    customer: {
      firstName: 'Yara',
      area: 'Dokki',
      phone: '0114••••552',
      phoneFull: '01145552552',
      address: 'Mesaha Sq, Dokki',
      notes: '',
    },
    fulfillment: 'pickup',
    payment: 'cash',
    paid: true,
    rating: 4,
    items: [
      line({
        id: 'pk-salmon-cat',
        name: 'Salmon kitty bowl',
        nameAr: 'وعاء سلمون للقطط',
        image: '/photos/food-c.jpg',
        qty: 2,
        price: 180,
        options: [],
      }),
    ],
    timeline: {
      placed: minsAgo(180),
      accepted: minsAgo(179),
      preparing: minsAgo(179),
      ready: minsAgo(160),
      delivered: minsAgo(155),
    },
  }),
  order({
    id: 'vo-1035',
    number: 'PZ-20380',
    storeId: 'paws-kitchen',
    status: 'cancelled',
    placedAtMs: minsAgo(240),
    rejectReason: 'tooBusy',
    customer: {
      firstName: 'Tarek',
      area: 'Nasr City',
      phone: '0106••••441',
      phoneFull: '01064441441',
      address: 'Abbas El Akkad, Nasr City',
      notes: '',
    },
    fulfillment: 'delivery',
    payment: 'card',
    paid: false,
    items: [
      line({
        id: 'pk-beef-stew',
        name: 'Beef stew pack',
        nameAr: 'علبة يخنة لحم',
        image: '/photos/food-b.jpg',
        qty: 3,
        price: 220,
        options: [],
      }),
    ],
    timeline: { placed: minsAgo(240) },
  }),
  order({
    id: 'vo-1050',
    number: 'PZ-20440',
    storeId: 'paws-kitchen',
    status: 'scheduled',
    placedAtMs: minsAgo(60),
    promisedAtMs: now + 3 * 60 * 60 * 1000,
    customer: {
      firstName: 'Mona',
      area: 'Maadi',
      phone: '0120••••300',
      phoneFull: '01203000300',
      address: 'Road 9, Maadi',
      notes: 'Deliver after 8 PM',
    },
    fulfillment: 'delivery',
    payment: 'wallet',
    petTag: 'Coco',
    items: [
      line({
        id: 'pk-chicken-bowl',
        name: 'Chicken & rice bowl',
        nameAr: 'وعاء دجاج وأرز',
        image: '/photos/food.jpg',
        qty: 3,
        price: 180,
        options: ['Large'],
      }),
    ],
    timeline: { placed: minsAgo(60) },
  }),
  order({
    id: 'vo-2031',
    number: 'PZ-30112',
    storeId: 'pet-mart',
    status: 'new',
    placedAtMs: minsAgo(4),
    customer: {
      firstName: 'Youssef',
      area: 'Maadi',
      phone: '0108••••990',
      phoneFull: '01089990990',
      address: 'Street 233, Maadi',
      notes: '',
    },
    fulfillment: 'delivery',
    payment: 'card',
    items: [
      line({
        id: 'pm-kong',
        name: 'KONG Classic',
        nameAr: 'كونج كلاسيك',
        image: '/photos/food-b.jpg',
        qty: 2,
        price: 320,
        options: ['Medium'],
      }),
      line({
        id: 'pm-food',
        name: 'Premium kibble 2kg',
        nameAr: 'طعام فاخر ٢ كجم',
        image: '/photos/food.jpg',
        qty: 1,
        price: 250,
        options: [],
      }),
    ],
    deliveryFee: 20,
  }),
  ...buildPharmacyOrders({ order, line, minsAgo }),
]

const simNames = [
  { firstName: 'Dina', area: 'Maadi' },
  { firstName: 'Karim', area: 'Zamalek' },
  { firstName: 'Hana', area: 'New Cairo' },
  { firstName: 'Mostafa', area: 'Heliopolis' },
  { firstName: 'Lina', area: 'Dokki' },
]

export const vendorLowStock = [
  {
    id: 'pk-salmon-cat',
    storeId: 'paws-kitchen',
    name: 'Salmon kitty bowl',
    nameAr: 'وعاء سلمون للقطط',
    left: 4,
    unit: 'portions',
    image: '/photos/food-c.jpg',
  },
  {
    id: 'pk-liver-bites',
    storeId: 'paws-kitchen',
    name: 'Liver training bites',
    nameAr: 'قطع كبد للتدريب',
    left: 6,
    unit: 'packs',
    image: '/photos/food-d.jpg',
  },
  {
    id: 'pm-kong',
    storeId: 'pet-mart',
    name: 'KONG Classic',
    nameAr: 'كونج كلاسيك',
    left: 3,
    unit: 'pcs',
    image: '/photos/food-b.jpg',
  },
]

export const vendorUnansweredReviews = [
  {
    id: 'vr-1',
    storeId: 'paws-kitchen',
    author: 'Nour A.',
    rating: 4,
    text: 'Food smelled great but delivery was a bit late.',
    ago: '3h ago',
  },
  {
    id: 'vr-2',
    storeId: 'paws-kitchen',
    author: 'Omar K.',
    rating: 5,
    text: 'Chicken bowl is our dog’s favorite. Thank you!',
    ago: '1d ago',
  },
]

const VENDOR_SALES_VALUES = [4200, 5100, 3800, 6400, 5900, 7200, 8100]

/** Rolling 7 days ending today — store ISO dayKey, not weekday labels. */
export const vendorSalesSeries = VENDOR_SALES_VALUES.map((sales, i) => {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - (VENDOR_SALES_VALUES.length - 1 - i))
  return { dayKey: d.toISOString().slice(0, 10), sales }
})

export const vendorTopProducts = [
  {
    id: 'pk-chicken-bowl',
    storeId: 'paws-kitchen',
    name: 'Chicken & rice bowl',
    nameAr: 'وعاء دجاج وأرز',
    image: '/photos/food.jpg',
    sold: 46,
    revenue: 8280,
  },
  {
    id: 'pk-beef-stew',
    storeId: 'paws-kitchen',
    name: 'Beef stew pack',
    nameAr: 'علبة يخنة لحم',
    image: '/photos/food-b.jpg',
    sold: 31,
    revenue: 6820,
  },
  {
    id: 'pk-salmon-cat',
    storeId: 'paws-kitchen',
    name: 'Salmon kitty bowl',
    nameAr: 'وعاء سلمون للقطط',
    image: '/photos/food-c.jpg',
    sold: 28,
    revenue: 5040,
  },
  {
    id: 'pk-turkey-lite',
    storeId: 'paws-kitchen',
    name: 'Turkey light bowl',
    nameAr: 'وعاء ديك رومي خفيف',
    image: '/photos/food-d.jpg',
    sold: 22,
    revenue: 3960,
  },
]

export function getVendorStores(storeIds = []) {
  if (useLiveBackend()) {
    const cached = queryClient.getQueryData(vendorStoresQueryKey)
    if (cached?.length) {
      if (!storeIds?.length) return cached
      return cached.filter((s) => storeIds.includes(s.id) || storeIds.includes(s.uuid) || storeIds.includes(s.slug))
    }
  }
  return storeIds.map((id) => getStore(id)).filter(Boolean)
}

export function getVendorKpis(storeId) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(vendorKpisQueryKey(storeId)) || {
        sales: 0,
        salesChange: 0,
        orders: 0,
        ordersChange: 0,
        prepMin: 0,
        prepChange: 0,
        rating: 0,
        ratingChange: 0,
        pending: 0,
      }
    )
  }
  const base =
    storeId === 'pet-mart'
      ? {
          sales: 12450,
          salesChange: 8.2,
          orders: 38,
          ordersChange: -4.1,
          prepMin: 12,
          prepChange: -6.5,
          rating: 4.6,
          ratingChange: 0.1,
        }
      : {
          sales: 9840,
          salesChange: 12.4,
          orders: 47,
          ordersChange: 6.8,
          prepMin: 18,
          prepChange: -3.2,
          rating: 4.8,
          ratingChange: 0.0,
        }
  return base
}

export function getOrderCustomerName(order) {
  if (!order) return ''
  if (typeof order.customer === 'string') return order.customer
  return order.customer?.name || order.customer?.firstName || ''
}

export function getOrderCustomerArea(order) {
  if (!order) return ''
  if (typeof order.customer === 'string') return ''
  return order.customer?.area || ''
}

export function getOrderTotal(order) {
  return order?.totals?.total ?? order?.total ?? 0
}

export function getOrderItemCount(order) {
  return order?.itemCount ?? order?.items?.length ?? 0
}

export function formatOrderAge(placedAtMs, nowMs = Date.now()) {
  const mins = Math.max(0, Math.floor((nowMs - placedAtMs) / 60000))
  if (mins < 1) return { mins: 0, key: 'justNow' }
  if (mins < 60) return { mins, key: 'mins' }
  const hours = Math.floor(mins / 60)
  return { mins: hours, key: 'hours' }
}

export function getNewOrderUrgency(placedAtMs, nowMs = Date.now()) {
  const mins = (nowMs - placedAtMs) / 60000
  if (mins >= 10) return 'critical'
  if (mins >= 5) return 'warn'
  return 'ok'
}

export function getVendorOrder(orderId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorOrderQueryKey(orderId)) || null
  }
  return vendorLiveOrders.find((o) => o.id === orderId || o.number === orderId) || null
}

export function getVendorOrders(storeId, { limit, tab, query, date } = {}) {
  if (useLiveBackend()) {
    const exact =
      queryClient.getQueryData(vendorOrdersQueryKey(storeId, { tab, query, date })) ||
      queryClient.getQueryData(vendorOrdersQueryKey(storeId, { tab })) ||
      queryClient.getQueryData(vendorOrdersQueryKey(storeId, {})) ||
      []
    let list = [...exact]
    if (typeof limit === 'number') list = list.slice(0, limit)
    return list
  }
  let list = vendorLiveOrders.filter((o) => o.storeId === storeId)

  if (tab === 'live') {
    list = list.filter((o) => vendorKanbanColumns.includes(o.status))
  } else if (tab === 'scheduled') {
    list = list.filter((o) => o.status === 'scheduled')
  } else if (tab === 'completed') {
    list = list.filter((o) => o.status === 'delivered')
  } else if (tab === 'cancelled') {
    list = list.filter((o) => o.status === 'cancelled')
  }

  if (query) {
    const q = String(query).trim().toLowerCase()
    list = list.filter((o) => {
      const name = getOrderCustomerName(o).toLowerCase()
      return o.number.toLowerCase().includes(q) || o.id.toLowerCase().includes(q) || name.includes(q)
    })
  }

  if (date === 'today') {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    list = list.filter((o) => o.placedAtMs >= start.getTime())
  } else if (date === 'yesterday') {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const yStart = start.getTime() - 86400000
    list = list.filter((o) => o.placedAtMs >= yStart && o.placedAtMs < start.getTime())
  }

  list = [...list].sort((a, b) => b.placedAtMs - a.placedAtMs)
  return typeof limit === 'number' ? list.slice(0, limit) : list
}

/** New column / badge / dashboard list — live orders with status === 'new'. */
export function isVendorNewOrder(order) {
  return Boolean(order && order.status === 'new')
}

export function getVendorNewOrders(storeId) {
  return getVendorOrders(storeId, { tab: 'live' }).filter(isVendorNewOrder)
}

export function getVendorNewOrdersCount(storeId) {
  return getVendorNewOrders(storeId).length
}

export function getVendorAttention(storeId) {
  // Live low-stock from menu inventory (falls back if menu helpers unavailable)
  let lowStock = vendorLowStock.filter((i) => i.storeId === storeId)
  try {
    // Dynamic import avoided; call via global binding set below after menu load
    if (typeof getVendorLowStockLiveFn === 'function') {
      lowStock = getVendorLowStockLiveFn(storeId)
    }
  } catch {
    /* keep static fallback */
  }
  const newOrders = getVendorNewOrders(storeId)
  return {
    newOrders,
    newOrdersCount: newOrders.length,
    lowStock,
    reviews: vendorUnansweredReviews.filter((r) => r.storeId === storeId),
  }
}

/** Auto-reject expired new orders → Cancelled + customer notice. */
export function processVendorAutoRejects(storeId, nowMs = Date.now()) {
  // Live: acceptance timeouts are server-side; don't fire mock auto-rejects.
  if (useLiveBackend()) return 0
  let changed = 0
  getVendorNewOrders(storeId).forEach((o) => {
    const until = getOrderAutoRejectAt(o)
    if (until != null && nowMs >= until) {
      rejectVendorOrder(o.id, 'timeout')
      changed += 1
    }
  })
  return changed
}

let getVendorLowStockLiveFn = null
export function registerVendorLowStockProvider(fn) {
  getVendorLowStockLiveFn = fn
}

export function getVendorTopProducts(storeId, limit = 5) {
  return vendorTopProducts.filter((p) => p.storeId === storeId).slice(0, limit)
}

export function getVendorSalesSeries() {
  return vendorSalesSeries
}

export function getVendorSalesSummary() {
  const series = vendorSalesSeries
  const total = series.reduce((sum, d) => sum + d.sales, 0)
  return { series, total, vsLastWeek: 11.2 }
}

export function acceptVendorOrder(orderId, prepMin = 15) {
  if (useLiveBackend()) {
    return VendorService.acceptOrder(orderId, prepMin).then(async (next) => {
      queryClient.setQueryData(vendorOrderQueryKey(orderId), next)
      if (next?.storeId) await invalidateVendorOrders(next.storeId)
      notify()
      return next
    })
  }
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found || found.status !== 'new') return null
  if (found.pharmacyStatus === 'awaiting_approval') {
    return { ok: false, error: 'awaiting_rx' }
  }
  const ts = Date.now()
  const next = {
    ...found,
    status: 'preparing',
    prepMin,
    promisedAtMs: ts + prepMin * 60 * 1000,
    highlight: false,
    timeline: {
      ...found.timeline,
      placed: found.timeline?.placed || found.placedAtMs,
      accepted: ts,
      preparing: ts,
    },
  }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function unlockPharmacyOrder(orderId) {
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found) return null
  const next = { ...found, pharmacyStatus: 'approved' }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function rejectVendorOrder(orderId, reason = 'other') {
  if (useLiveBackend()) {
    return VendorService.rejectOrder(orderId, reason).then(async (next) => {
      queryClient.setQueryData(vendorOrderQueryKey(orderId), next)
      if (next?.storeId) await invalidateVendorOrders(next.storeId)
      notify()
      return next
    })
  }
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found) return null
  const next = {
    ...found,
    status: 'cancelled',
    rejectReason: reason,
    highlight: false,
    paid: false,
    timeline: {
      ...found.timeline,
      cancelled: Date.now(),
    },
  }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  if (reason === 'timeout') {
    // Customer sync + notif (order already cancelled above)
    import('./orderBridge.js')
      .then((mod) => {
        const synced = mod.syncCustomerOrderFromVendor?.(orderId)
        if (synced) {
          import('./notifications.js').then((n) => {
            n.pushCustomerNotification?.({
              id: `n-order-timeout-${orderId}-${Date.now()}`,
              type: 'orders',
              filter: 'orders',
              title: 'Order not accepted in time',
              titleAr: 'لم يُقبل الطلب في الوقت',
              body: `Order #${next.number} was cancelled — the store didn’t accept it in time.`,
              bodyAr: `تم إلغاء الطلب #${next.number} — المتجر لم يقبله في الوقت.`,
              to: `/orders/track/${orderId}`,
              image: synced.storeLogo || '/photos/food.jpg',
            })
          })
        }
      })
      .catch(() => {})
  }
  return next
}

export function markVendorOrderReady(orderId) {
  if (useLiveBackend()) {
    return VendorService.markReady(orderId).then(async (next) => {
      queryClient.setQueryData(vendorOrderQueryKey(orderId), next)
      if (next?.storeId) await invalidateVendorOrders(next.storeId)
      notify()
      return next
    })
  }
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found || found.status !== 'preparing') return null
  const ts = Date.now()
  const next = {
    ...found,
    status: 'ready',
    timeline: { ...found.timeline, ready: ts },
  }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function markVendorOrderDelivered(orderId) {
  if (useLiveBackend()) {
    return VendorService.markDelivered(orderId).then(async (next) => {
      queryClient.setQueryData(vendorOrderQueryKey(orderId), next)
      if (next?.storeId) await invalidateVendorOrders(next.storeId)
      notify()
      return next
    })
  }
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found || (found.status !== 'out' && found.status !== 'ready')) return null
  const ts = Date.now()
  const next = {
    ...found,
    status: 'delivered',
    timeline: { ...found.timeline, delivered: ts },
  }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function handVendorOrderOut(orderId) {
  if (useLiveBackend()) {
    return VendorService.markOut(orderId).then(async (next) => {
      queryClient.setQueryData(vendorOrderQueryKey(orderId), next)
      if (next?.storeId) await invalidateVendorOrders(next.storeId)
      notify()
      return next
    })
  }
  return handVendorOrderToRider(orderId)
}

export function pushVendorLiveOrder(partial) {
  const row = order(partial)
  vendorLiveOrders = [row, ...vendorLiveOrders]
  notify()
  return row
}

export function updateVendorLiveOrder(orderId, patch) {
  const found = vendorLiveOrders.find((o) => o.id === orderId || o.customerOrderId === orderId)
  if (!found) return null
  const next = { ...found, ...patch, id: found.id }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === found.id ? next : o))
  notify()
  return next
}

export function removeVendorLiveOrder(orderId) {
  const before = vendorLiveOrders.length
  vendorLiveOrders = vendorLiveOrders.filter((o) => o.id !== orderId && o.customerOrderId !== orderId)
  if (vendorLiveOrders.length !== before) notify()
  return before !== vendorLiveOrders.length
}

export function handVendorOrderToRider(orderId) {
  if (useLiveBackend()) {
    return VendorService.markOut(orderId).then(async (next) => {
      queryClient.setQueryData(vendorOrderQueryKey(orderId), next)
      if (next?.storeId) await invalidateVendorOrders(next.storeId)
      notify()
      return next
    })
  }
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found || found.status !== 'ready') return null
  const ts = Date.now()
  const next = {
    ...found,
    status: found.fulfillment === 'pickup' ? 'delivered' : 'out',
    rider:
      found.fulfillment === 'pickup'
        ? found.rider
        : found.rider || {
            name: 'Karim F.',
            phone: '01005551234',
            vehicle: 'Scooter · ABC 1234',
            etaMin: 15,
          },
    timeline: {
      ...found.timeline,
      out: found.fulfillment === 'pickup' ? found.timeline?.out : ts,
      delivered: found.fulfillment === 'pickup' ? ts : found.timeline?.delivered,
    },
  }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function markVendorItemUnavailable(orderId, itemId, action = 'refund') {
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found) return null
  const items = found.items.map((item) =>
    item.id === itemId ? { ...item, unavailable: true, unavailableAction: action } : item,
  )
  const available = items.filter((i) => !i.unavailable)
  const subtotal = available.reduce((sum, i) => sum + i.price * i.qty, 0)
  const delivery = found.totals.delivery
  const discount = found.totals.discount
  const serviceFee = found.totals.serviceFee
  const next = {
    ...found,
    items,
    itemCount: available.reduce((sum, i) => sum + i.qty, 0),
    totals: {
      ...found.totals,
      subtotal,
      total: Math.max(0, subtotal + delivery - discount + serviceFee),
    },
  }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function clearVendorOrderHighlight(orderId) {
  const found = vendorLiveOrders.find((o) => o.id === orderId)
  if (!found || !found.highlight) return found
  const next = { ...found, highlight: false }
  vendorLiveOrders = vendorLiveOrders.map((o) => (o.id === orderId ? next : o))
  notify()
  return next
}

export function simulateIncomingVendorOrder(storeId = 'paws-kitchen') {
  const who = simNames[Math.floor(Math.random() * simNames.length)]
  nextSimNumber += 1
  const id = `vo-sim-${nextSimNumber}`
  const number = `PZ-${nextSimNumber}`
  const payments = ['cash', 'card', 'wallet']
  const newOrder = order({
    id,
    number,
    storeId,
    status: 'new',
    placedAtMs: Date.now(),
    highlight: true,
    customer: {
      firstName: who.firstName,
      area: who.area,
      phone: '0100••••000',
      phoneFull: '01000000000',
      address: `${who.area}, Cairo`,
      notes: '',
    },
    fulfillment: Math.random() > 0.3 ? 'delivery' : 'pickup',
    payment: payments[Math.floor(Math.random() * payments.length)],
    paid: true,
    petTag: Math.random() > 0.5 ? 'Luna' : null,
    items: [
      line({
        id: 'pk-chicken-bowl',
        name: 'Chicken & rice bowl',
        nameAr: 'وعاء دجاج وأرز',
        image: '/photos/food.jpg',
        qty: 1 + Math.floor(Math.random() * 2),
        price: 180,
        options: ['Regular'],
      }),
    ],
  })
  vendorLiveOrders = [newOrder, ...vendorLiveOrders]
  notify()
  return newOrder
}

export function playVendorOrderChime() {
  if (!soundEnabled || typeof window === 'undefined') return
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12)
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.3)
    window.setTimeout(() => ctx.close(), 400)
  } catch {
    /* ignore */
  }
}

/* ——— Static mock: payouts / reviews / settings (UI only) ——— */

export const vendorPayoutSummary = {
  'paws-kitchen': {
    available: 18420,
    nextPayout: '18 Nov 2026',
    bankMasked: '•••• 4821',
    monthEarnings: 41200,
    commission: 4944,
    refunds: 820,
  },
  'pet-mart': {
    available: 22150,
    nextPayout: '18 Nov 2026',
    bankMasked: '•••• 7193',
    monthEarnings: 52800,
    commission: 6336,
    refunds: 1100,
  },
}

export const vendorPayouts = {
  'paws-kitchen': [
    {
      id: 'pay-1',
      date: '11 Nov 2026',
      period: '4–10 Nov',
      orders: 198,
      gross: 41200,
      commission: 4944,
      net: 35436,
      status: 'paid',
      breakdown: {
        subtotal: 38600,
        deliveryFees: 2600,
        commissionPct: 12,
        refunds: 820,
        net: 35436,
      },
    },
    {
      id: 'pay-2',
      date: '4 Nov 2026',
      period: '28 Oct–3 Nov',
      orders: 176,
      gross: 36800,
      commission: 4416,
      net: 31840,
      status: 'paid',
      breakdown: {
        subtotal: 34400,
        deliveryFees: 2400,
        commissionPct: 12,
        refunds: 540,
        net: 31840,
      },
    },
    {
      id: 'pay-3',
      date: '18 Nov 2026',
      period: '11–17 Nov',
      orders: 92,
      gross: 21400,
      commission: 2568,
      net: 18420,
      status: 'scheduled',
      breakdown: {
        subtotal: 20100,
        deliveryFees: 1300,
        commissionPct: 12,
        refunds: 412,
        net: 18420,
      },
    },
    {
      id: 'pay-4',
      date: '13 Nov 2026',
      period: 'Express · 12 Nov',
      orders: 24,
      gross: 5100,
      commission: 612,
      net: 4380,
      status: 'processing',
      breakdown: {
        subtotal: 4800,
        deliveryFees: 300,
        commissionPct: 12,
        refunds: 108,
        net: 4380,
      },
    },
  ],
  'pet-mart': [
    {
      id: 'pay-m1',
      date: '11 Nov 2026',
      period: '4–10 Nov',
      orders: 164,
      gross: 52800,
      commission: 6336,
      net: 45364,
      status: 'paid',
      breakdown: {
        subtotal: 49800,
        deliveryFees: 3000,
        commissionPct: 12,
        refunds: 1100,
        net: 45364,
      },
    },
    {
      id: 'pay-m2',
      date: '18 Nov 2026',
      period: '11–17 Nov',
      orders: 71,
      gross: 24800,
      commission: 2976,
      net: 22150,
      status: 'scheduled',
      breakdown: {
        subtotal: 23200,
        deliveryFees: 1600,
        commissionPct: 12,
        refunds: 674,
        net: 22150,
      },
    },
  ],
}

export function getVendorPayoutSummary(storeId) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(['vendor-payout-summary', storeId]) || {
        available: 0,
        nextPayout: '—',
        bankMasked: '•••• ****',
        monthEarnings: 0,
        commission: 0,
        refunds: 0,
        cashCommissionOwed: 0,
        onlineGross: 0,
      }
    )
  }
  return vendorPayoutSummary[storeId] || vendorPayoutSummary['paws-kitchen']
}

export function getVendorPayouts(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorPayoutsQueryKey(storeId)) || []
  }
  return vendorPayouts[storeId] || vendorPayouts['paws-kitchen']
}

/** Mock per-order rows for a payout statement download */
export function getVendorPayoutTransactions(payout) {
  if (!payout) return []
  const count = Math.min(Math.max(Number(payout.orders) || 0, 1), 12)
  const gross = Number(payout.gross) || 0
  const commission = Number(payout.commission) || 0
  const deliveryTotal = Number(payout.breakdown?.deliveryFees) || 0
  const pct = Number(payout.breakdown?.commissionPct) || 12
  const rows = []
  const perGross = gross / count
  const perDelivery = deliveryTotal / count
  for (let i = 0; i < count; i += 1) {
    const orderTotal = Math.round(perGross)
    const deliveryFee = Math.round(perDelivery)
    const orderCommission = Math.round((orderTotal * pct) / 100)
    const net = orderTotal - orderCommission
    rows.push({
      orderNo: `PZ-${20000 + i + (payout.id || '').length * 10}`,
      date: payout.date,
      orderTotal,
      commission: orderCommission,
      deliveryFee,
      net,
    })
  }
  // Adjust last row so totals roughly match
  if (rows.length) {
    const sumComm = rows.reduce((s, r) => s + r.commission, 0)
    rows[rows.length - 1].commission += commission - sumComm
    rows[rows.length - 1].net =
      rows[rows.length - 1].orderTotal - rows[rows.length - 1].commission
  }
  return rows
}

export function payoutTransactionsToCsv(transactions) {
  const header = ['order_no', 'date', 'order_total', 'commission', 'delivery_fee', 'net']
  const lines = [header.join(',')]
  ;(transactions || []).forEach((row) => {
    lines.push(
      [
        row.orderNo,
        `"${String(row.date || '').replace(/"/g, '""')}"`,
        row.orderTotal,
        row.commission,
        row.deliveryFee,
        row.net,
      ].join(','),
    )
  })
  return `${lines.join('\n')}\n`
}

export const vendorReviewsSummary = {
  'paws-kitchen': {
    average: 4.8,
    total: 320,
    bars: [
      { stars: 5, count: 248 },
      { stars: 4, count: 52 },
      { stars: 3, count: 14 },
      { stars: 2, count: 4 },
      { stars: 1, count: 2 },
    ],
  },
  'pet-mart': {
    average: 4.6,
    total: 210,
    bars: [
      { stars: 5, count: 148 },
      { stars: 4, count: 42 },
      { stars: 3, count: 14 },
      { stars: 2, count: 4 },
      { stars: 1, count: 2 },
    ],
  },
}

const seedVendorStoreReviewsList = [
  {
    id: 'rev-1',
    storeId: 'paws-kitchen',
    author: 'Nour A.',
    petTag: 'Luna',
    rating: 5,
    date: '12 Nov 2026',
    orderNumber: 'PZ-20418',
    text: 'Chicken bowl was perfect — fresh and warm. Luna finished everything.',
    photos: ['/photos/food.jpg'],
    tags: ['Fresh', 'Fast delivery'],
    reply: null,
  },
  {
    id: 'rev-2',
    storeId: 'paws-kitchen',
    author: 'Omar K.',
    petTag: 'Max',
    rating: 4,
    date: '11 Nov 2026',
    orderNumber: 'PZ-20412',
    text: 'Food smelled great but delivery was a bit late.',
    photos: [],
    tags: ['Fresh'],
    reply: null,
  },
  {
    id: 'rev-3',
    storeId: 'paws-kitchen',
    author: 'Layla M.',
    petTag: null,
    rating: 5,
    date: '10 Nov 2026',
    orderNumber: 'PZ-20401',
    text: 'Week bundle is perfect for busy parents. Will order again.',
    photos: ['/photos/food-b.jpg', '/photos/food-c.jpg'],
    tags: ['Value', 'Fresh'],
    reply: 'Thank you Layla! Glad the bundle helps your week.',
  },
  {
    id: 'rev-4',
    storeId: 'paws-kitchen',
    author: 'Hassan R.',
    petTag: 'Bella',
    rating: 3,
    date: '9 Nov 2026',
    orderNumber: 'PZ-20390',
    text: 'Taste was fine, portion felt small for a large dog.',
    photos: [],
    tags: [],
    reply: null,
  },
  {
    id: 'rev-5',
    storeId: 'paws-kitchen',
    author: 'Reem H.',
    petTag: 'Mimi',
    rating: 5,
    date: '8 Nov 2026',
    orderNumber: 'PZ-20388',
    text: 'Salmon kitty bowl is Mimi’s favorite. Packaging was neat.',
    photos: ['/photos/food-c.jpg'],
    tags: ['Fresh', 'Packaging'],
    reply: 'Thanks Reem — Mimi has great taste!',
  },
  {
    id: 'rev-6',
    storeId: 'pet-mart',
    author: 'Youssef B.',
    petTag: 'Rocky',
    rating: 5,
    date: '12 Nov 2026',
    orderNumber: 'PZ-30112',
    text: 'KONG arrived quickly. Rocky loves it.',
    photos: ['/photos/food-b.jpg'],
    tags: ['Fast delivery'],
    reply: null,
  },
]

export function getVendorReviewsSummary(storeId) {
  if (useLiveBackend()) {
    const reviews = queryClient.getQueryData(vendorReviewsQueryKey(storeId)) || []
    const bars = [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: reviews.filter((r) => r.rating === stars).length,
    }))
    const total = reviews.length
    const average =
      total === 0 ? 0 : reviews.reduce((s, r) => s + (r.rating || 0), 0) / total
    return { average, total, bars }
  }
  return vendorReviewsSummary[storeId] || vendorReviewsSummary['paws-kitchen']
}

export function getVendorStoreReviews(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorReviewsQueryKey(storeId)) || []
  }
  return vendorStoreReviews.filter((r) => r.storeId === storeId)
}

export function pushCustomerVendorReview({
  storeId,
  orderNumber,
  rating = 5,
  text = '',
  tags = [],
  petTag = null,
  author = 'Customer',
}) {
  const row = {
    id: `rev-cust-${Date.now()}`,
    storeId,
    author,
    petTag,
    rating: Number(rating) || 5,
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    orderNumber: orderNumber || '',
    text: text || '',
    photos: [],
    tags: Array.isArray(tags) ? tags : [],
    reply: null,
  }
  vendorStoreReviews = [row, ...vendorStoreReviews]
  notify()
  return row
}

export function replyVendorReview(reviewId, text) {
  if (useLiveBackend()) {
    return VendorService.replyStoreReview(reviewId, text).then((row) => {
      const caches = queryClient.getQueriesData({ queryKey: ['vendor-reviews'] })
      caches.forEach(([key, list]) => {
        if (!Array.isArray(list)) return
        queryClient.setQueryData(
          key,
          list.map((r) => (r.id === reviewId ? { ...r, reply: text, ...row } : r)),
        )
      })
      notify()
      return row
    })
  }
  const found = vendorStoreReviews.find((r) => r.id === reviewId)
  if (!found) return null
  found.reply = text
  notify()
  syncVendorReviewReply({
    id: found.id,
    type: 'store',
    targetId: found.storeId,
    author: found.author,
    rating: found.rating,
    date: found.date,
    text: found.text,
    tags: found.tags || [],
    photos: found.photos || [],
    reply: found.reply,
    replyFrom: found.storeId,
  })
  return found
}

export const vendorSettingsSeed = {
  'paws-kitchen': {
    logo: '/photos/seller1.jpg',
    cover: '/photos/food.jpg',
    name: 'Paws Kitchen',
    nameAr: 'مطبخ باوز',
    description: 'Fresh cooked meals for dogs and cats across Cairo.',
    descriptionAr: 'وجبات مطبوخة طازجة للكلاب والقطط في القاهرة.',
    category: 'Pet Kitchen',
    phone: '01001234567',
    whatsapp: '01001234567',
    address: '12 St. 9, Maadi, Cairo',
    area: 'Maadi',
    hours: [
      { day: 'sat', open: '10:00', close: '23:00', closed: false },
      { day: 'sun', open: '10:00', close: '23:00', closed: false },
      { day: 'mon', open: '10:00', close: '23:00', closed: false },
      { day: 'tue', open: '10:00', close: '23:00', closed: false },
      { day: 'wed', open: '10:00', close: '23:00', closed: false },
      { day: 'thu', open: '10:00', close: '23:00', closed: false },
      { day: 'fri', open: '12:00', close: '23:00', closed: false },
    ],
    tempClosed: false,
    tempReason: '',
    deliveryAreas: ['Maadi', 'Zamalek', 'New Cairo', 'Dokki'],
    deliveryFee: 15,
    minOrder: 100,
    prepMin: 20,
    prepMax: 35,
    pickup: true,
    selfDelivery: true,
    team: [
      { id: 't1', name: 'Sara Hassan', role: 'Owner', phone: '01001234567' },
      { id: 't2', name: 'Karim F.', role: 'Manager', phone: '01005551234' },
      { id: 't3', name: 'Nour S.', role: 'Staff', phone: '01112223344' },
    ],
    notifications: {
      orderSound: true,
      emailSummary: true,
      lowStock: true,
    },
    autoAccept: false,
    documents: [
      { id: 'doc-1', name: 'Trade license', expires: '2027-03-01', status: 'valid' },
      { id: 'doc-2', name: 'Food safety cert', expires: '2026-12-01', status: 'expiring' },
    ],
  },
  'pet-mart': {
    logo: '/photos/seller2.jpg',
    cover: '/photos/food-b.jpg',
    name: 'Pet Mart Maadi',
    nameAr: 'بيت مارت المعادي',
    description: 'Food, toys and accessories for every pet.',
    descriptionAr: 'طعام وألعاب وإكسسوارات لكل الحيوانات الأليفة.',
    category: 'Pet Store',
    phone: '01009876543',
    whatsapp: '01009876543',
    address: '45 Road 9, Maadi, Cairo',
    area: 'Maadi',
    hours: [
      { day: 'sat', open: '09:00', close: '22:00', closed: false },
      { day: 'sun', open: '09:00', close: '22:00', closed: false },
      { day: 'mon', open: '09:00', close: '22:00', closed: false },
      { day: 'tue', open: '09:00', close: '22:00', closed: false },
      { day: 'wed', open: '09:00', close: '22:00', closed: false },
      { day: 'thu', open: '09:00', close: '22:00', closed: false },
      { day: 'fri', open: '10:00', close: '22:00', closed: false },
    ],
    tempClosed: false,
    tempReason: '',
    deliveryAreas: ['Maadi', 'New Cairo', 'Heliopolis'],
    deliveryFee: 20,
    minOrder: 80,
    prepMin: 15,
    prepMax: 30,
    pickup: true,
    selfDelivery: true,
    team: [
      { id: 'tm1', name: 'Ahmed Ali', role: 'Owner', phone: '01009876543' },
      { id: 'tm2', name: 'Mona K.', role: 'Staff', phone: '01223334455' },
    ],
    notifications: {
      orderSound: true,
      emailSummary: false,
      lowStock: true,
    },
    autoAccept: true,
    documents: [
      { id: 'doc-m1', name: 'Trade license', expires: '2027-06-01', status: 'valid' },
    ],
  },
  'nile-pharmacy': {
    logo: '/photos/seller2.jpg',
    cover: '/photos/food-c.jpg',
    name: 'Nile Pet Pharmacy',
    nameAr: 'صيدلية نايل للحيوانات',
    description: 'Prescription and OTC pet medicines.',
    descriptionAr: 'أدوية بوصفة وبدون وصفة للحيوانات.',
    category: 'Pharmacy',
    phone: '01005550111',
    whatsapp: '01005550111',
    address: '22 Road 9, Maadi, Cairo',
    area: 'Maadi',
    hours: [
      { day: 'sat', open: '09:00', close: '22:00', closed: false },
      { day: 'sun', open: '09:00', close: '22:00', closed: false },
      { day: 'mon', open: '09:00', close: '22:00', closed: false },
      { day: 'tue', open: '09:00', close: '22:00', closed: false },
      { day: 'wed', open: '09:00', close: '22:00', closed: false },
      { day: 'thu', open: '09:00', close: '22:00', closed: false },
      { day: 'fri', open: '12:00', close: '22:00', closed: false },
    ],
    tempClosed: false,
    tempReason: '',
    deliveryAreas: ['Maadi', 'New Cairo'],
    deliveryFee: 20,
    minOrder: 50,
    prepMin: 25,
    prepMax: 40,
    pickup: true,
    selfDelivery: true,
    team: [{ id: 'tp1', name: 'Dr. Mona', role: 'Owner', phone: '01005550111' }],
    notifications: { orderSound: true, emailSummary: true, lowStock: true },
    autoAccept: false,
    documents: [
      { id: 'doc-p1', name: 'Pharmacy license', expires: '2026-11-30', status: 'expiring' },
      { id: 'doc-p2', name: 'Pharmacist ID', expires: '2028-01-01', status: 'valid' },
    ],
  },
  'nilegold-kennel': {
    logo: '/photos/buddy.jpg',
    cover: '/photos/feature-pup.jpg',
    name: 'Nile Gold Kennels',
    nameAr: 'كلاب نايل جولد',
    description: 'Golden and Labrador puppies.',
    descriptionAr: 'جراءراء جولدن ولابرادور.',
    category: 'Kennel',
    phone: '01004102201',
    whatsapp: '01004102201',
    address: 'Street 9, Zahraa Maadi, Cairo',
    area: 'Maadi',
    hours: [
      { day: 'sat', open: '10:00', close: '18:00', closed: false },
      { day: 'sun', open: '10:00', close: '18:00', closed: false },
      { day: 'mon', open: '10:00', close: '18:00', closed: false },
      { day: 'tue', open: '10:00', close: '18:00', closed: false },
      { day: 'wed', open: '10:00', close: '18:00', closed: false },
      { day: 'thu', open: '10:00', close: '18:00', closed: false },
      { day: 'fri', open: '12:00', close: '17:00', closed: false },
    ],
    tempClosed: false,
    tempReason: '',
    deliveryAreas: [],
    deliveryFee: 0,
    minOrder: 0,
    prepMin: 0,
    prepMax: 0,
    pickup: true,
    team: [{ id: 'tk1', name: 'Nile Gold', role: 'Owner', phone: '01004102201' }],
    notifications: { orderSound: false, emailSummary: true, lowStock: false },
    autoAccept: false,
    documents: [
      { id: 'doc-k1', name: 'Kennel license', expires: '2026-10-01', status: 'expired' },
      { id: 'doc-k2', name: 'Vet partnership letter', expires: '2027-01-01', status: 'valid' },
    ],
  },
}

export function getVendorSettings(storeId) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(vendorSettingsQueryKey(storeId)) ||
      cloneDemo(vendorSettingsSeed[storeId] || vendorSettingsSeed['paws-kitchen'])
    )
  }
  const seed = vendorSettingsSeed[storeId] || vendorSettingsSeed['paws-kitchen']
  const overlay = vendorSettingsByStore[storeId]
  return cloneDemo({ ...seed, ...(overlay || {}) })
}

export function saveVendorSettings(storeId, patch) {
  if (useLiveBackend()) {
    return VendorService.updateStoreSettings(storeId, patch).then(async () => {
      const settings = await VendorService.getStoreSettings(storeId)
      queryClient.setQueryData(vendorSettingsQueryKey(storeId), settings)
      notify()
      return settings
    })
  }
  const current = getVendorSettings(storeId)
  vendorSettingsByStore[storeId] = { ...current, ...patch }
  notify()
  return getVendorSettings(storeId)
}

/* ——— Notifications ——— */

const seedVendorNotifications = [
  {
    id: 'vn-1',
    storeId: 'paws-kitchen',
    type: 'order',
    title: 'New order #PZ-20418',
    titleAr: 'طلب جديد #PZ-20418',
    body: 'Nour · 3 items · 420 EGP',
    bodyAr: 'نور · ٣ أصناف · ٤٢٠ ج.م',
    to: '/vendor/orders/vo-1042',
    createdAt: '2m ago',
    createdAtAr: 'منذ دقيقتين',
    read: false,
  },
  {
    id: 'vn-2',
    storeId: 'paws-kitchen',
    type: 'order',
    title: 'New order #PZ-20417',
    titleAr: 'طلب جديد #PZ-20417',
    body: 'Omar · 2 items · 400 EGP',
    bodyAr: 'عمر · صنفان · ٤٠٠ ج.م',
    to: '/vendor/orders/vo-1041',
    createdAt: '8m ago',
    createdAtAr: 'منذ ٨ دقائق',
    read: false,
  },
  {
    id: 'vn-3',
    storeId: 'paws-kitchen',
    type: 'stock',
    title: 'Low stock: Salmon kitty bowl',
    titleAr: 'مخزون منخفض: وعاء سلمون للقطط',
    body: '4 portions left',
    bodyAr: 'تبقّى ٤ حصص',
    to: '/vendor/inventory',
    createdAt: '25m ago',
    createdAtAr: 'منذ ٢٥ دقيقة',
    read: false,
  },
  {
    id: 'vn-4',
    storeId: 'paws-kitchen',
    type: 'review',
    title: 'New review · 4★',
    titleAr: 'تقييم جديد · ٤★',
    body: 'Omar K. left feedback',
    bodyAr: 'عمر ك. ترك تقييمًا',
    to: '/vendor/reviews',
    createdAt: '1h ago',
    createdAtAr: 'منذ ساعة',
    read: true,
  },
  {
    id: 'vn-5',
    storeId: 'paws-kitchen',
    type: 'payout',
    title: 'Payout sent',
    titleAr: 'تم إرسال الدفعة',
    body: '35,436 EGP · •••• 4821',
    bodyAr: '٣٥٬٤٣٦ ج.م · •••• ٤٨٢١',
    to: '/vendor/payouts',
    createdAt: 'Yesterday',
    createdAtAr: 'أمس',
    read: true,
  },
  {
    id: 'vn-m1',
    storeId: 'pet-mart',
    type: 'order',
    title: 'New order #PZ-30112',
    titleAr: 'طلب جديد #PZ-30112',
    body: 'Youssef · 1 item · 280 EGP',
    bodyAr: 'يوسف · صنف واحد · ٢٨٠ ج.م',
    to: '/vendor/orders',
    createdAt: '12m ago',
    createdAtAr: 'منذ ١٢ دقيقة',
    read: false,
  },
]

export function pushVendorNotification(partial) {
  const row = {
    id: partial.id || `vn-${Date.now()}`,
    storeId: partial.storeId,
    type: partial.type || 'system',
    title: partial.title || 'Petze',
    titleAr: partial.titleAr || partial.title || '',
    body: partial.body || '',
    bodyAr: partial.bodyAr || partial.body || '',
    to: partial.to || '/vendor',
    createdAt: partial.createdAt || 'Just now',
    createdAtAr: partial.createdAtAr || 'الآن',
    read: false,
  }
  vendorNotifications = [row, ...vendorNotifications]
  notify()
  return row
}

export function getVendorNotifications(storeId) {
  return vendorNotifications.filter((n) => n.storeId === storeId)
}

export function getVendorUnreadCount(storeId) {
  return getVendorNotifications(storeId).filter((n) => !n.read).length
}

export function markVendorNotificationRead(id) {
  const found = vendorNotifications.find((n) => n.id === id)
  if (found && !found.read) {
    found.read = true
    notify()
  }
}

export function markAllVendorNotificationsRead(storeId) {
  let changed = false
  vendorNotifications.forEach((n) => {
    if (n.storeId === storeId && !n.read) {
      n.read = true
      changed = true
    }
  })
  if (changed) notify()
}

/* ——— Promotions ——— */

const seedVendorPromotions = [
  {
    id: 'promo-pk-1',
    storeId: 'paws-kitchen',
    code: 'PAWS20',
    title: '20% off first order',
    titleAr: 'خصم ٢٠٪ على أول طلب',
    type: 'percent',
    value: 20,
    minOrder: 0,
    appliesTo: 'all',
    categories: [],
    products: [],
    newCustomersOnly: true,
    startDate: '2026-11-01',
    endDate: '2026-12-31',
    usageLimit: 500,
    usageCount: 186,
    enabled: true,
    status: 'active',
    offerLabel: '20% off first order',
    offerLabelAr: 'خصم ٢٠٪ على أول طلب',
  },
  {
    id: 'promo-pk-2',
    storeId: 'paws-kitchen',
    code: '',
    title: 'Free delivery over 300',
    titleAr: 'توصيل مجاني فوق ٣٠٠',
    type: 'free_delivery',
    value: 0,
    minOrder: 300,
    appliesTo: 'all',
    categories: [],
    products: [],
    newCustomersOnly: false,
    startDate: '2026-10-01',
    endDate: '2026-12-31',
    usageLimit: 0,
    usageCount: 412,
    enabled: true,
    status: 'active',
    offerLabel: 'Free delivery over 300 EGP',
    offerLabelAr: 'توصيل مجاني فوق ٣٠٠ ج.م',
  },
  {
    id: 'promo-pk-3',
    storeId: 'paws-kitchen',
    code: 'WEEK50',
    title: '50 EGP off weekend',
    titleAr: 'خصم ٥٠ ج.م في نهاية الأسبوع',
    type: 'fixed',
    value: 50,
    minOrder: 200,
    appliesTo: 'all',
    categories: [],
    products: [],
    newCustomersOnly: false,
    startDate: '2026-11-20',
    endDate: '2026-11-22',
    usageLimit: 100,
    usageCount: 0,
    enabled: true,
    status: 'scheduled',
    offerLabel: '50 EGP off weekend',
    offerLabelAr: 'خصم ٥٠ ج.م نهاية الأسبوع',
  },
  {
    id: 'promo-pk-4',
    storeId: 'paws-kitchen',
    code: 'TREAT2GET1',
    title: 'Buy 2 get 1 treats',
    titleAr: 'اشترِ ٢ واحصل على ١ من الحلويات',
    type: 'bogo',
    value: 1,
    buyQty: 2,
    getQty: 1,
    minOrder: 0,
    appliesTo: 'categories',
    categories: ['treats'],
    products: [],
    newCustomersOnly: false,
    startDate: '2026-09-01',
    endDate: '2026-10-15',
    usageLimit: 200,
    usageCount: 200,
    enabled: false,
    status: 'ended',
    offerLabel: 'Buy 2 get 1 on treats',
    offerLabelAr: 'اشترِ ٢ واحصل على ١ على الحلويات',
  },
  {
    id: 'promo-pm-1',
    storeId: 'pet-mart',
    code: 'TOY15',
    title: '15% off toys',
    titleAr: 'خصم ١٥٪ على الألعاب',
    type: 'percent',
    value: 15,
    minOrder: 100,
    appliesTo: 'categories',
    categories: ['toys'],
    products: [],
    newCustomersOnly: false,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    usageLimit: 300,
    usageCount: 54,
    enabled: true,
    status: 'active',
    offerLabel: '15% off toys',
    offerLabelAr: 'خصم ١٥٪ على الألعاب',
  },
]

const vendorStored = loadDemo(DEMO_STORAGE_KEYS.vendor, null)

export let openByStore = vendorStored?.openByStore
  ? { ...seedOpenByStore, ...vendorStored.openByStore }
  : { ...seedOpenByStore }
export let statusByStore = vendorStored?.statusByStore
  ? { ...seedStatusByStore, ...vendorStored.statusByStore }
  : { ...seedStatusByStore }
export let nextSimNumber = vendorStored?.nextSimNumber ?? 20450
export let soundEnabled = vendorStored?.soundEnabled ?? true
export let kitchenCapacityByStore = vendorStored?.kitchenCapacityByStore
  ? cloneDemo(vendorStored.kitchenCapacityByStore)
  : cloneDemo(seedKitchenCapacityByStore)
function hydrateVendorLiveOrders(stored) {
  if (!Array.isArray(stored) || !stored.length) return cloneDemo(seedVendorLiveOrders)
  const pharmacySeed = buildPharmacyOrders({ order, line, minsAgo })
  const pharmacyIds = new Set(pharmacySeed.map((o) => o.id))
  const kept = stored.filter((o) => o.storeId !== 'nile-pharmacy' && !pharmacyIds.has(o.id))
  const simPharmacy = stored.filter(
    (o) => o.storeId === 'nile-pharmacy' && !pharmacyIds.has(o.id) && String(o.id).startsWith('vo-sim-'),
  )
  return cloneDemo([...pharmacySeed, ...simPharmacy, ...kept])
}

export let vendorLiveOrders = hydrateVendorLiveOrders(vendorStored?.vendorLiveOrders)
export let vendorStoreReviews = Array.isArray(vendorStored?.vendorStoreReviews)
  ? vendorStored.vendorStoreReviews
  : cloneDemo(seedVendorStoreReviewsList)
export let vendorNotifications = Array.isArray(vendorStored?.vendorNotifications)
  ? vendorStored.vendorNotifications
  : cloneDemo(seedVendorNotifications)
export let vendorPromotions = Array.isArray(vendorStored?.vendorPromotions)
  ? vendorStored.vendorPromotions
  : cloneDemo(seedVendorPromotions)
export let vendorSettingsByStore = vendorStored?.vendorSettingsByStore
  ? cloneDemo(vendorStored.vendorSettingsByStore)
  : {}

seedVendorStoreReviews(vendorStoreReviews)

function promoStatusOf(promo) {
  const today = '2026-11-14'
  if (promo.endDate < today) return 'ended'
  if (promo.startDate > today) return 'scheduled'
  return 'active'
}

export function getVendorPromotions(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorPromosQueryKey(storeId)) || []
  }
  return vendorPromotions
    .filter((p) => p.storeId === storeId)
    .map((p) => ({ ...p, status: promoStatusOf(p) }))
}

export function getVendorPromotion(storeId, promoId) {
  if (useLiveBackend()) {
    const list = queryClient.getQueryData(vendorPromosQueryKey(storeId)) || []
    return list.find((p) => p.id === promoId) || null
  }
  const found = vendorPromotions.find((p) => p.id === promoId && p.storeId === storeId)
  return found ? { ...found, status: promoStatusOf(found) } : null
}

export function toggleVendorPromotion(promoId, enabled) {
  if (useLiveBackend()) {
    return VendorService.togglePromotion(promoId, enabled).then(() => {
      const caches = queryClient.getQueriesData({ queryKey: ['vendor-promos'] })
      caches.forEach(([key, list]) => {
        if (!Array.isArray(list)) return
        queryClient.setQueryData(
          key,
          list.map((p) => (p.id === promoId ? { ...p, enabled: Boolean(enabled) } : p)),
        )
      })
      notify()
      return { id: promoId, enabled: Boolean(enabled) }
    })
  }
  const found = vendorPromotions.find((p) => p.id === promoId)
  if (!found) return null
  found.enabled = Boolean(enabled)
  found.status = promoStatusOf(found)
  notify()
  return { ...found }
}

export function saveVendorPromotion(storeId, draft) {
  if (useLiveBackend()) {
    return VendorService.savePromotion(storeId, draft).then(async () => {
      const list = await VendorService.listPromotions(storeId)
      queryClient.setQueryData(vendorPromosQueryKey(storeId), list)
      notify()
      return list.find((p) => p.code === String(draft.code || '').trim().toUpperCase()) || list[0]
    })
  }
  const id = draft.id || `promo-${Date.now()}`
  const existing = vendorPromotions.find((p) => p.id === id)
  const code = String(draft.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  if (code) {
    const clash = vendorPromotions.find(
      (p) => p.storeId === storeId && p.id !== id && p.code && p.code === code,
    )
    if (clash) {
      const err = new Error('PROMO_CODE_EXISTS')
      err.code = 'PROMO_CODE_EXISTS'
      throw err
    }
  }
  const next = {
    id,
    storeId,
    code,
    title: draft.title || 'Promotion',
    titleAr: draft.titleAr || '',
    type: draft.type || 'percent',
    value: Number(draft.value) || 0,
    buyQty: Number(draft.buyQty) || 2,
    getQty: Number(draft.getQty) || 1,
    minOrder: Number(draft.minOrder) || 0,
    appliesTo: draft.appliesTo || 'all',
    categories: draft.categories || [],
    products: draft.products || [],
    newCustomersOnly: Boolean(draft.newCustomersOnly),
    startDate: draft.startDate,
    endDate: draft.endDate,
    usageLimit: Number(draft.usageLimit) || 0,
    usageCount: existing?.usageCount || 0,
    enabled: draft.enabled !== false,
    offerLabel: draft.offerLabel || draft.title || 'Promotion',
    offerLabelAr: draft.offerLabelAr || draft.titleAr || '',
  }
  next.status = promoStatusOf(next)
  if (existing) {
    Object.assign(existing, next)
  } else {
    vendorPromotions = [next, ...vendorPromotions]
  }
  notify()
  return { ...next }
}

/**
 * Validate a cart promo code against vendor promotions for a store.
 * Falls back to global cartPromos when no vendor code matches.
 */
export function validateCartPromoCode(storeId, code, subtotal = 0) {
  const normalized = String(code || '')
    .trim()
    .toUpperCase()
  if (!normalized) return { ok: false, error: 'empty' }

  const vendorMatch = vendorPromotions.find(
    (p) => p.storeId === storeId && p.code && p.code === normalized,
  )
  if (vendorMatch) {
    const status = promoStatusOf(vendorMatch)
    if (!vendorMatch.enabled || status !== 'active') {
      return { ok: false, error: 'inactive' }
    }
    if (vendorMatch.usageLimit > 0 && vendorMatch.usageCount >= vendorMatch.usageLimit) {
      return { ok: false, error: 'limit' }
    }
    if (subtotal < (vendorMatch.minOrder || 0)) {
      return { ok: false, error: 'minOrder', minOrder: vendorMatch.minOrder }
    }
    if (vendorMatch.type === 'free_delivery' || vendorMatch.type === 'bogo') {
      return { ok: false, error: 'unsupported' }
    }
    return {
      ok: true,
      promo: {
        code: vendorMatch.code,
        label: vendorMatch.offerLabel || vendorMatch.code,
        type: vendorMatch.type === 'fixed' ? 'fixed' : 'percent',
        value: vendorMatch.value,
        storeId,
      },
    }
  }

  return { ok: false, error: 'notFound', fallback: true }
}

export function getActiveVendorOfferLabels(storeId, locale = 'en') {
  return getVendorPromotions(storeId)
    .filter((p) => p.status === 'active' && p.enabled)
    .map((p) => (locale === 'ar' && p.offerLabelAr ? p.offerLabelAr : p.offerLabel))
}

/* ——— Help FAQ ——— */

export const vendorHelpFaqs = [
  {
    id: 'faq-orders',
    category: 'orders',
    q: 'How do I accept or reject a new order?',
    qAr: 'كيف أقبل أو أرفض طلبًا جديدًا؟',
    a: 'Open Orders, pick a New card, then Accept or Reject. You can also act from the Dashboard attention list.',
    aAr: 'افتح الطلبات، اختر بطاقة جديدة، ثم اقبل أو ارفض. يمكنك أيضًا التصرف من قائمة الانتباه في لوحة التحكم.',
  },
  {
    id: 'faq-prep',
    category: 'orders',
    q: 'How do prep times work?',
    qAr: 'كيف تعمل أوقات التجهيز؟',
    a: 'Set a prep range in Settings → Delivery. Customers see the estimate on your store page.',
    aAr: 'اضبط نطاق التجهيز من الإعدادات ← التوصيل. يرى العملاء التقدير على صفحة متجرك.',
  },
  {
    id: 'faq-menu',
    category: 'menu',
    q: 'How do I mark an item sold out?',
    qAr: 'كيف أضع علامة نفاد على صنف؟',
    a: 'Go to Menu, open the product, and turn availability off — or use the quick toggle on the menu card.',
    aAr: 'اذهب إلى القائمة، افتح المنتج، وأوقف التوفر — أو استخدم التبديل السريع على بطاقة القائمة.',
  },
  {
    id: 'faq-photos',
    category: 'menu',
    q: 'Can I reorder product photos?',
    qAr: 'هل يمكنني إعادة ترتيب صور المنتج؟',
    a: 'Yes. In product edit, drag photos in the picker — the first image is the cover.',
    aAr: 'نعم. في تعديل المنتج اسحب الصور في أداة الرفع — الصورة الأولى هي الغلاف.',
  },
  {
    id: 'faq-payouts',
    category: 'payouts',
    q: 'When do I get paid?',
    qAr: 'متى أستلم أموالي؟',
    a: 'Weekly payouts land on the scheduled date shown under Payouts. You can also request an express payout when balance allows.',
    aAr: 'تصل الدفعات الأسبوعية في التاريخ الظاهر تحت المدفوعات. يمكنك أيضًا طلب سحب سريع عند توفر الرصيد.',
  },
  {
    id: 'faq-commission',
    category: 'payouts',
    q: 'What is Petze commission?',
    qAr: 'ما هي عمولة بيتزي؟',
    a: 'Petze takes a platform fee from each order (typically 12%). You see it broken down on every payout statement.',
    aAr: 'تأخذ بيتزي رسوم منصة من كل طلب (عادة ١٢٪). تظهر مفصّلة في كل كشف دفعة.',
  },
  {
    id: 'faq-ratings',
    category: 'ratings',
    q: 'Should I reply to reviews?',
    qAr: 'هل يجب أن أرد على التقييمات؟',
    a: 'Yes — public replies build trust. Use Reviews to filter “Needs reply” and answer politely.',
    aAr: 'نعم — الردود العامة تبني الثقة. استخدم التقييمات لتصفية «يحتاج ردًا» وأجب بأدب.',
  },
  {
    id: 'faq-report',
    category: 'ratings',
    q: 'How do I report an unfair review?',
    qAr: 'كيف أبلّغ عن تقييم غير عادل؟',
    a: 'Open the review and tap Report review. Petze support will check it within 48 hours.',
    aAr: 'افتح التقييم واضغط الإبلاغ عن التقييم. يراجعه دعم بيتزي خلال ٤٨ ساعة.',
  },
]

registerDemoReload(DEMO_STORAGE_KEYS.vendor, (data) => {
  if (!data || typeof data !== 'object') return
  if (data.openByStore) openByStore = { ...seedOpenByStore, ...data.openByStore }
  if (data.statusByStore) statusByStore = { ...seedStatusByStore, ...data.statusByStore }
  if (typeof data.nextSimNumber === 'number') nextSimNumber = data.nextSimNumber
  if (typeof data.soundEnabled === 'boolean') soundEnabled = data.soundEnabled
  if (data.kitchenCapacityByStore) kitchenCapacityByStore = cloneDemo(data.kitchenCapacityByStore)
  if (Array.isArray(data.vendorLiveOrders)) {
    vendorLiveOrders = hydrateVendorLiveOrders(data.vendorLiveOrders)
  }
  if (Array.isArray(data.vendorStoreReviews)) vendorStoreReviews = data.vendorStoreReviews
  if (Array.isArray(data.vendorNotifications)) vendorNotifications = data.vendorNotifications
  if (Array.isArray(data.vendorPromotions)) vendorPromotions = data.vendorPromotions
  if (data.vendorSettingsByStore) vendorSettingsByStore = cloneDemo(data.vendorSettingsByStore)
  emitVendor()
})
