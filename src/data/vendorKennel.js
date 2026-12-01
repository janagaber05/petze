import { updateOfferStatus as updateAppOfferStatus } from './chat.js'
import { DEMO_STORAGE_KEYS, loadDemo, saveDemo } from './demoPersist.js'
import { patchMarketplaceListing } from './marketplace.js'
import { notifyVendor } from './vendor.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as VendorKennelService from '../services/vendorKennel.service.js'

export const vendorKennelParentsQueryKey = (storeId) => ['vendor-kennel-parents', storeId]
export const vendorKennelLittersQueryKey = (storeId) => ['vendor-kennel-litters', storeId]
export const vendorKennelListingsQueryKey = (storeId) => ['vendor-kennel-listings', storeId]
export const vendorKennelProfileQueryKey = (storeId) => ['vendor-kennel-profile', storeId]

export async function fetchVendorParents(storeId) {
  if (!useLiveBackend()) return getVendorParents(storeId)
  const list = await VendorKennelService.listParents(storeId)
  queryClient.setQueryData(vendorKennelParentsQueryKey(storeId), list)
  return list
}

export async function fetchVendorLitters(storeId) {
  if (!useLiveBackend()) return getVendorLitters(storeId)
  const list = await VendorKennelService.listLitters(storeId)
  queryClient.setQueryData(vendorKennelLittersQueryKey(storeId), list)
  return list
}

export async function fetchVendorListings(storeId) {
  if (!useLiveBackend()) return getVendorListings(storeId)
  const list = await VendorKennelService.listKennelListings(storeId)
  queryClient.setQueryData(vendorKennelListingsQueryKey(storeId), list)
  return list
}

export async function fetchVendorKennelProfile(storeId) {
  if (!useLiveBackend()) return null
  const profile = await VendorKennelService.getMyKennelProfile(storeId)
  queryClient.setQueryData(vendorKennelProfileQueryKey(storeId), profile)
  return profile
}

export function saveVendorKennelProfile(storeId, patch) {
  if (useLiveBackend()) {
    return VendorKennelService.updateKennelProfile(storeId, patch).then(async (profile) => {
      queryClient.setQueryData(vendorKennelProfileQueryKey(storeId), profile)
      bump()
      return profile
    })
  }
  bump()
  return patch
}

let revision = 0
const listeners = new Set()

function persistKennel() {
  saveDemo(DEMO_STORAGE_KEYS.vendorKennel, {
    parents: vendorParents,
    listings: vendorListings,
    litters: vendorLitters,
    healthRecords: vendorHealthRecords,
    chats: vendorKennelChats,
    requests: vendorKennelRequests,
  })
}

function bump() {
  revision += 1
  persistKennel()
  listeners.forEach((l) => l())
  notifyVendor()
}

export function subscribeVendorKennel(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getVendorKennelRevision() {
  return revision
}

/** Maps vendor store id → public kennel profile id */
export const VENDOR_TO_PUBLIC_KENNEL = {
  'nilegold-kennel': 'kennel-nilegold',
}

export const PUBLIC_KENNEL_TO_VENDOR = {
  'kennel-nilegold': 'nilegold-kennel',
}

const seedVendorParents = [
  {
    id: 'vp-luna',
    storeId: 'nilegold-kennel',
    name: 'Luna',
    role: 'dam',
    breed: 'Golden Retriever',
    photo: '/photos/buddy.jpg',
    health: ['Hip scored', 'Eye clear', 'DNA panel'],
  },
  {
    id: 'vp-max',
    storeId: 'nilegold-kennel',
    name: 'Max',
    role: 'sire',
    breed: 'Golden Retriever',
    photo: '/photos/max.jpg',
    health: ['Hip scored', 'Elbow clear'],
  },
  {
    id: 'vp-bella',
    storeId: 'nilegold-kennel',
    name: 'Bella',
    role: 'dam',
    breed: 'Labrador',
    photo: '/photos/lab.jpg',
    health: ['Hip scored', 'Eye clear'],
  },
  {
    id: 'vp-rex',
    storeId: 'nilegold-kennel',
    name: 'Rex',
    role: 'sire',
    breed: 'Labrador',
    photo: '/photos/max.jpg',
    health: ['Hip scored', 'DNA panel'],
  },
]

const seedVendorListings = [
  {
    id: 'vl-1',
    storeId: 'nilegold-kennel',
    publicListingId: 'kennel-gold-1',
    listingType: 'sale',
    title: 'Golden Retriever puppy · male',
    titleAr: 'جرو جولدن ريتريفر · ذكر',
    photo: '/photos/buddy.jpg',
    breed: 'Golden Retriever',
    age: '10 weeks',
    gender: 'male',
    price: 18000,
    status: 'live',
    litterId: 'lit-1',
    damId: 'vp-luna',
    sireId: 'vp-max',
    vetChecked: true,
    pedigreePapers: ['/photos/clinic1.jpg'],
    healthGuarantee: true,
    healthGuaranteeDays: 14,
    microchipNumber: '985112004567890',
    adoptionRequirements: [],
    lookingFor: [],
    views: 240,
    chats: 12,
  },
  {
    id: 'vl-2',
    storeId: 'nilegold-kennel',
    publicListingId: 'kennel-lab-1',
    listingType: 'adoption',
    title: 'Golden Retriever puppy · female',
    titleAr: 'جرو جولدن ريتريفر · أنثى',
    photo: '/photos/feature-pup.jpg',
    breed: 'Golden Retriever',
    age: '10 weeks',
    gender: 'female',
    price: 0,
    status: 'pending',
    litterId: 'lit-1',
    damId: 'vp-luna',
    sireId: 'vp-max',
    vetChecked: true,
    pedigreePapers: [],
    healthGuarantee: false,
    healthGuaranteeDays: 0,
    microchipNumber: '',
    adoptionRequirements: [
      'Fenced yard or daily walks',
      'Meet-and-greet with current pets',
      'Signed adoption contract',
    ],
    lookingFor: [],
    views: 88,
    chats: 3,
  },
  {
    id: 'vl-3',
    storeId: 'nilegold-kennel',
    publicListingId: null,
    listingType: 'sale',
    title: 'Labrador puppy · male',
    titleAr: 'جرو لابرادور · ذكر',
    photo: '/photos/max.jpg',
    breed: 'Labrador',
    age: '12 weeks',
    gender: 'male',
    price: 16000,
    status: 'sold',
    litterId: 'lit-2',
    damId: 'vp-bella',
    sireId: 'vp-rex',
    vetChecked: true,
    pedigreePapers: ['/photos/clinic2.jpg'],
    healthGuarantee: true,
    healthGuaranteeDays: 7,
    microchipNumber: '985112004111222',
    adoptionRequirements: [],
    lookingFor: [],
    views: 310,
    chats: 18,
  },
  {
    id: 'vl-4',
    storeId: 'nilegold-kennel',
    publicListingId: null,
    listingType: 'swap',
    title: 'Labrador puppy · female (draft)',
    titleAr: 'جرو لابرادور · أنثى (مسودة)',
    photo: '/photos/max.jpg',
    breed: 'Labrador',
    age: '8 weeks',
    gender: 'female',
    price: 0,
    status: 'draft',
    litterId: 'lit-2',
    damId: 'vp-bella',
    sireId: 'vp-rex',
    vetChecked: false,
    pedigreePapers: [],
    healthGuarantee: false,
    healthGuaranteeDays: 0,
    microchipNumber: '',
    adoptionRequirements: [],
    lookingFor: ['Female Golden', 'Similar age puppy'],
    views: 0,
    chats: 0,
  },
]

const seedVendorLitters = [
  {
    id: 'lit-1',
    storeId: 'nilegold-kennel',
    name: 'Luna × Max · Autumn 2026',
    dam: 'Luna',
    sire: 'Max',
    damId: 'vp-luna',
    sireId: 'vp-max',
    breed: 'Golden Retriever',
    birthDate: '2026-09-01',
    available: 2,
    total: 6,
  },
  {
    id: 'lit-2',
    storeId: 'nilegold-kennel',
    name: 'Bella × Rex · Late summer',
    dam: 'Bella',
    sire: 'Rex',
    damId: 'vp-bella',
    sireId: 'vp-rex',
    breed: 'Labrador',
    birthDate: '2026-08-12',
    available: 1,
    total: 5,
  },
]

const seedVendorHealthRecords = [
  {
    id: 'vh-1',
    storeId: 'nilegold-kennel',
    listingId: 'vl-1',
    petName: 'Golden male #1',
    type: 'vaccine',
    title: 'DHPP + Rabies',
    date: '2026-10-20',
    fileName: 'vaccine-gold-1.pdf',
  },
  {
    id: 'vh-2',
    storeId: 'nilegold-kennel',
    listingId: 'vl-1',
    petName: 'Golden male #1',
    type: 'vet-check',
    title: 'General vet check',
    date: '2026-10-22',
    fileName: 'vetcheck-gold-1.pdf',
  },
  {
    id: 'vh-3',
    storeId: 'nilegold-kennel',
    listingId: 'vl-2',
    petName: 'Golden female #2',
    type: 'vaccine',
    title: 'DHPP',
    date: '2026-10-21',
    fileName: 'vaccine-gold-2.pdf',
  },
]

const seedVendorKennelChats = [
  {
    id: 'vkc-1',
    storeId: 'nilegold-kennel',
    listingId: 'vl-1',
    appChatId: 'chat-selling-rex',
    peer: 'Sara M.',
    avatar: '/photos/seller4.jpg',
    preview: 'Offer · 2,200 EGP',
    updatedAt: '9:15 AM',
    unread: 1,
    messages: [
      { id: 'm1', from: 'them', type: 'text', text: 'Hi! Is the golden still available?', at: '9:02 AM' },
      {
        id: 'm2',
        from: 'me',
        type: 'text',
        text: 'Yes he is — vaccinated and microchipped.',
        at: '9:08 AM',
      },
      {
        id: 'm3',
        from: 'them',
        type: 'offer',
        amount: '2,200 EGP',
        offerStatus: 'pending',
        text: 'Offer 2,200 EGP',
        at: '9:15 AM',
      },
      {
        id: 'm4',
        from: 'them',
        type: 'text',
        text: 'Can you do 2,200 EGP?',
        at: '9:15 AM',
      },
    ],
  },
  {
    id: 'vkc-2',
    storeId: 'nilegold-kennel',
    listingId: 'vl-3',
    appChatId: null,
    peer: 'Omar K.',
    avatar: '/photos/avatar.jpg',
    preview: 'Thanks — pickup confirmed.',
    updatedAt: 'Yesterday',
    unread: 0,
    messages: [
      { id: 'm1', from: 'them', type: 'text', text: 'We can pick up tomorrow.', at: 'Yesterday' },
      { id: 'm2', from: 'me', type: 'text', text: 'Perfect — see you at 4 PM.', at: 'Yesterday' },
      { id: 'm3', from: 'them', type: 'text', text: 'Thanks — pickup confirmed.', at: 'Yesterday' },
    ],
  },
]

const seedVendorKennelRequests = [
  {
    id: 'vkr-1',
    storeId: 'nilegold-kennel',
    kind: 'adoption',
    listingId: 'vl-2',
    listingTitle: 'Golden Retriever puppy · female',
    applicant: 'Nour A.',
    avatar: '/photos/seller2.jpg',
    status: 'new',
    createdAt: '14 Nov 2026',
    answers: {
      homeType: 'Apartment with balcony',
      experience: 'Some experience',
      message: 'We lost our senior golden last year and are ready for a calm companion.',
    },
  },
  {
    id: 'vkr-2',
    storeId: 'nilegold-kennel',
    kind: 'adoption',
    listingId: 'vl-2',
    listingTitle: 'Golden Retriever puppy · female',
    applicant: 'Hassan R.',
    avatar: '/photos/avatar.jpg',
    status: 'contacted',
    createdAt: '12 Nov 2026',
    answers: {
      homeType: 'House with yard',
      experience: 'Very experienced',
      message: 'Family of four, kids are used to dogs.',
    },
  },
  {
    id: 'vkr-3',
    storeId: 'nilegold-kennel',
    kind: 'swap',
    listingId: 'vl-4',
    listingTitle: 'Labrador puppy · female (draft)',
    applicant: 'Omar K.',
    avatar: '/photos/seller5.jpg',
    status: 'new',
    createdAt: '13 Nov 2026',
    offeredListing: {
      id: 'luna',
      title: 'Luna · Golden Retriever',
      photo: '/photos/luna-face.jpg',
      breed: 'Golden Retriever',
      age: '11 weeks',
    },
  },
]

const kennelStored = loadDemo(DEMO_STORAGE_KEYS.vendorKennel, {
  parents: seedVendorParents,
  listings: seedVendorListings,
  litters: seedVendorLitters,
  healthRecords: seedVendorHealthRecords,
  chats: seedVendorKennelChats,
  requests: seedVendorKennelRequests,
})

export let vendorParents = kennelStored.parents || seedVendorParents
export let vendorListings = kennelStored.listings || seedVendorListings
export let vendorLitters = kennelStored.litters || seedVendorLitters
export let vendorHealthRecords = kennelStored.healthRecords || seedVendorHealthRecords
export let vendorKennelChats = kennelStored.chats || seedVendorKennelChats
export let vendorKennelRequests = kennelStored.requests || seedVendorKennelRequests

export function getVendorListings(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorKennelListingsQueryKey(storeId)) || []
  }
  return vendorListings.filter((l) => l.storeId === storeId)
}

export function getVendorListing(id) {
  if (useLiveBackend()) {
    const caches = queryClient.getQueriesData({ queryKey: ['vendor-kennel-listings'] })
    for (const [, list] of caches) {
      const found = Array.isArray(list) ? list.find((l) => l.id === id) : null
      if (found) return found
    }
    return null
  }
  return vendorListings.find((l) => l.id === id) || null
}

export function getVendorParents(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorKennelParentsQueryKey(storeId)) || []
  }
  return vendorParents.filter((p) => p.storeId === storeId)
}

export function getVendorParent(id) {
  if (useLiveBackend()) {
    const caches = queryClient.getQueriesData({ queryKey: ['vendor-kennel-parents'] })
    for (const [, list] of caches) {
      const found = Array.isArray(list) ? list.find((p) => p.id === id) : null
      if (found) return found
    }
    return null
  }
  return vendorParents.find((p) => p.id === id) || null
}

export function parentToAppShape(parent) {
  if (!parent) return null
  return {
    id: parent.id,
    name: parent.name,
    role: parent.role === 'sire' ? 'Sire' : 'Dam',
    breed: parent.breed,
    photo: parent.photo || '/photos/buddy.jpg',
    health: Array.isArray(parent.health) ? [...parent.health] : [],
  }
}

export function emptyVendorParentDraft(storeId, role = 'dam') {
  return {
    storeId,
    name: '',
    role,
    breed: '',
    photo: '/photos/buddy.jpg',
    photos: ['/photos/buddy.jpg'],
    healthText: '',
  }
}

export function saveVendorParent(storeId, parentId, draft) {
  if (useLiveBackend()) {
    return VendorKennelService.saveParent(storeId, parentId, draft).then(async (row) => {
      await fetchVendorParents(storeId)
      bump()
      return row
    })
  }
  const photos = Array.isArray(draft.photos) && draft.photos.length ? draft.photos : [draft.photo].filter(Boolean)
  const health =
    typeof draft.healthText === 'string'
      ? draft.healthText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : Array.isArray(draft.health)
        ? draft.health
        : []
  const payload = {
    storeId,
    name: (draft.name || '').trim() || 'Unnamed',
    role: draft.role === 'sire' ? 'sire' : 'dam',
    breed: (draft.breed || '').trim() || '—',
    photo: photos[0] || '/photos/buddy.jpg',
    health,
  }

  if (parentId) {
    const found = vendorParents.find((p) => p.id === parentId && p.storeId === storeId)
    if (!found) return null
    Object.assign(found, payload)
    bump()
    return { ...found }
  }

  const row = { id: `vp-${Date.now()}`, ...payload }
  vendorParents = [row, ...vendorParents]
  bump()
  return { ...row }
}

export function deleteVendorParent(storeId, parentId) {
  if (useLiveBackend()) {
    return VendorKennelService.deleteParent(storeId, parentId).then(async () => {
      await fetchVendorParents(storeId)
      bump()
      return true
    })
  }
  const before = vendorParents.length
  vendorParents = vendorParents.filter((p) => !(p.id === parentId && p.storeId === storeId))
  if (vendorParents.length === before) return false
  vendorListings.forEach((l) => {
    if (l.storeId !== storeId) return
    if (l.damId === parentId) l.damId = null
    if (l.sireId === parentId) l.sireId = null
  })
  vendorLitters.forEach((l) => {
    if (l.storeId !== storeId) return
    if (l.damId === parentId) {
      l.damId = null
      l.dam = ''
    }
    if (l.sireId === parentId) {
      l.sireId = null
      l.sire = ''
    }
  })
  bump()
  return true
}

export function resolveParentsForIds(damId, sireId) {
  return [getVendorParent(damId), getVendorParent(sireId)].filter(Boolean).map(parentToAppShape)
}

/** Resolve mother/father for a vendor or marketplace listing */
export function resolveListingParents(listing) {
  if (!listing) return []
  let damId = listing.damId || null
  let sireId = listing.sireId || null
  if ((!damId || !sireId) && listing.litterId) {
    const lit = vendorLitters.find((l) => l.id === listing.litterId)
    if (lit) {
      damId = damId || lit.damId
      sireId = sireId || lit.sireId
    }
  }
  if (damId || sireId) return resolveParentsForIds(damId, sireId)
  const storeId = listing.storeId || PUBLIC_KENNEL_TO_VENDOR[listing.kennelId]
  if (!storeId) return []
  return getVendorParents(storeId).map(parentToAppShape)
}

export function emptyVendorListingDraft(storeId) {
  return {
    storeId,
    listingType: 'sale',
    title: '',
    titleAr: '',
    photo: '/photos/buddy.jpg',
    photos: ['/photos/buddy.jpg'],
    breed: '',
    age: '',
    gender: 'male',
    price: '',
    litterId: '',
    damId: '',
    sireId: '',
    vetChecked: false,
    pedigreePapers: [],
    healthGuarantee: false,
    healthGuaranteeDays: '14',
    microchipNumber: '',
    adoptionRequirementsText: '',
    lookingFor: [],
    lookingForDraft: '',
    status: 'draft',
  }
}

export function listingToDraft(listing) {
  if (!listing) return null
  return {
    storeId: listing.storeId,
    listingType: listing.listingType || 'sale',
    title: listing.title || '',
    titleAr: listing.titleAr || '',
    photo: listing.photo || '/photos/buddy.jpg',
    photos: listing.photo ? [listing.photo] : ['/photos/buddy.jpg'],
    breed: listing.breed || '',
    age: listing.age || '',
    gender: listing.gender === 'female' ? 'female' : 'male',
    price: listing.price != null ? String(listing.price) : '',
    litterId: listing.litterId || '',
    damId: listing.damId || '',
    sireId: listing.sireId || '',
    vetChecked: Boolean(listing.vetChecked),
    pedigreePapers: Array.isArray(listing.pedigreePapers) ? [...listing.pedigreePapers] : [],
    healthGuarantee: Boolean(listing.healthGuarantee),
    healthGuaranteeDays: String(listing.healthGuaranteeDays || 14),
    microchipNumber: listing.microchipNumber || '',
    adoptionRequirementsText: (listing.adoptionRequirements || []).join('\n'),
    lookingFor: Array.isArray(listing.lookingFor) ? [...listing.lookingFor] : [],
    lookingForDraft: '',
    status: listing.status || 'draft',
  }
}

function syncListingToMarketplace(listing) {
  if (!listing?.publicListingId) return
  const type = listing.listingType || 'sale'
  patchMarketplaceListing(listing.publicListingId, {
    type: type === 'adoption' ? 'adopt' : type,
    badge: type === 'adoption' ? 'Adoption' : type === 'swap' ? 'Swap' : 'For sale',
    tone: type === 'adoption' ? 'adopt' : type === 'swap' ? 'swap' : 'sale',
    price:
      type === 'adoption'
        ? 'Free'
        : type === 'swap'
          ? 'Open to swap'
          : `${Number(listing.price || 0).toLocaleString('en-US')} EGP`,
    microchip: Boolean(listing.microchipNumber),
    microchipNumber: listing.microchipNumber || '',
    pedigreePapers: Array.isArray(listing.pedigreePapers) ? [...listing.pedigreePapers] : [],
    healthGuarantee: Boolean(listing.healthGuarantee),
    healthGuaranteeDays: Number(listing.healthGuaranteeDays) || 0,
    adoptionRequirements:
      type === 'adoption' ? [...(listing.adoptionRequirements || [])] : null,
    lookingFor: type === 'swap' ? [...(listing.lookingFor || [])] : null,
    damId: listing.damId || undefined,
    sireId: listing.sireId || undefined,
  })
}

export function saveVendorListing(storeId, listingId, draft, { publish = false, goLive = false } = {}) {
  if (useLiveBackend()) {
    return VendorKennelService.saveKennelListing(storeId, listingId, draft, {
      publish: Boolean(publish || goLive),
    }).then(async (row) => {
      await fetchVendorListings(storeId)
      bump()
      return row
    })
  }
  const photos = Array.isArray(draft.photos) && draft.photos.length ? draft.photos : [draft.photo].filter(Boolean)
  const photo = photos[0] || '/photos/buddy.jpg'
  const listingType = ['sale', 'adoption', 'swap'].includes(draft.listingType)
    ? draft.listingType
    : 'sale'
  const price =
    listingType === 'adoption' || listingType === 'swap'
      ? 0
      : Math.max(0, Number(String(draft.price || '').replace(/[^\d]/g, '')) || 0)
  let status = draft.status === 'live' || draft.status === 'sold' ? draft.status : 'draft'
  if (publish) status = goLive ? 'live' : 'pending'

  let damId = draft.damId || null
  let sireId = draft.sireId || null
  if (draft.litterId) {
    const lit = vendorLitters.find((l) => l.id === draft.litterId && l.storeId === storeId)
    if (lit) {
      if (!damId) damId = lit.damId || null
      if (!sireId) sireId = lit.sireId || null
    }
  }

  const adoptionRequirements =
    listingType === 'adoption'
      ? String(draft.adoptionRequirementsText || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      : []
  const lookingFor = listingType === 'swap' ? [...(draft.lookingFor || [])].filter(Boolean) : []

  const payload = {
    storeId,
    listingType,
    title: (draft.title || '').trim() || 'Untitled listing',
    titleAr: (draft.titleAr || '').trim(),
    photo,
    breed: (draft.breed || '').trim() || '—',
    age: (draft.age || '').trim() || '—',
    gender: draft.gender === 'female' ? 'female' : 'male',
    price,
    litterId: draft.litterId || null,
    damId,
    sireId,
    vetChecked: Boolean(draft.vetChecked),
    pedigreePapers: Array.isArray(draft.pedigreePapers) ? [...draft.pedigreePapers] : [],
    healthGuarantee: Boolean(draft.healthGuarantee),
    healthGuaranteeDays: draft.healthGuarantee
      ? Math.max(1, Number(draft.healthGuaranteeDays) || 14)
      : 0,
    microchipNumber: String(draft.microchipNumber || '').trim(),
    adoptionRequirements,
    lookingFor,
    status,
  }

  if (listingId) {
    const found = vendorListings.find((l) => l.id === listingId && l.storeId === storeId)
    if (!found) return null
    Object.assign(found, payload)
    syncListingToMarketplace(found)
    bump()
    return { ...found }
  }

  const row = {
    id: `vl-${Date.now()}`,
    publicListingId: null,
    ...payload,
    views: 0,
    chats: 0,
  }
  vendorListings = [row, ...vendorListings]
  syncListingToMarketplace(row)
  bump()
  return { ...row }
}

export function getVendorLitters(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorKennelLittersQueryKey(storeId)) || []
  }
  return vendorLitters.filter((l) => l.storeId === storeId)
}

export function saveVendorLitter(storeId, draft) {
  if (useLiveBackend()) {
    return VendorKennelService.saveLitter(storeId, draft).then(async (row) => {
      await fetchVendorLitters(storeId)
      bump()
      return row
    })
  }
  const dam = getVendorParent(draft.damId)
  const sire = getVendorParent(draft.sireId)
  const damName = dam?.name || (draft.dam || '').trim() || 'Dam'
  const sireName = sire?.name || (draft.sire || '').trim() || 'Sire'
  const breed = (draft.breed || '').trim() || dam?.breed || sire?.breed || '—'
  const name =
    (draft.name || '').trim() || `${damName} × ${sireName}`
  const row = {
    id: `lit-${Date.now()}`,
    storeId,
    name,
    dam: damName,
    sire: sireName,
    damId: draft.damId || null,
    sireId: draft.sireId || null,
    breed,
    birthDate: draft.birthDate || '2026-11-14',
    available: Math.max(0, Number(draft.available) || 0),
    total: Math.max(1, Number(draft.total) || 1),
  }
  vendorLitters = [row, ...vendorLitters]
  bump()
  return { ...row }
}

export function getVendorHealthRecords(storeId) {
  return vendorHealthRecords.filter((r) => r.storeId === storeId)
}

export function getVendorKennelChats(storeId) {
  return vendorKennelChats.filter((c) => c.storeId === storeId)
}

export function getVendorKennelKpis(storeId) {
  const listings = getVendorListings(storeId)
  return {
    activeListings: listings.filter((l) => l.status === 'live').length,
    views: listings.reduce((s, l) => s + l.views, 0),
    chats: listings.reduce((s, l) => s + l.chats, 0),
    petsSold: listings.filter((l) => l.status === 'sold').length,
  }
}

export function setListingStatus(id, status) {
  const found = vendorListings.find((l) => l.id === id)
  if (!found) return null
  found.status = status
  bump()
  return { ...found }
}

export function addHealthRecord(storeId, draft) {
  const row = {
    id: `vh-${Date.now()}`,
    storeId,
    listingId: draft.listingId,
    petName: draft.petName || 'Pet',
    type: draft.type || 'vaccine',
    title: draft.title || 'Record',
    date: draft.date || '2026-11-14',
    fileName: draft.fileName || 'upload.pdf',
  }
  vendorHealthRecords = [row, ...vendorHealthRecords]
  if (draft.listingId) {
    const listing = vendorListings.find((l) => l.id === draft.listingId)
    if (listing && draft.type === 'vet-check') listing.vetChecked = true
  }
  bump()
  return row
}

export function sendKennelChatReply(chatId, text) {
  const chat = vendorKennelChats.find((c) => c.id === chatId)
  if (!chat || !text.trim()) return null
  chat.messages.push({
    id: `m-${Date.now()}`,
    from: 'me',
    type: 'text',
    text: text.trim(),
    at: 'Just now',
  })
  chat.preview = text.trim()
  chat.updatedAt = 'Just now'
  chat.unread = 0
  bump()
  return chat
}

export function respondKennelOffer(chatId, messageId, offerStatus, counterAmount) {
  const chat = vendorKennelChats.find((c) => c.id === chatId)
  if (!chat) return null
  const msg = chat.messages.find((m) => m.id === messageId && m.type === 'offer')
  if (!msg) return null

  if (offerStatus === 'counter' && counterAmount) {
    msg.offerStatus = 'countered'
    msg.counterAmount = counterAmount
    chat.messages.push({
      id: `m-${Date.now()}`,
      from: 'me',
      type: 'offer',
      amount: counterAmount,
      offerStatus: 'pending',
      text: `Counter offer ${counterAmount}`,
      at: 'Just now',
    })
    chat.preview = `Counter · ${counterAmount}`
  } else {
    msg.offerStatus = offerStatus
    chat.preview =
      offerStatus === 'accepted'
        ? `Accepted · ${msg.amount}`
        : offerStatus === 'declined'
          ? `Declined · ${msg.amount}`
          : chat.preview
  }
  chat.updatedAt = 'Just now'
  chat.unread = 0
  bump()

  if (chat.appChatId) {
    updateAppOfferStatus(chat.appChatId, messageId, offerStatus, counterAmount, {
      skipVendorSync: true,
    })
  }
  return chat
}

export function syncOfferFromApp(appChatId, messageId, offerStatus) {
  const chat = vendorKennelChats.find((c) => c.appChatId === appChatId)
  if (!chat) return null
  const msg = chat.messages.find((m) => m.id === messageId && m.type === 'offer')
  if (!msg) return null
  msg.offerStatus = offerStatus
  chat.updatedAt = 'Just now'
  bump()
  return chat
}

export function getVendorKennelRequests(storeId, { kind } = {}) {
  let list = vendorKennelRequests.filter((r) => r.storeId === storeId)
  if (kind) list = list.filter((r) => r.kind === kind)
  return list
}

/** Current app user marker stored on requests submitted from the customer app */
export const CURRENT_USER_APPLICANT_KEY = 'me'

function listingIdsMatch(requestListingId, listingId) {
  if (!requestListingId || !listingId) return false
  if (requestListingId === listingId) return true
  const vendor = vendorListings.find(
    (l) => l.id === requestListingId || l.publicListingId === listingId,
  )
  if (!vendor) return false
  return vendor.id === listingId || vendor.publicListingId === listingId || vendor.id === requestListingId
}

/**
 * Find an adoption/swap request the current customer already sent for this listing.
 * Matches by applicantKey ('me') or applicant display name.
 */
export function getMyKennelRequestForListing(listingId, { applicantName } = {}) {
  if (!listingId) return null
  const name = (applicantName || '').trim().toLowerCase()
  return (
    vendorKennelRequests.find((r) => {
      if (!listingIdsMatch(r.listingId, listingId)) return false
      if (r.applicantKey === CURRENT_USER_APPLICANT_KEY) return true
      if (name && String(r.applicant || '').trim().toLowerCase() === name) return true
      return false
    }) || null
  )
}

export function hasMyKennelRequestForListing(listingId, opts) {
  return Boolean(getMyKennelRequestForListing(listingId, opts))
}

export function getOpenKennelRequestCount(storeId) {
  return vendorKennelRequests.filter(
    (r) => r.storeId === storeId && (r.status === 'new' || r.status === 'contacted'),
  ).length
}

export function updateKennelRequestStatus(requestId, status) {
  const found = vendorKennelRequests.find((r) => r.id === requestId)
  if (!found) return null
  found.status = status
  bump()
  return { ...found }
}

export function submitKennelAdoptionRequest({
  storeId,
  listingId,
  listingTitle,
  applicant,
  answers,
}) {
  const existing = getMyKennelRequestForListing(listingId, { applicantName: applicant })
  if (existing) return existing
  const row = {
    id: `vkr-${Date.now()}`,
    storeId: storeId || 'nilegold-kennel',
    kind: 'adoption',
    listingId,
    listingTitle: listingTitle || 'Listing',
    applicant: applicant || 'Applicant',
    applicantKey: CURRENT_USER_APPLICANT_KEY,
    avatar: '/photos/avatar.jpg',
    status: 'new',
    createdAt: new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    answers: answers || {},
  }
  vendorKennelRequests = [row, ...vendorKennelRequests]
  bump()
  return row
}

export function submitKennelSwapOffer({
  storeId,
  listingId,
  listingTitle,
  applicant,
  offeredListing,
}) {
  const existing = getMyKennelRequestForListing(listingId, { applicantName: applicant })
  if (existing) return existing
  const row = {
    id: `vkr-${Date.now()}`,
    storeId: storeId || 'nilegold-kennel',
    kind: 'swap',
    listingId,
    listingTitle: listingTitle || 'Listing',
    applicant: applicant || 'Applicant',
    applicantKey: CURRENT_USER_APPLICANT_KEY,
    avatar: '/photos/avatar.jpg',
    status: 'new',
    createdAt: new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    offeredListing: offeredListing || null,
  }
  vendorKennelRequests = [row, ...vendorKennelRequests]
  bump()
  return row
}

/** Overlay vendor kennel fields onto a public marketplace listing */
export function getVendorListingOverlay(publicListingId) {
  return vendorListings.find((l) => l.publicListingId === publicListingId) || null
}
