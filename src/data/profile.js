import { getPetSummaries } from './pets.js'
import { AREAS } from '../utils/areas.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import {
  fetchMyReviewsLive,
  myReviewsQueryKey,
} from './reviews.js'
import {
  fetchNotificationSettingsLive,
  updateNotificationSettingsLive,
} from './notifications.js'

const STORAGE_KEY = 'petze.profile'
const listeners = new Set()

export const profileAreas = AREAS.filter((a) => !['digla', 'cairo', 'new-maadi'].includes(a.id)).map(
  (a) => a.en,
)

export const addressLabels = ['Home', 'Work', 'Other']

export const avatarPool = [
  '/photos/avatar.jpg',
  '/photos/seller1.jpg',
  '/photos/seller2.jpg',
  '/photos/seller4.jpg',
  '/photos/vet-hana.jpg',
]

const seedProfile = {
  id: 'jana',
  firstName: 'Jana',
  lastName: 'Gaber',
  phone: '+20 114 112 0002',
  email: 'jana@petze.app',
  area: 'Maadi',
  memberSince: '2026',
  avatar: '/photos/avatar.jpg',
  verified: true,
  stats: [
    { label: 'Pets', value: 2 },
    { label: 'Orders', value: 5 },
    { label: 'Listings', value: 3 },
  ],
}

const seedAddresses = [
  {
    id: 'home',
    label: 'Home',
    area: 'Maadi',
    street: 'St. 9',
    building: '12',
    floor: '4',
    apartment: '4',
    landmark: 'Near the bakery',
    isDefault: true,
    mapImage: '/photos/food-b.jpg',
    phone: '+20 114 112 0002',
    outOfZone: false,
  },
  {
    id: 'work',
    label: 'Work',
    area: '6th of October',
    street: 'Smart Village Rd',
    building: 'B2',
    floor: '1',
    apartment: 'Reception',
    landmark: 'Gate 3',
    isDefault: false,
    mapImage: '/photos/food-c.jpg',
    phone: '+20 114 112 0002',
    outOfZone: false,
  },
  {
    id: 'new-cairo',
    label: 'Other',
    area: 'New Cairo',
    street: 'Rehab City, Phase 2',
    building: 'Villa 18',
    floor: '',
    apartment: '',
    landmark: 'White gate · Corner villa',
    isDefault: false,
    mapImage: '/photos/food-d.jpg',
    phone: '+20 100 555 2211',
    outOfZone: true,
  },
]

const seedNotificationSettings = {
  orders: {
    updates: true,
    tracking: true,
  },
  sosLost: {
    nearbyLost: true,
    sosAlerts: true,
  },
  pets: {
    vaccination: true,
    health: true,
  },
  marketplace: {
    messages: true,
    listingActivity: true,
  },
  offers: {
    promos: false,
  },
  quietHours: {
    enabled: false,
    from: '22:00',
    to: '07:00',
  },
}

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

const seedPaymentMethods = [
  {
    id: 'cash',
    type: 'cash',
    title: 'Cash on delivery',
    subtitle: 'Pay when your order arrives',
    isDefault: false,
    removable: false,
  },
  {
    id: 'card-4417',
    type: 'card',
    brand: 'Visa',
    last4: '4417',
    expiry: '08/28',
    title: 'Visa ·· 4417',
    subtitle: 'Expires 08/28',
    isDefault: true,
    removable: true,
  },
  {
    id: 'wallet',
    type: 'wallet',
    title: 'Petze Wallet',
    subtitle: null,
    isDefault: false,
    removable: false,
  },
  {
    id: 'instapay',
    type: 'instapay',
    title: 'Instapay',
    subtitle: 'Instant bank transfer',
    isDefault: false,
    removable: false,
  },
  {
    id: 'vodafone-cash',
    type: 'vodafone-cash',
    title: 'Vodafone Cash',
    subtitle: 'Mobile wallet',
    isDefault: false,
    removable: false,
  },
]

const seedWallet = {
  balance: 120,
  currency: 'EGP',
  transactions: [
    {
      id: 'tx1',
      type: 'cashback',
      title: 'Order cashback · Paws Kitchen',
      amount: 15,
      date: '2026-11-11',
      dateLabel: '11 Nov 2026',
    },
    {
      id: 'tx2',
      type: 'payment',
      title: 'Order · Pet Mart Maadi',
      amount: -86,
      date: '2026-11-11',
      dateLabel: '11 Nov 2026',
    },
    {
      id: 'tx3',
      type: 'refund',
      title: 'Refund · Royal Kennels',
      amount: 45,
      date: '2026-11-08',
      dateLabel: '8 Nov 2026',
    },
    {
      id: 'tx4',
      type: 'payment',
      title: 'Vaccine booking hold',
      amount: -50,
      date: '2026-11-05',
      dateLabel: '5 Nov 2026',
    },
    {
      id: 'tx5',
      type: 'cashback',
      title: 'Welcome bonus',
      amount: 20,
      date: '2026-11-01',
      dateLabel: '1 Nov 2026',
    },
  ],
}

const seedSaved = {
  listings: ['golden', 'husky', 'scottish', 'swap-lab'],
  stores: ['paws-kitchen', 'pet-mart'],
  services: ['vet-paws', 'groom-fluff', 'board-happy'],
  places: ['park-degla', 'cafe-pawfee', 'day-fayoum'],
}

const seedMyReviews = [
  {
    id: 'my-rev-1',
    type: 'provider',
    targetId: 'vet-paws',
    businessName: 'Paws & Claws Clinic',
    businessPhoto: '/photos/clinic1.jpg',
    verified: true,
    rating: 5,
    date: '12 Oct 2026',
    text: 'Very professional and kind with Luna. Clear explanations and fair pricing.',
    photos: ['/photos/husky1.jpg'],
    tags: ['Gentle with pets', 'Clear pricing'],
    anonymous: false,
  },
  {
    id: 'my-rev-2',
    type: 'store',
    targetId: 'paws-kitchen',
    businessName: 'Paws Kitchen',
    businessPhoto: '/photos/seller1.jpg',
    verified: true,
    rating: 4,
    date: '3 Oct 2026',
    text: 'Food arrived hot and fresh. Packaging could be a bit sturdier.',
    photos: [],
    tags: ['Fresh products', 'Fast delivery'],
    anonymous: false,
  },
]

function writeStore() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        profile,
        addresses,
        notificationSettings,
        paymentMethods,
        wallet,
        saved,
        myReviews,
        deletedMyReviewIds,
        appSettings,
      }),
    )
  } catch {
    /* ignore */
  }
}

const stored = readStore()
let profile = { ...seedProfile, ...(stored?.profile || {}) }
let addresses = Array.isArray(stored?.addresses) ? stored.addresses : seedAddresses.map((item) => ({ ...item }))
let notificationSettings = {
  ...seedNotificationSettings,
  ...(stored?.notificationSettings || {}),
  orders: { ...seedNotificationSettings.orders, ...(stored?.notificationSettings?.orders || {}) },
  sosLost: { ...seedNotificationSettings.sosLost, ...(stored?.notificationSettings?.sosLost || {}) },
  pets: { ...seedNotificationSettings.pets, ...(stored?.notificationSettings?.pets || {}) },
  marketplace: {
    ...seedNotificationSettings.marketplace,
    ...(stored?.notificationSettings?.marketplace || {}),
  },
  offers: { ...seedNotificationSettings.offers, ...(stored?.notificationSettings?.offers || {}) },
  quietHours: {
    ...seedNotificationSettings.quietHours,
    ...(stored?.notificationSettings?.quietHours || {}),
  },
}
let paymentMethods = Array.isArray(stored?.paymentMethods)
  ? stored.paymentMethods
  : seedPaymentMethods.map((item) => ({ ...item }))
let wallet = {
  ...seedWallet,
  ...(stored?.wallet || {}),
  transactions: Array.isArray(stored?.wallet?.transactions)
    ? stored.wallet.transactions
    : seedWallet.transactions.map((item) => ({ ...item })),
}
let saved = {
  listings: Array.isArray(stored?.saved?.listings) ? stored.saved.listings : [...seedSaved.listings],
  stores: Array.isArray(stored?.saved?.stores) ? stored.saved.stores : [...seedSaved.stores],
  services: Array.isArray(stored?.saved?.services) ? stored.saved.services : [...seedSaved.services],
  places: Array.isArray(stored?.saved?.places)
    ? stored.saved.places.map((item) => (typeof item === 'string' ? item : item.id)).filter(Boolean)
    : [...seedSaved.places],
}
let myReviews = Array.isArray(stored?.myReviews)
  ? stored.myReviews
  : seedMyReviews.map((item) => ({ ...item }))
let deletedMyReviewIds = Array.isArray(stored?.deletedMyReviewIds) ? stored.deletedMyReviewIds : []
let appSettings = {
  darkMode: false,
  showPhoneOnListings: false,
  ...(stored?.appSettings || {}),
}

// SOS alerts stay on
notificationSettings.sosLost.sosAlerts = true

const snapshots = {
  checkoutAddresses: [],
  paymentMethods: [],
  checkoutPaymentMethods: [],
  wallet: null,
  savedIds: null,
  myReviews: [],
  accountRows: [],
  appSettings: null,
}

function buildPaymentMethodsSnapshot() {
  return paymentMethods.map((item) =>
    item.type === 'wallet'
      ? { ...item, subtitle: `Balance ${wallet.balance} ${wallet.currency}` }
      : { ...item },
  )
}

function buildCheckoutPaymentMethodsSnapshot(methods) {
  return methods
    .filter((item) => ['cash', 'card', 'wallet'].includes(item.type))
    .map((item) => ({
      id: item.id,
      type: item.type === 'card' ? 'card' : item.type,
      title: item.type === 'card' ? `${item.brand} ·· ${item.last4}` : item.title,
      subtitle: item.type === 'wallet' ? item.subtitle : item.type === 'card' ? item.brand : null,
      last4: item.last4,
      balance: item.type === 'wallet' ? wallet.balance : undefined,
    }))
}

function buildAccountRowsSnapshot() {
  const defaultAddress = addresses.find((item) => item.isDefault) || addresses[0] || null
  const defaultCard = paymentMethods.find((item) => item.isDefault && item.type === 'card')
  const paymentValue = defaultCard
    ? `${defaultCard.brand} ·· ${defaultCard.last4}, Wallet`
    : 'Cash, Wallet'
  return [
    {
      id: 'addresses',
      label: 'Addresses',
      value: defaultAddress ? formatAddressLine(defaultAddress) : 'Add an address',
      to: '/profile/addresses',
      icon: 'pin',
    },
    {
      id: 'payments',
      label: 'Payment methods',
      value: paymentValue,
      to: '/profile/payments',
      icon: 'card',
    },
    {
      id: 'wallet',
      label: 'Petze Wallet',
      value: `${wallet.balance} ${wallet.currency}`,
      to: '/profile/wallet',
      icon: 'wallet',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      value: null,
      to: '/notifications/settings',
      icon: 'bell',
    },
    {
      id: 'language',
      label: 'Language',
      value: null,
      to: '/profile/language',
      icon: 'globe',
    },
  ]
}

function rebuildSnapshots() {
  snapshots.checkoutAddresses = addresses.map(toCheckoutAddress)
  snapshots.paymentMethods = buildPaymentMethodsSnapshot()
  snapshots.checkoutPaymentMethods = buildCheckoutPaymentMethodsSnapshot(snapshots.paymentMethods)
  snapshots.wallet = {
    balance: wallet.balance,
    currency: wallet.currency,
    transactions: [...wallet.transactions],
  }
  snapshots.savedIds = {
    listings: [...saved.listings],
    stores: [...saved.stores],
    services: [...saved.services],
    places: [...saved.places],
  }
  snapshots.myReviews = myReviews
    .filter((item) => !deletedMyReviewIds.includes(item.id))
    .map((item) => ({ ...item }))
  snapshots.accountRows = buildAccountRowsSnapshot()
  snapshots.appSettings = { ...appSettings }
}

function notify() {
  rebuildSnapshots()
  listeners.forEach((listener) => listener())
}

export function subscribeProfile(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getProfile() {
  return profile
}

/** @deprecated use getProfile — kept for existing Profile.jsx imports */
export const profileUser = {
  get id() {
    return profile.id
  },
  get name() {
    return fullName(profile)
  },
  get phone() {
    return profile.phone
  },
  get memberSince() {
    return profile.memberSince
  },
  get avatar() {
    return profile.avatar
  },
  get verified() {
    return profile.verified
  },
  get stats() {
    return profile.stats
  },
  get email() {
    return profile.email
  },
  get area() {
    return profile.area
  },
}

export function fullName(user = profile) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'Petze member'
}

export function updateProfile(patch) {
  profile = { ...profile, ...patch }
  writeStore()
  notify()
  return profile
}

export function getAddresses() {
  return addresses
}

export function getAddress(id) {
  return addresses.find((item) => item.id === id) || null
}

export function getDefaultAddress() {
  return addresses.find((item) => item.isDefault) || addresses[0] || null
}

export function formatAddressLine(address) {
  if (!address) return ''
  const parts = [
    address.area,
    address.street,
    address.building ? `Building ${address.building}` : null,
    address.apartment ? `Apt ${address.apartment}` : null,
  ].filter(Boolean)
  return parts.join(', ')
}

export function formatAddressDetail(address) {
  if (!address) return ''
  return [address.floor ? `Floor ${address.floor}` : null, address.landmark]
    .filter(Boolean)
    .join(' · ')
}

export function toCheckoutAddress(address) {
  if (!address) return null
  return {
    id: address.id,
    label: address.label,
    area: address.area || '',
    street: address.street || '',
    building: address.building || '',
    line1: formatAddressLine(address),
    line: formatAddressLine(address),
    detail: formatAddressDetail(address),
    mapImage: address.mapImage || '/photos/food-b.jpg',
    phone: address.phone || profile.phone,
    outOfZone: Boolean(address.outOfZone),
  }
}

/** Short display name for vendor cards, e.g. "Jana G." */
export function shortDisplayName(user = profile) {
  const first = String(user?.firstName || '').trim() || 'Customer'
  const last = String(user?.lastName || '').trim()
  if (!last) return first
  return `${first} ${last[0].toUpperCase()}.`
}

export function getCheckoutAddresses() {
  return snapshots.checkoutAddresses
}

export function emptyAddressForm() {
  return {
    label: 'Home',
    area: profile.area || 'Maadi',
    street: '',
    building: '',
    floor: '',
    apartment: '',
    landmark: '',
    isDefault: addresses.length === 0,
    mapImage: '/photos/food-b.jpg',
    phone: profile.phone,
    outOfZone: false,
  }
}

export function saveAddress(form, existingId = null) {
  const next = {
    id: existingId || `addr-${Date.now().toString(36)}`,
    label: form.label || 'Other',
    area: form.area.trim(),
    street: form.street.trim(),
    building: form.building.trim(),
    floor: String(form.floor || '').trim(),
    apartment: String(form.apartment || '').trim(),
    landmark: String(form.landmark || '').trim(),
    isDefault: Boolean(form.isDefault),
    mapImage: form.mapImage || '/photos/food-b.jpg',
    lat: typeof form.lat === 'number' ? form.lat : null,
    lng: typeof form.lng === 'number' ? form.lng : null,
    phone: form.phone || profile.phone,
    outOfZone: Boolean(form.outOfZone),
  }

  if (existingId) {
    addresses = addresses.map((item) => (item.id === existingId ? { ...item, ...next, id: existingId } : item))
  } else {
    addresses = [...addresses, next]
  }

  if (next.isDefault) {
    addresses = addresses.map((item) => ({ ...item, isDefault: item.id === next.id }))
  } else if (!addresses.some((item) => item.isDefault) && addresses[0]) {
    addresses = addresses.map((item, index) => ({ ...item, isDefault: index === 0 }))
  }

  writeStore()
  notify()
  return getAddress(next.id)
}

export function setDefaultAddress(id) {
  if (!addresses.some((item) => item.id === id)) return addresses
  addresses = addresses.map((item) => ({ ...item, isDefault: item.id === id }))
  writeStore()
  notify()
  return addresses
}

export function deleteAddress(id) {
  const wasDefault = addresses.find((item) => item.id === id)?.isDefault
  addresses = addresses.filter((item) => item.id !== id)
  if (wasDefault && addresses[0]) {
    addresses = addresses.map((item, index) => ({ ...item, isDefault: index === 0 }))
  }
  writeStore()
  notify()
  return addresses
}

export function getNotificationSettings() {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(['notification-settings']) || notificationSettings
    )
  }
  return notificationSettings
}

export function updateNotificationSettings(patch) {
  if (useLiveBackend()) {
    return updateNotificationSettingsLive(patch).then((next) => {
      queryClient.setQueryData(['notification-settings'], next)
      return next
    })
  }
  notificationSettings = {
    ...notificationSettings,
    ...patch,
    orders: { ...notificationSettings.orders, ...(patch.orders || {}) },
    sosLost: {
      ...notificationSettings.sosLost,
      ...(patch.sosLost || {}),
      sosAlerts: true,
    },
    pets: { ...notificationSettings.pets, ...(patch.pets || {}) },
    marketplace: { ...notificationSettings.marketplace, ...(patch.marketplace || {}) },
    offers: { ...notificationSettings.offers, ...(patch.offers || {}) },
    quietHours: { ...notificationSettings.quietHours, ...(patch.quietHours || {}) },
  }
  writeStore()
  notify()
  return notificationSettings
}

export async function fetchNotificationSettings() {
  if (!useLiveBackend()) return getNotificationSettings()
  const settings = await fetchNotificationSettingsLive()
  queryClient.setQueryData(['notification-settings'], settings)
  return settings
}

function detectCardBrand(number) {
  const digits = String(number || '').replace(/\D/g, '')
  if (digits.startsWith('4')) return 'Visa'
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard'
  if (digits.startsWith('3')) return 'Amex'
  return 'Card'
}

export function getPaymentMethods() {
  return snapshots.paymentMethods
}

export function setDefaultPaymentMethod(id) {
  if (!paymentMethods.some((item) => item.id === id)) return paymentMethods
  paymentMethods = paymentMethods.map((item) => ({ ...item, isDefault: item.id === id }))
  writeStore()
  notify()
  return getPaymentMethods()
}

export function removePaymentMethod(id) {
  const target = paymentMethods.find((item) => item.id === id)
  if (!target?.removable) return getPaymentMethods()
  const wasDefault = target.isDefault
  paymentMethods = paymentMethods.filter((item) => item.id !== id)
  if (wasDefault && paymentMethods[0]) {
    paymentMethods = paymentMethods.map((item, index) => ({
      ...item,
      isDefault: index === 0,
    }))
  }
  writeStore()
  notify()
  return getPaymentMethods()
}

export function addPaymentCard({ number, expiry, name }) {
  const digits = String(number || '').replace(/\D/g, '')
  if (digits.length < 4) return null
  const last4 = digits.slice(-4)
  const brand = detectCardBrand(digits)
  const id = `card-${last4}-${Date.now().toString(36)}`
  const next = {
    id,
    type: 'card',
    brand,
    last4,
    expiry: String(expiry || '').trim() || '—',
    holderName: String(name || '').trim(),
    title: `${brand} ·· ${last4}`,
    subtitle: `Expires ${String(expiry || '').trim() || '—'}`,
    isDefault: paymentMethods.every((item) => !item.isDefault),
    removable: true,
  }
  paymentMethods = [...paymentMethods, next]
  writeStore()
  notify()
  return next
}

export function getCheckoutPaymentMethods() {
  return snapshots.checkoutPaymentMethods
}

export function getWallet() {
  return snapshots.wallet
}

export function groupWalletTransactions(transactions = wallet.transactions) {
  const groups = []
  const map = new Map()
  transactions.forEach((tx) => {
    if (!map.has(tx.date)) {
      const group = { date: tx.date, label: tx.dateLabel || tx.date, items: [] }
      map.set(tx.date, group)
      groups.push(group)
    }
    map.get(tx.date).items.push(tx)
  })
  return groups
}

export function topUpWallet(amount = 50) {
  const value = Math.max(1, Number(amount) || 50)
  wallet = {
    ...wallet,
    balance: wallet.balance + value,
    transactions: [
      {
        id: `tx-top-${Date.now().toString(36)}`,
        type: 'cashback',
        title: 'Top up',
        amount: value,
        date: new Date().toISOString().slice(0, 10),
        dateLabel: new Date().toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      },
      ...wallet.transactions,
    ],
  }
  writeStore()
  notify()
  return getWallet()
}

export function payFromWallet(amount = 20, title = 'Wallet payment') {
  const value = Math.max(1, Number(amount) || 20)
  if (wallet.balance < value) return null
  wallet = {
    ...wallet,
    balance: wallet.balance - value,
    transactions: [
      {
        id: `tx-pay-${Date.now().toString(36)}`,
        type: 'payment',
        title,
        amount: -value,
        date: new Date().toISOString().slice(0, 10),
        dateLabel: new Date().toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      },
      ...wallet.transactions,
    ],
  }
  writeStore()
  notify()
  return getWallet()
}

export function getSavedIds() {
  return snapshots.savedIds
}

export function isSaved(kind, id) {
  return (saved[kind] || []).includes(id)
}

export function unsaveItem(kind, id) {
  if (!saved[kind]) return null
  const existed = saved[kind].includes(id)
  saved = { ...saved, [kind]: saved[kind].filter((item) => item !== id) }
  writeStore()
  notify()
  return existed ? id : null
}

export function saveItem(kind, id) {
  if (!id || !saved[kind]) return null
  if (saved[kind].includes(id)) return id
  saved = { ...saved, [kind]: [id, ...saved[kind]] }
  writeStore()
  notify()
  return id
}

export function getMyReviews() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(myReviewsQueryKey) || []
  }
  return snapshots.myReviews
}

export async function fetchMyReviews() {
  if (!useLiveBackend()) return getMyReviews()
  const list = await fetchMyReviewsLive()
  const mapped = list.map((r) => ({
    id: r.id,
    type: r.type,
    targetId: r.targetId,
    businessName: r.name,
    businessPhoto: r.avatar,
    verified: false,
    rating: r.rating,
    date: r.date,
    text: r.text || '',
    photos: r.photos || [],
    tags: r.tags || [],
    anonymous: Boolean(r.anonymous),
  }))
  queryClient.setQueryData(myReviewsQueryKey, mapped)
  return mapped
}

export function getMyReview(id) {
  return getMyReviews().find((item) => item.id === id) || null
}

export function addMyReview(review) {
  if (useLiveBackend()) {
    const next = {
      id: review.id,
      type: review.type,
      targetId: review.targetId,
      businessName: review.businessName,
      businessPhoto: review.businessPhoto,
      verified: Boolean(review.verified),
      rating: review.rating,
      date: review.date,
      text: review.text || '',
      photos: [...(review.photos || [])],
      tags: [...(review.tags || [])],
      anonymous: Boolean(review.anonymous),
    }
    const prev = queryClient.getQueryData(myReviewsQueryKey) || []
    queryClient.setQueryData(myReviewsQueryKey, [next, ...prev.filter((item) => item.id !== next.id)])
    return next
  }
  const next = {
    id: review.id || `my-rev-${Date.now().toString(36)}`,
    type: review.type,
    targetId: review.targetId,
    businessName: review.businessName,
    businessPhoto: review.businessPhoto,
    verified: Boolean(review.verified),
    rating: review.rating,
    date: review.date,
    text: review.text || '',
    photos: [...(review.photos || [])],
    tags: [...(review.tags || [])],
    anonymous: Boolean(review.anonymous),
  }
  myReviews = [next, ...myReviews.filter((item) => item.id !== next.id)]
  deletedMyReviewIds = deletedMyReviewIds.filter((id) => id !== next.id)
  writeStore()
  notify()
  return next
}

export function updateMyReview(id, patch) {
  if (!myReviews.some((item) => item.id === id)) return null
  myReviews = myReviews.map((item) =>
    item.id === id
      ? {
          ...item,
          ...patch,
          id,
          photos: patch.photos ? [...patch.photos] : item.photos,
          tags: patch.tags ? [...patch.tags] : item.tags,
        }
      : item,
  )
  writeStore()
  notify()
  return getMyReview(id)
}

export function deleteMyReview(id) {
  myReviews = myReviews.filter((item) => item.id !== id)
  deletedMyReviewIds = [...new Set([...deletedMyReviewIds, id])]
  writeStore()
  notify()
  return getMyReviews()
}

/** Prefer getMyPets() — live mode is async/cache-backed. */
export function getMyPets() {
  return getPetSummaries()
}

/** @deprecated sync snapshot; use getMyPets() / useQuery(['pets']) in live mode */
export const myPets = getPetSummaries()

export const activityRows = [
  { id: 'orders', label: 'My orders', value: '5', to: '/orders', icon: 'bag' },
  { id: 'listings', label: 'My listings', value: '3', to: '/my-listings', icon: 'store' },
  {
    id: 'saved',
    label: 'Saved',
    value: String(
      seedSaved.listings.length +
        seedSaved.stores.length +
        seedSaved.services.length +
        seedSaved.places.length,
    ),
    to: '/profile/saved',
    icon: 'heart',
  },
  { id: 'lost', label: 'Lost & Found posts', value: null, to: '/profile/lost-found', icon: 'search' },
  { id: 'reviews', label: 'Reviews I wrote', value: null, to: '/profile/reviews', icon: 'star' },
]

export function getAccountRows() {
  return snapshots.accountRows
}

export const supportRows = [
  { id: 'help', label: 'Help center', value: null, to: '/profile/help', icon: 'help' },
  { id: 'safety', label: 'Safety tips', value: null, to: '/profile/safety', icon: 'shield' },
  {
    id: 'terms',
    label: 'Terms & privacy',
    value: null,
    to: '/profile/terms',
    icon: 'doc',
  },
  {
    id: 'about',
    label: 'About Petze',
    value: 'Version 1.0.0',
    to: '/profile/about',
    icon: 'info',
  },
]

export const businessPromo = {
  title: 'Are you a vet, store, or kennel?',
  caption: 'List your business on Petze',
  to: '/profile/partner',
}

export function getAppSettings() {
  return snapshots.appSettings
}

export function updateAppSettings(patch) {
  appSettings = { ...appSettings, ...patch }
  writeStore()
  notify()
  return getAppSettings()
}

export const blockedUsers = [
  { id: 'blk-1', name: 'Suspicious seller', avatar: '/photos/seller5.jpg', reason: 'Spam messages' },
]

export const helpTopics = [
  'Orders',
  'Marketplace',
  'SOS',
  'Lost & Found',
  'Account',
  'Payments',
]

export const helpFaqs = [
  {
    id: 'faq-1',
    topic: 'Orders',
    q: 'How do I track my order?',
    a: 'Open My orders, tap an active order, then Track. You’ll see the rider and live status updates.',
  },
  {
    id: 'faq-2',
    topic: 'Orders',
    q: 'Can I cancel after checkout?',
    a: 'You can cancel before the store starts preparing. After that, contact support from the order details screen.',
  },
  {
    id: 'faq-ord-3',
    topic: 'Orders',
    q: 'What if an item is out of stock?',
    a: 'The store may call to offer a swap, or we’ll refund that line. You’ll always see the update in order details.',
  },
  {
    id: 'faq-ord-4',
    topic: 'Orders',
    q: 'How are delivery fees calculated?',
    a: 'Fees depend on distance and store. The full fee is shown before you place the order — no surprises at the door.',
  },
  {
    id: 'faq-3',
    topic: 'Marketplace',
    q: 'How do verified sellers work?',
    a: 'Verified sellers passed Petze ID checks. Look for the badge on listings and profiles before meeting.',
  },
  {
    id: 'faq-4',
    topic: 'Marketplace',
    q: 'Should I pay before seeing the pet?',
    a: 'No. Meet in a public place, check health papers, and only pay after you’re comfortable with the pet.',
  },
  {
    id: 'faq-mkt-3',
    topic: 'Marketplace',
    q: 'How do I report a suspicious listing?',
    a: 'Open the listing, tap Report, and choose a reason. Our team reviews reports quickly and may hide the post.',
  },
  {
    id: 'faq-mkt-4',
    topic: 'Marketplace',
    q: 'Can I edit or pause my listing?',
    a: 'Yes. Go to My listings, open the post, then Edit or Mark as sold/adopted when it’s no longer available.',
  },
  {
    id: 'faq-5',
    topic: 'SOS',
    q: 'When should I use SOS?',
    a: 'Use SOS for urgent pet emergencies. We’ll help you reach nearby 24h clinics and emergency contacts.',
  },
  {
    id: 'faq-sos-2',
    topic: 'SOS',
    q: 'Does SOS call a clinic for me?',
    a: 'SOS shows open emergency vets and lets you call or navigate instantly. You stay in control of who you contact.',
  },
  {
    id: 'faq-sos-3',
    topic: 'SOS',
    q: 'What about injured strays?',
    a: 'Use Report a stray. We alert nearby rescue partners with your pin and photos so help can reach the animal faster.',
  },
  {
    id: 'faq-sos-4',
    topic: 'SOS',
    q: 'Is SOS available 24/7?',
    a: 'Yes. Emergency vet search and stray reporting stay available around the clock across Cairo and Giza.',
  },
  {
    id: 'faq-6',
    topic: 'Lost & Found',
    q: 'How do nearby alerts work?',
    a: 'When you post a lost pet, neighbors in your area get a Lost & Found alert so sightings come in faster.',
  },
  {
    id: 'faq-lf-2',
    topic: 'Lost & Found',
    q: 'Can I mark my pet as reunited?',
    a: 'Open your post from Profile → Lost & Found, then Mark reunited. You can add a short reunion story if you like.',
  },
  {
    id: 'faq-lf-3',
    topic: 'Lost & Found',
    q: 'How do I report a sighting?',
    a: 'Open the lost post and tap Report sighting. Add a note, time, and optional photo — the owner is notified right away.',
  },
  {
    id: 'faq-lf-4',
    topic: 'Lost & Found',
    q: 'Will my phone number be public?',
    a: 'You can keep contact inside Petze chat. Your number stays private unless you choose to show it.',
  },
  {
    id: 'faq-7',
    topic: 'Account',
    q: 'How do I change my phone number?',
    a: 'Go to Edit profile and tap Change next to your phone. You’ll confirm with a new OTP.',
  },
  {
    id: 'faq-acc-2',
    topic: 'Account',
    q: 'How do I switch language?',
    a: 'Open Profile → Language (or Settings → Language) and choose English or العربية. The app flips layout for Arabic.',
  },
  {
    id: 'faq-acc-3',
    topic: 'Account',
    q: 'Can I delete my account?',
    a: 'Yes. Settings → Delete account. We’ll remove your profile data after a short confirmation step.',
  },
  {
    id: 'faq-acc-4',
    topic: 'Account',
    q: 'Where do I manage my pets?',
    a: 'From Profile, open a pet card to edit health records, or tap Add pet to create a new profile.',
  },
  {
    id: 'faq-8',
    topic: 'Payments',
    q: 'Is my card number stored?',
    a: 'Petze only keeps brand and last 4 digits for saved cards. Full card numbers are never stored in the app.',
  },
  {
    id: 'faq-pay-2',
    topic: 'Payments',
    q: 'How does Petze Wallet work?',
    a: 'Top up from Profile → Wallet, then pay at checkout. Cashback and refunds can land in your wallet balance.',
  },
  {
    id: 'faq-pay-3',
    topic: 'Payments',
    q: 'Can I pay cash on delivery?',
    a: 'Yes for eligible stores. Choose Cash on delivery at checkout — the rider collects the exact total.',
  },
  {
    id: 'faq-pay-4',
    topic: 'Payments',
    q: 'What if a payment fails?',
    a: 'Try another method or top up your wallet. If money was held, it usually clears automatically within a few minutes.',
  },
]

export const safetyTips = [
  {
    id: 'safe-1',
    title: 'Meet sellers safely',
    text: 'Choose a public place in daylight. Bring a friend when possible.',
    icon: 'pin',
  },
  {
    id: 'safe-2',
    title: 'Avoid scams',
    text: 'Never send deposits to unknown numbers. Prefer Petze chat for records.',
    icon: 'shield',
  },
  {
    id: 'safe-3',
    title: 'Adoption checks',
    text: 'Ask for vaccination cards, temperament notes, and a vet check before adopting.',
    icon: 'heart',
  },
  {
    id: 'safe-4',
    title: 'Verified badges',
    text: 'The badge means Petze reviewed identity or business documents — still meet carefully.',
    icon: 'verified',
  },
  {
    id: 'safe-5',
    title: 'Never pay before seeing the pet',
    text: 'See the animal in person first. Walk away if pressured to pay upfront.',
    icon: 'wallet',
  },
]

export const termsSections = [
  {
    id: 't1',
    title: 'Using Petze',
    body: 'Petze helps pet parents in Egypt find care, food, and community. You must be 18+ or use the app with a parent/guardian. Keep your account details accurate and secure.',
  },
  {
    id: 't2',
    title: 'Listings & meetings',
    body: 'You’re responsible for what you post. Meet safely, don’t misrepresent pets, and follow local animal welfare rules. Petze is not a party to private sales or adoptions.',
  },
  {
    id: 't3',
    title: 'Orders & payments',
    body: 'Store prices and fees are shown before checkout. Refunds follow the store’s policy and Petze support guidelines. Wallet balance is for use inside Petze only.',
  },
  {
    id: 't4',
    title: 'Prohibited use',
    body: 'No scams, harassment, illegal breeding, or fake emergency posts. We may suspend accounts that put pets or people at risk.',
  },
]

export const privacySections = [
  {
    id: 'p1',
    title: 'What we collect',
    body: 'Account info (name, phone, optional email), addresses, order history, device language, and content you post (listings, reviews, Lost & Found).',
  },
  {
    id: 'p2',
    title: 'How we use it',
    body: 'To run delivery and messaging, show nearby services, send the alerts you enable, and improve Petze safety features.',
  },
  {
    id: 'p3',
    title: 'Sharing',
    body: 'We share what’s needed with riders, stores, and providers to fulfill your requests. We don’t sell your personal data.',
  },
  {
    id: 'p4',
    title: 'Your choices',
    body: 'Control notifications, hide your phone on listings, and request account deletion from Settings. Contact support for data questions.',
  },
]

export const aboutLinks = {
  version: '1.0.0',
  mission: 'Trusted pet care for every home in Egypt.',
  social: [
    { id: 'ig', label: 'Instagram', href: 'https://instagram.com' },
    { id: 'fb', label: 'Facebook', href: 'https://facebook.com' },
    { id: 'tt', label: 'TikTok', href: 'https://tiktok.com' },
  ],
}

export const partnerTypes = [
  { id: 'vet', label: 'Vet clinic', icon: 'stethoscope' },
  { id: 'groomer', label: 'Groomer', icon: 'scissors' },
  { id: 'trainer', label: 'Trainer', icon: 'training' },
  { id: 'boarding', label: 'Boarding', icon: 'kennel' },
  { id: 'shelter', label: 'Shelter / rescue', icon: 'paw' },
  { id: 'store', label: 'Pet store', icon: 'store' },
  { id: 'kitchen', label: 'Pet kitchen', icon: 'bag' },
  { id: 'kennel', label: 'Kennel', icon: 'kennel' },
]

export function submitPartnerApplication(form) {
  const application = {
    id: `partner-${Date.now().toString(36)}`,
    ...form,
    submittedAt: Date.now(),
  }
  try {
    const raw = localStorage.getItem('petze.partnerApplications')
    const list = raw ? JSON.parse(raw) : []
    localStorage.setItem(
      'petze.partnerApplications',
      JSON.stringify([application, ...(Array.isArray(list) ? list : [])]),
    )
  } catch {
    /* ignore */
  }
  return application
}

export const placeholders = {
  '/notifications/settings': {
    title: 'Notification settings',
    text: 'Choose which alerts you get for orders, lost pets, health, and offers.',
  },
  '/profile/settings': {
    title: 'Settings',
    text: 'App preferences and privacy controls will live here.',
  },
  '/profile/language': {
    title: 'Language',
    text: 'Choose English or Arabic.',
  },
  '/profile/partner': {
    title: 'Petze for business',
    text: 'Join as a vet clinic, pet store, or kennel.',
  },
  '/profile/edit': {
    title: 'Edit profile',
    text: 'Update your name, phone, and photo.',
  },
  '/profile/pets': {
    title: 'Manage pets',
    text: 'Add, edit, or archive your pets.',
  },
  '/pets/new': {
    title: 'Add pet',
    text: 'Create a new pet profile with vaccines and records.',
  },
  '/profile/orders': {
    title: 'My orders',
    text: 'Your Order Now history will show up here. Active orders open from Order Now → Track.',
  },
  '/profile/listings': {
    title: 'My listings',
    text: 'Pets you listed for sale, adoption, or swap.',
  },
  '/profile/saved': {
    title: 'Saved',
    text: 'Pets and stores you saved for later.',
  },
  '/profile/lost-found': {
    title: 'Lost & Found',
    text: 'Your lost and found posts will appear here.',
  },
  '/profile/reviews': {
    title: 'Reviews I wrote',
    text: 'Feedback you left for vets, stores, and sellers.',
  },
  '/profile/addresses': {
    title: 'Addresses',
    text: 'Delivery and home addresses for Petze.',
  },
  '/profile/payments': {
    title: 'Payment methods',
    text: 'Cards, Apple Pay, and cash options for checkout.',
  },
  '/profile/wallet': {
    title: 'Petze Wallet',
    text: 'Balance, top-ups, and wallet transactions will live here.',
  },
  '/profile/help': {
    title: 'Help center',
    text: 'FAQs and support chat for Petze.',
  },
  '/profile/safety': {
    title: 'Safety tips',
    text: 'How Petze keeps pets and owners safe.',
  },
  '/profile/terms': {
    title: 'Terms & privacy',
    text: 'Terms of use and privacy policy.',
  },
  '/profile/about': {
    title: 'About Petze',
    text: 'Petze version 1.0.0 — pets, care, and community.',
  },
  '/profile/business': {
    title: 'Petze for business',
    text: 'Join as a vet clinic, pet store, or kennel.',
  },
}

rebuildSnapshots()
