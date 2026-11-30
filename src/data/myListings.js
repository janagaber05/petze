import { canCustomerPost } from './adminUsers.js'
import { DEMO_STORAGE_KEYS, ensureDemoVersion } from './demoPersist.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as ListingsService from '../services/listings.service.js'

export const myListingsQueryKey = ['my-listings']

const listeners = new Set()
const STORAGE_KEY = DEMO_STORAGE_KEYS.myListings

const seedListings = [
  {
    id: 'rex-home',
    title: 'Rex',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    listStatus: 'live',
    price: '2,500 EGP',
    age: '2 yrs',
    gender: 'Male',
    photo: '/photos/max.jpg',
    photos: ['/photos/max.jpg'],
    species: 'dog',
    breed: 'Mixed breed',
    description: 'Friendly boy looking for an active home in Maadi.',
    area: 'Maadi',
    vaccinated: true,
    neutered: true,
    swapWishes: '',
    views: 42,
    saves: 8,
    chats: 3,
    expiresInDays: 12,
    rejectReason: null,
  },
  {
    id: 'luna-swap',
    title: 'Luna playdates',
    type: 'swap',
    badge: 'Swap',
    tone: 'swap',
    listStatus: 'live',
    price: 'Swap',
    age: '2 yrs',
    gender: 'Female',
    photo: '/photos/luna-face.jpg',
    photos: ['/photos/luna-face.jpg', '/photos/luna.jpg'],
    species: 'dog',
    breed: 'Siberian Husky',
    description: 'Looking for calm dog playdates near Zahraa Maadi.',
    area: 'Zahraa Maadi',
    vaccinated: true,
    neutered: true,
    swapWishes: 'A calm medium dog for weekend walks',
    views: 61,
    saves: 14,
    chats: 5,
    expiresInDays: 3,
    rejectReason: null,
  },
  {
    id: 'mia-own',
    title: 'Mia',
    type: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
    listStatus: 'pending',
    price: 'Free',
    age: '1 yr',
    gender: 'Female',
    photo: '/photos/mia.jpg',
    photos: ['/photos/mia.jpg'],
    species: 'cat',
    breed: 'Domestic shorthair',
    description: 'Sweet indoor cat ready for a quiet home.',
    area: 'Zamalek',
    vaccinated: true,
    neutered: true,
    swapWishes: '',
    views: 0,
    saves: 0,
    chats: 0,
    expiresInDays: null,
    rejectReason: null,
  },
  {
    id: 'parrot-own',
    title: 'African Grey',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    listStatus: 'rejected',
    price: '4,800 EGP',
    age: '3 yrs',
    gender: 'Male',
    photo: '/photos/parrot.jpg',
    photos: ['/photos/parrot.jpg'],
    species: 'bird',
    breed: 'African Grey',
    description: 'Talkative grey, hand-tamed.',
    area: 'New Cairo',
    vaccinated: false,
    neutered: false,
    swapWishes: '',
    views: 9,
    saves: 1,
    chats: 0,
    expiresInDays: null,
    rejectReason: 'Add clearer photos of wings and a recent vet check.',
  },
  {
    id: 'sold-husky',
    title: 'Siberian Husky',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    listStatus: 'sold',
    price: '6,500 EGP',
    age: '5 mos',
    gender: 'Female',
    photo: '/photos/husky1.jpg',
    photos: ['/photos/husky1.jpg', '/photos/husky2.jpg'],
    species: 'dog',
    breed: 'Siberian Husky',
    description: 'Puppy sold to a verified family.',
    area: 'Heliopolis',
    vaccinated: true,
    neutered: false,
    swapWishes: '',
    views: 128,
    saves: 22,
    chats: 9,
    expiresInDays: null,
    rejectReason: null,
  },
  {
    id: 'adopted-mix',
    title: 'Street hero mix',
    type: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
    listStatus: 'adopted',
    price: 'Free',
    age: '8 mos',
    gender: 'Male',
    photo: '/photos/mix.jpg',
    photos: ['/photos/mix.jpg'],
    species: 'dog',
    breed: 'Mixed breed',
    description: 'Adopted after a successful meet-and-greet.',
    area: 'Dokki',
    vaccinated: true,
    neutered: true,
    swapWishes: '',
    views: 74,
    saves: 19,
    chats: 6,
    expiresInDays: null,
    rejectReason: null,
  },
  {
    id: 'draft-cat',
    title: 'Persian kitten',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    listStatus: 'draft',
    price: '2,200 EGP',
    age: '3 mos',
    gender: 'Female',
    photo: '/photos/persian.jpg',
    photos: ['/photos/persian.jpg'],
    species: 'cat',
    breed: 'Persian',
    description: 'Fluffy kitten draft — finish photos before posting.',
    area: 'Nasr City',
    vaccinated: true,
    neutered: false,
    swapWishes: '',
    views: 0,
    saves: 0,
    chats: 0,
    expiresInDays: null,
    rejectReason: null,
  },
]

function readStore() {
  ensureDemoVersion()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { deleted: [], extras: [], overrides: {} }
    const parsed = JSON.parse(raw)
    return {
      deleted: Array.isArray(parsed.deleted) ? parsed.deleted : [],
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
      overrides:
        parsed.overrides && typeof parsed.overrides === 'object' && !Array.isArray(parsed.overrides)
          ? parsed.overrides
          : {},
    }
  } catch {
    return { deleted: [], extras: [], overrides: {} }
  }
}

function writeStore() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ deleted, extras, overrides }),
    )
  } catch {
    /* ignore */
  }
}

const store = readStore()
let deleted = store.deleted
let extras = store.extras
let overrides = store.overrides
let listings = []

function notify() {
  listeners.forEach((listener) => listener())
}

function applyPatch(item) {
  const override = overrides[item.id]
  return override ? { ...item, ...override } : { ...item }
}

function refresh() {
  const seed = seedListings
    .filter((item) => !deleted.includes(item.id))
    .map(applyPatch)
  const custom = extras
    .filter((item) => !deleted.includes(item.id))
    .map(applyPatch)
  listings = [...custom, ...seed]
  notify()
  return listings
}

refresh()

export const listingSegments = [
  { id: 'live', label: 'Active' },
  { id: 'pending', label: 'Pending review' },
  { id: 'closed', label: 'Sold / Adopted' },
  { id: 'draft', label: 'Drafts' },
]

export const listingPhotoPool = [
  '/photos/buddy.jpg',
  '/photos/lab.jpg',
  '/photos/mix.jpg',
  '/photos/kitten.jpg',
  '/photos/cat.jpg',
  '/photos/persian.jpg',
  '/photos/parrot.jpg',
  '/photos/rex.jpg',
  '/photos/feature-pup.jpg',
  '/photos/husky2.jpg',
  '/photos/max.jpg',
  '/photos/mia.jpg',
]

export const listingAreas = [
  'Nasr City',
  'Maadi',
  'Heliopolis',
  'Zamalek',
  'Dokki',
  'New Cairo',
  'Mohandessin',
  '6th of October',
  'Sheikh Zayed',
  'Giza',
]

export function typeMeta(type) {
  if (type === 'adopt') return { type: 'adopt', badge: 'Adoption', tone: 'adopt', priceLabel: 'Free' }
  if (type === 'swap') return { type: 'swap', badge: 'Swap', tone: 'swap', priceLabel: 'Swap' }
  return { type: 'sale', badge: 'For sale', tone: 'sale', priceLabel: null }
}

export function subscribeMyListings(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const EMPTY_LIVE_MY_LISTINGS = []

export function getMyListings() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(myListingsQueryKey) || EMPTY_LIVE_MY_LISTINGS
  }
  return listings
}

export function getMyListing(id) {
  return getMyListings().find((item) => item.id === id || item.uuid === id || item.slug === id) || null
}

export async function fetchMyListings(locale = 'en') {
  if (!useLiveBackend()) return getMyListings()
  return ListingsService.listMyListings({ locale })
}

export async function fetchMyListing(id, locale = 'en') {
  if (!useLiveBackend()) return getMyListing(id)
  return ListingsService.getMyListingById(id, { locale })
}

export function getMyListingStats(list = null) {
  const rows = list || getMyListings()
  const active = rows.filter((item) => item.listStatus === 'live').length
  const views = rows.reduce((sum, item) => sum + (item.views || 0), 0)
  const chats = rows.reduce((sum, item) => sum + (item.chats || 0), 0)
  return { active, views, chats }
}

export function filterMyListings(segment, list = null) {
  const rows = list || getMyListings()
  if (segment === 'live') return rows.filter((item) => item.listStatus === 'live')
  if (segment === 'pending') {
    return rows.filter((item) => item.listStatus === 'pending' || item.listStatus === 'rejected')
  }
  if (segment === 'closed') {
    return rows.filter((item) => item.listStatus === 'sold' || item.listStatus === 'adopted')
  }
  if (segment === 'draft') return rows.filter((item) => item.listStatus === 'draft')
  return rows
}

function slugify(title) {
  const base = String(title || 'listing')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return base || 'listing'
}

function formatPrice(type, amount) {
  const meta = typeMeta(type)
  if (meta.priceLabel) return meta.priceLabel
  const digits = String(amount || '').replace(/[^\d]/g, '')
  if (!digits) return '0 EGP'
  return `${Number(digits).toLocaleString('en-EG')} EGP`
}

export function buildListingFromForm(form, existingId = null) {
  const meta = typeMeta(form.listingType === 'sell' ? 'sale' : form.listingType)
  const photos = form.photos.length ? form.photos : ['/photos/buddy.jpg']
  const id = existingId || `${slugify(form.title)}-${Date.now().toString(36)}`
  return {
    id,
    title: form.title.trim(),
    type: meta.type,
    badge: meta.badge,
    tone: meta.tone,
    listStatus: 'pending',
    price: formatPrice(meta.type, form.price),
    age: form.age.trim(),
    gender: form.gender,
    photo: photos[0],
    photos,
    species: form.species,
    breed: form.breed.trim(),
    description: form.description.trim(),
    area: form.area,
    vaccinated: Boolean(form.vaccinated),
    neutered: Boolean(form.neutered),
    swapWishes: meta.type === 'swap' ? form.swapWishes.trim() : '',
    views: 0,
    saves: 0,
    chats: 0,
    expiresInDays: null,
    rejectReason: null,
  }
}

export function addMyListing(form) {
  if (!canCustomerPost()) return { ok: false, error: 'restricted' }
  if (useLiveBackend()) {
    return ListingsService.createListing(form).then(async (listing) => {
      await queryClient.invalidateQueries({ queryKey: myListingsQueryKey })
      await queryClient.invalidateQueries({ queryKey: ['market-listings'] })
      return listing
    })
  }
  const listing = buildListingFromForm(form)
  extras = [listing, ...extras.filter((item) => item.id !== listing.id)]
  writeStore()
  refresh()
  return listing
}

export function saveMyListing(form, existingId) {
  if (!canCustomerPost()) return { ok: false, error: 'restricted' }
  if (useLiveBackend()) {
    const run = existingId
      ? ListingsService.updateListing(existingId, form)
      : ListingsService.createListing(form)
    return run.then(async (listing) => {
      await queryClient.invalidateQueries({ queryKey: myListingsQueryKey })
      await queryClient.invalidateQueries({ queryKey: ['market-listings'] })
      if (listing?.id) {
        await queryClient.invalidateQueries({ queryKey: ['listing', listing.id] })
      }
      if (existingId) {
        await queryClient.invalidateQueries({ queryKey: ['listing', existingId] })
      }
      return listing
    })
  }
  if (!existingId) return addMyListing(form)

  const current = getMyListing(existingId)
  const next = {
    ...buildListingFromForm(form, existingId),
    listStatus: current?.listStatus === 'rejected' ? 'pending' : current?.listStatus || 'pending',
    views: current?.views ?? 0,
    saves: current?.saves ?? 0,
    chats: current?.chats ?? 0,
    expiresInDays: current?.expiresInDays ?? null,
    rejectReason: current?.listStatus === 'rejected' ? null : current?.rejectReason ?? null,
  }

  const extraIndex = extras.findIndex((item) => item.id === existingId)
  if (extraIndex >= 0) {
    extras = extras.map((item) => (item.id === existingId ? next : item))
    delete overrides[existingId]
  } else if (seedListings.some((item) => item.id === existingId)) {
    overrides[existingId] = { ...(overrides[existingId] || {}), ...next }
  } else {
    extras = [next, ...extras]
  }

  writeStore()
  refresh()
  return next
}

export function updateMyListing(id, patch) {
  if (useLiveBackend()) return getMyListings()
  const extraIndex = extras.findIndex((item) => item.id === id)
  if (extraIndex >= 0) {
    extras = extras.map((item) => (item.id === id ? { ...item, ...patch } : item))
  } else {
    overrides[id] = { ...(overrides[id] || {}), ...patch }
  }
  writeStore()
  return refresh()
}

export function markListingClosed(id) {
  if (useLiveBackend()) {
    return ListingsService.markListingClosed(id).then(async () => {
      await queryClient.invalidateQueries({ queryKey: myListingsQueryKey })
      await queryClient.invalidateQueries({ queryKey: ['market-listings'] })
      return queryClient.getQueryData(myListingsQueryKey) || []
    })
  }
  const current = listings.find((item) => item.id === id)
  if (!current) return listings
  const nextStatus = current.type === 'adopt' ? 'adopted' : 'sold'
  return updateMyListing(id, { listStatus: nextStatus, expiresInDays: null })
}

export function deleteMyListing(id) {
  if (useLiveBackend()) {
    return ListingsService.deleteListing(id).then(async () => {
      await queryClient.invalidateQueries({ queryKey: myListingsQueryKey })
      await queryClient.invalidateQueries({ queryKey: ['market-listings'] })
      return queryClient.getQueryData(myListingsQueryKey) || []
    })
  }
  deleted = [...new Set([...deleted, id])]
  extras = extras.filter((item) => item.id !== id)
  delete overrides[id]
  writeStore()
  return refresh()
}

export function listingStatusMeta(status) {
  if (status === 'live') return { label: 'Live', tone: 'success' }
  if (status === 'pending') return { label: 'Pending review', tone: 'amber' }
  if (status === 'rejected') return { label: 'Rejected', tone: 'danger' }
  if (status === 'sold') return { label: 'Sold', tone: 'neutral' }
  if (status === 'adopted') return { label: 'Adopted', tone: 'neutral' }
  if (status === 'draft') return { label: 'Draft', tone: 'sky' }
  return { label: status, tone: 'neutral' }
}
