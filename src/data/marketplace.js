import { DEMO_STORAGE_KEYS, loadDemo, saveDemo } from './demoPersist.js'
import { canCustomerPost } from './adminUsers.js'
import { getMyListing } from './myListings.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as ListingsService from '../services/listings.service.js'

export const marketListingsQueryKey = (params = {}) => ['market-listings', params]
export const listingQueryKey = (id) => ['listing', id]
export const savedListingIdsQueryKey = ['saved-listing-ids']
export const verifiedSellersQueryKey = (limit = 0) => ['verified-sellers', limit]

const seedMarketplaceListings = [
  {
    id: 'golden',
    title: 'Golden Retriever',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    price: '3,500 EGP',
    ageMonths: 3,
    gender: 'Male',
    place: 'Nasr City',
    city: 'Cairo',
    distance: '3.2 km away',
    postedAtMs: Date.now() - 7200000,
    vaccinated: true,
    microchip: true,
    photos: [
      '/photos/buddy.jpg',
      '/photos/lab.jpg',
      '/photos/feature-pup.jpg',
      '/photos/max.jpg',
      '/photos/mix.jpg',
    ],
    seller: {
      id: 'nour',
      name: 'Nour A.',
      avatar: '/photos/seller2.jpg',
      verified: true,
      rating: '4.9',
      reviews: 32,
      memberSince: '2025',
      replyMinutes: 60,
      replyTime: 'Usually replies in 1 hour',
      phone: '+20 100 555 0188',
    },
    about:
      'Sweet golden retriever puppy raised indoors with kids and other dogs. Fully vaccinated for his age, dewormed, and ready for a loving home. Pedigree papers available on meeting. Potty training in progress and already responding to basic name recall.',
    traits: ['Vaccinated', 'Dewormed', 'Pedigree papers', 'Litter trained'],
    documents: [
      {
        id: 'd1',
        title: 'Vaccination card',
        date: '12 Oct 2025',
        type: 'pdf',
        preview: '/photos/clinic1.jpg',
        verified: true,
      },
      {
        id: 'd2',
        title: 'Vet check (12 Oct)',
        date: '12 Oct 2025',
        type: 'image',
        preview: '/photos/clinic2.jpg',
        verified: true,
      },
    ],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'adopt-golden',
    title: 'Golden Retriever',
    type: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
    status: 'available',
    isOwn: false,
    price: 'Free',
    ageMonths: 24,
    gender: 'Female',
    place: 'Maadi',
    city: 'Cairo',
    distance: '4.1 km away',
    postedAtMs: Date.now() - 86400000,
    vaccinated: true,
    microchip: true,
    photos: [
      '/photos/buddy.jpg',
      '/photos/max.jpg',
      '/photos/lab.jpg',
      '/photos/feature-pup.jpg',
    ],
    seller: {
      id: 'hassan',
      name: 'Hassan R.',
      avatar: '/photos/seller3.jpg',
      verified: true,
      rating: '4.6',
      reviews: 18,
      memberSince: '2024',
      replyMinutes: 120,
      replyTime: 'Usually replies in 2 hours',
      phone: '+20 111 222 3344',
    },
    about:
      'Gentle adult golden looking for a forever home. Great with children, crate trained, and calm indoors. We are relocating abroad and want her with a family that can give her a yard and daily walks.',
    traits: ['Vaccinated', 'Dewormed', 'House trained', 'Good with kids'],
    documents: [
      {
        id: 'd1',
        title: 'Vaccination card',
        date: '3 Sep 2025',
        type: 'pdf',
        preview: '/photos/clinic3.jpg',
        verified: true,
      },
      {
        id: 'd2',
        title: 'Vet check (3 Sep)',
        date: '3 Sep 2025',
        type: 'image',
        preview: '/photos/clinic-a.jpg',
        verified: true,
      },
    ],
    vetChecked: true,
    adoptionRequirements: [
      'Home visit required before handover',
      'Small adoption fee covers remaining vaccines',
      'Signed adoption contract with follow-up check-in',
    ],
    lookingFor: null,
  },
  {
    id: 'swap-lab',
    title: 'Labrador Puppy',
    type: 'swap',
    badge: 'Swap',
    tone: 'swap',
    status: 'available',
    isOwn: false,
    price: 'Open to swap',
    ageMonths: 3,
    gender: 'Male',
    place: 'Nasr City',
    city: 'Cairo',
    distance: '2.4 km away',
    postedAtMs: Date.now() - 7200000,
    vaccinated: true,
    microchip: false,
    photos: [
      '/photos/lab.jpg',
      '/photos/buddy.jpg',
      '/photos/feature-pup.jpg',
      '/photos/max.jpg',
    ],
    seller: {
      id: 'nour',
      name: 'Nour A.',
      avatar: '/photos/seller2.jpg',
      verified: true,
      rating: '4.8',
      reviews: 32,
      memberSince: '2025',
      replyMinutes: 60,
      replyTime: 'Usually replies in 1 hour',
      phone: '+20 100 555 0188',
    },
    about:
      'Playful labrador puppy from a home litter. Looking to swap for a similar-age companion that fits better with our older dog. Healthy, socialized, and used to apartment living.',
    traits: ['Vaccinated', 'Dewormed', 'Socialized'],
    documents: [
      {
        id: 'd1',
        title: 'Vaccination card',
        date: '20 Oct 2025',
        type: 'pdf',
        preview: '/photos/clinic1.jpg',
        verified: true,
      },
    ],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: ['Female Golden', 'Labrador', 'Similar age puppy'],
  },
  {
    id: 'husky',
    title: 'Siberian Husky',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'sold',
    isOwn: false,
    price: '5,000 EGP',
    ageMonths: 8,
    gender: 'Female',
    place: 'Heliopolis',
    city: 'Cairo',
    distance: '7.5 km away',
    postedAtMs: Date.now() - 18000000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/husky1.jpg', '/photos/husky2.jpg', '/photos/luna.jpg'],
    seller: {
      id: 'omar',
      name: 'Omar K.',
      avatar: '/photos/seller3.jpg',
      verified: true,
      rating: '5.0',
      reviews: 21,
      memberSince: '2024',
      replyMinutes: 180,
      replyTime: 'Usually replies in 3 hours',
      phone: '+20 122 333 4455',
    },
    about: 'Beautiful husky puppy, sold to a verified Petze member.',
    traits: ['Vaccinated', 'Microchipped'],
    documents: [],
    vetChecked: false,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'rex-home',
    title: 'Rex',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: true,
    price: '2,500 EGP',
    ageMonths: 24,
    gender: 'Male',
    place: 'Maadi',
    city: 'Cairo',
    distance: '1.1 km away',
    postedAtMs: Date.now() - 14400000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/max.jpg', '/photos/mix.jpg', '/photos/lab.jpg'],
    seller: {
      id: 'jana',
      name: 'Jana Gaber',
      avatar: '/photos/avatar.jpg',
      verified: true,
      rating: '4.5',
      reviews: 8,
      memberSince: '2026',
      replyMinutes: 30,
      replyTime: 'Usually replies in 30 min',
      phone: '+20 114 112 0002',
    },
    about:
      'Friendly adult dog, great on leash and calm with guests. Looking for a home with a small garden.',
    traits: ['Vaccinated', 'Dewormed', 'Leash trained'],
    documents: [
      {
        id: 'd1',
        title: 'Vaccination card',
        date: '1 Oct 2025',
        type: 'pdf',
        preview: '/photos/clinic-d.jpg',
        verified: true,
      },
    ],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'mia-home',
    title: 'Mia',
    type: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
    status: 'available',
    isOwn: false,
    price: 'Free',
    ageMonths: 12,
    gender: 'Female',
    place: 'Zamalek',
    city: 'Cairo',
    distance: '5.0 km away',
    postedAtMs: Date.now() - 28800000,
    vaccinated: true,
    microchip: false,
    photos: ['/photos/mia.jpg', '/photos/kitten.jpg', '/photos/cat.jpg'],
    seller: {
      id: 'layla',
      name: 'Layla K.',
      avatar: '/photos/seller1.jpg',
      verified: true,
      rating: '4.7',
      reviews: 12,
      memberSince: '2025',
      replyMinutes: 240,
      replyTime: 'Usually replies in 4 hours',
      phone: '+20 101 888 2299',
    },
    about: 'Affectionate cat looking for a quiet apartment home.',
    traits: ['Vaccinated', 'Indoor only'],
    documents: [],
    vetChecked: false,
    adoptionRequirements: [
      'Indoor-only home',
      'No adoption fee',
      'Meet-and-greet with current pets',
    ],
    lookingFor: null,
  },
  {
    id: 'buddy-home',
    title: 'Buddy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    price: '3,200 EGP',
    ageMonths: 8,
    gender: 'Male',
    place: 'Nasr City',
    city: 'Cairo',
    distance: '2.8 km away',
    postedAtMs: Date.now() - 86400000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/buddy.jpg', '/photos/lab.jpg'],
    seller: {
      id: 'omar-h',
      name: 'Omar H.',
      avatar: '/photos/seller3.jpg',
      verified: true,
      rating: '4.85',
      reviews: 9,
      memberSince: '2025',
      replyMinutes: 120,
      replyTime: 'Usually replies in 2 hours',
      phone: '+20 100 777 1122',
    },
    about: 'Energetic puppy, perfect for an active family.',
    traits: ['Vaccinated', 'Playful'],
    documents: [],
    vetChecked: false,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-gold-1',
    title: 'Golden Retriever Puppy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-nilegold',
    damId: 'vp-luna',
    sireId: 'vp-max',
    price: '12,000 EGP',
    ageMonths: 2,
    gender: 'Male',
    place: 'Maadi',
    city: 'Cairo',
    distance: '4.0 km away',
    postedAtMs: Date.now() - 10800000,
    vaccinated: true,
    microchip: true,
    microchipNumber: '985112004567890',
    pedigreePapers: ['/photos/clinic1.jpg'],
    healthGuarantee: true,
    healthGuaranteeDays: 14,
    photos: ['/photos/buddy.jpg', '/photos/feature-pup.jpg', '/photos/lab.jpg'],
    seller: {
      id: 'kennel-nilegold',
      name: 'Nile Gold Kennels',
      avatar: '/photos/seller2.jpg',
      verified: true,
      rating: '4.95',
      reviews: 64,
      memberSince: '2018',
      replyMinutes: 30,
      replyTime: 'Usually replies in 30 min',
      phone: '+20 100 410 2201',
    },
    about:
      'Kennel-raised golden puppy from health-tested parents. Indoor socialization started; pedigree papers ready at handover.',
    traits: ['Vaccinated', 'Dewormed', 'Pedigree papers', 'Kennel raised'],
    documents: [
      {
        id: 'd1',
        title: 'Vaccination card',
        date: '1 Nov 2026',
        type: 'pdf',
        preview: '/photos/clinic1.jpg',
        verified: true,
      },
    ],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-lab-1',
    title: 'Labrador Puppy',
    type: 'adopt',
    badge: 'Adoption',
    tone: 'adopt',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-nilegold',
    damId: 'vp-bella',
    sireId: 'vp-rex',
    price: 'Free',
    ageMonths: 2,
    gender: 'Female',
    place: 'Maadi',
    city: 'Cairo',
    distance: '4.0 km away',
    postedAtMs: Date.now() - 18000000,
    vaccinated: true,
    microchip: false,
    microchipNumber: '',
    pedigreePapers: [],
    healthGuarantee: false,
    healthGuaranteeDays: 0,
    photos: ['/photos/lab.jpg', '/photos/buddy.jpg'],
    seller: {
      id: 'kennel-nilegold',
      name: 'Nile Gold Kennels',
      avatar: '/photos/seller2.jpg',
      verified: true,
      rating: '4.55',
      reviews: 64,
      memberSince: '2018',
      replyMinutes: 30,
      replyTime: 'Usually replies in 30 min',
      phone: '+20 100 410 2201',
    },
    about: 'Friendly labrador puppy from Nile Gold Kennels. Great with kids; first vaccines done.',
    traits: ['Vaccinated', 'Dewormed', 'Kennel raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: [
      'Fenced yard or daily walks',
      'Meet-and-greet with current pets',
      'Signed adoption contract',
    ],
    lookingFor: null,
  },
  {
    id: 'kennel-husky-1',
    title: 'Siberian Husky Puppy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-desertwind',
    price: '14,000 EGP',
    ageMonths: 3,
    gender: 'Male',
    place: 'New Cairo',
    city: 'Cairo',
    distance: '11 km away',
    postedAtMs: Date.now() - 86400000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/husky1.jpg', '/photos/husky2.jpg', '/photos/luna-face.jpg'],
    seller: {
      id: 'kennel-desertwind',
      name: 'Desert Wind Huskies',
      avatar: '/photos/seller3.jpg',
      verified: true,
      rating: '4.65',
      reviews: 41,
      memberSince: '2020',
      replyMinutes: 60,
      replyTime: 'Usually replies in 1 hour',
      phone: '+20 111 520 3302',
    },
    about: 'Active husky puppy from Desert Wind. Parents eye-cleared; early leash exposure started.',
    traits: ['Vaccinated', 'DNA panel parents', 'Kennel raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-lab-2',
    title: 'Chocolate Lab Puppy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-gizapaws',
    price: '8,800 EGP',
    ageMonths: 2,
    gender: 'Male',
    place: 'Giza',
    city: 'Giza',
    distance: '13 km away',
    postedAtMs: Date.now() - 28800000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/lab.jpg', '/photos/max.jpg'],
    seller: {
      id: 'kennel-gizapaws',
      name: 'Giza Paws Estate',
      avatar: '/photos/seller1.jpg',
      verified: true,
      rating: '4.75',
      reviews: 92,
      memberSince: '2015',
      replyMinutes: 45,
      replyTime: 'Usually replies in 45 min',
      phone: '+20 122 630 4403',
    },
    about: 'Chocolate lab from Giza Paws Estate with outdoor socialization and vet partner checks.',
    traits: ['Vaccinated', 'Microchipped', 'Kennel raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-gsd-1',
    title: 'German Shepherd Puppy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-gizapaws',
    price: '11,500 EGP',
    ageMonths: 2,
    gender: 'Female',
    place: 'Giza',
    city: 'Giza',
    distance: '13 km away',
    postedAtMs: Date.now() - 43200000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/rex.jpg', '/photos/mix.jpg'],
    seller: {
      id: 'kennel-gizapaws',
      name: 'Giza Paws Estate',
      avatar: '/photos/seller1.jpg',
      verified: true,
      rating: '4.92',
      reviews: 92,
      memberSince: '2015',
      replyMinutes: 45,
      replyTime: 'Usually replies in 45 min',
      phone: '+20 122 630 4403',
    },
    about: 'Confident GSD puppy from hip-scored parents. Ideal for an experienced handler.',
    traits: ['Vaccinated', 'Parents hip scored', 'Kennel raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-cav-1',
    title: 'Cavalier Puppy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-helioview',
    price: '15,000 EGP',
    ageMonths: 3,
    gender: 'Female',
    place: 'Heliopolis',
    city: 'Cairo',
    distance: '14 km away',
    postedAtMs: Date.now() - 172800000,
    vaccinated: true,
    microchip: false,
    photos: ['/photos/mia.jpg', '/photos/kitten.jpg'],
    seller: {
      id: 'kennel-helioview',
      name: 'Heliopolis View Kennels',
      avatar: '/photos/seller4.jpg',
      verified: true,
      rating: '4.9',
      reviews: 28,
      memberSince: '2021',
      replyMinutes: 120,
      replyTime: 'Usually replies in 2 hours',
      phone: '+20 100 740 5504',
    },
    about: 'Gentle cavalier from a small Heliopolis litter. Heart-clear dam; apartment-ready.',
    traits: ['Vaccinated', 'Heart-clear dam', 'Kennel raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-gold-2',
    title: 'Golden Retriever Girl',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-sheikhz',
    price: '10,500 EGP',
    ageMonths: 2,
    gender: 'Female',
    place: 'Sheikh Zayed',
    city: 'Giza',
    distance: '24 km away',
    postedAtMs: Date.now() - 21600000,
    vaccinated: true,
    microchip: false,
    photos: ['/photos/feature-pup.jpg', '/photos/buddy.jpg'],
    seller: {
      id: 'kennel-sheikhz',
      name: 'Sheikh Zayed Companions',
      avatar: '/photos/seller5.jpg',
      verified: false,
      rating: '4.6',
      reviews: 15,
      memberSince: '2023',
      replyMinutes: 180,
      replyTime: 'Usually replies in 3 hours',
      phone: '+20 111 850 6605',
    },
    about: 'Home-raised golden girl. Meet parents on visit; limited litter this season.',
    traits: ['Vaccinated', 'Dewormed', 'Home raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
  {
    id: 'kennel-french-1',
    title: 'French Bulldog Puppy',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    kennelId: 'kennel-zamalek',
    price: '28,000 EGP',
    ageMonths: 2,
    gender: 'Male',
    place: 'Zamalek',
    city: 'Cairo',
    distance: '7 km away',
    postedAtMs: Date.now() - 14400000,
    vaccinated: true,
    microchip: true,
    photos: ['/photos/mix.jpg', '/photos/persian.jpg'],
    seller: {
      id: 'kennel-zamalek',
      name: 'Zamalek River Kennels',
      avatar: '/photos/vet-hana.jpg',
      verified: true,
      rating: '4.8',
      reviews: 53,
      memberSince: '2017',
      replyMinutes: 20,
      replyTime: 'Usually replies in 20 min',
      phone: '+20 122 960 7706',
    },
    about: 'Frenchie puppy with BOAS-aware parents and mandatory vet screen before sale.',
    traits: ['Vaccinated', 'Microchipped', 'Vet screened', 'Kennel raised'],
    documents: [],
    vetChecked: true,
    adoptionRequirements: null,
    lookingFor: null,
  },
]

export let marketplaceListings = loadDemo(
  DEMO_STORAGE_KEYS.marketplace,
  seedMarketplaceListings,
)

export function persistMarketplaceListings() {
  saveDemo(DEMO_STORAGE_KEYS.marketplace, marketplaceListings)
}

function persistMarketplace() {
  persistMarketplaceListings()
}

export function upsertMarketplaceListing(listing) {
  if (!listing?.id) return null
  if (!canCustomerPost()) return { ok: false, error: 'restricted' }
  const idx = marketplaceListings.findIndex((item) => item.id === listing.id)
  if (idx >= 0) {
    marketplaceListings[idx] = { ...marketplaceListings[idx], ...listing }
  } else {
    marketplaceListings = [listing, ...marketplaceListings]
  }
  persistMarketplace()
  return marketplaceListings.find((item) => item.id === listing.id)
}

export function patchMarketplaceListing(id, patch) {
  if (!canCustomerPost()) return { ok: false, error: 'restricted' }
  const found = marketplaceListings.find((item) => item.id === id)
  if (!found) return null
  Object.assign(found, patch)
  persistMarketplace()
  return found
}

export async function fetchMarketCards(params = {}) {
  if (!useLiveBackend()) {
    let cards = getCardListings().map((item) => ({
      ...item,
      name: item.name || item.title,
      mode: item.type === 'adopt' ? 'adopt' : item.type === 'swap' ? 'swap' : 'buy',
      category:
        item.category ||
        (/cat/i.test(item.name || '') ? 'cats' : /bird|parrot/i.test(item.name || '') ? 'birds' : 'dogs'),
    }))
    if (params.type || params.mode) {
      const mode =
        params.mode ||
        (params.type === 'sale' || params.type === 'buy'
          ? 'buy'
          : params.type === 'adoption' || params.type === 'adopt'
            ? 'adopt'
            : params.type === 'swap'
              ? 'swap'
              : null)
      if (mode) cards = cards.filter((c) => c.mode === mode || c.type === mode)
    }
    if (params.species && params.species !== 'all') {
      cards = cards.filter((c) => c.category === params.species || c.species === params.species)
    }
    if (params.q) {
      const q = String(params.q).toLowerCase()
      cards = cards.filter((c) => String(c.name || c.title || '').toLowerCase().includes(q))
    }
    return { items: cards, nextCursor: null }
  }
  let viewerId = null
  try {
    const { getAuthState } = await import('../services/auth.service.js')
    viewerId = getAuthState()?.user?.id || null
  } catch {
    viewerId = null
  }
  return ListingsService.browseListings({ ...params, viewerId })
}

export async function fetchListing(id, locale = 'en') {
  if (!useLiveBackend()) return getListing(id)
  return ListingsService.getListingDetail(id, { locale })
}

export async function fetchSimilarListings(listing, limit = 6, locale = 'en') {
  if (!useLiveBackend()) return getSimilarListings(listing, limit)
  return ListingsService.getSimilarListings(listing, limit, { locale })
}

export async function fetchVerifiedSellers(limit = 0, locale = 'en') {
  if (!useLiveBackend()) return getVerifiedSellers(limit)
  return ListingsService.getVerifiedSellerCards(limit, { locale })
}

export async function recordListingView(id) {
  if (!useLiveBackend()) return { ok: true }
  return ListingsService.incrementListingView(id)
}

export async function fetchSavedListingIds() {
  if (!useLiveBackend()) {
    const { getSavedIds } = await import('./profile.js')
    return getSavedIds()?.listings || []
  }
  return ListingsService.listFavoriteListingIds()
}

export async function saveListingFavorite(id) {
  if (!useLiveBackend()) {
    const { saveItem } = await import('./profile.js')
    return saveItem('listings', id)
  }
  const result = await ListingsService.saveFavorite(id)
  await queryClient.invalidateQueries({ queryKey: savedListingIdsQueryKey })
  return result
}

export async function unsaveListingFavorite(id) {
  if (!useLiveBackend()) {
    const { unsaveItem } = await import('./profile.js')
    return unsaveItem('listings', id)
  }
  const result = await ListingsService.unsaveFavorite(id)
  await queryClient.invalidateQueries({ queryKey: savedListingIdsQueryKey })
  return result
}

export function getListing(id) {
  if (useLiveBackend()) {
    const cached = queryClient.getQueryData(listingQueryKey(id))
    if (cached) return cached
  }
  const found = marketplaceListings.find((item) => item.id === id)
  if (found) return found

  const mine = getMyListing(id)
  if (!mine) return null

  const closed = mine.listStatus === 'sold' || mine.listStatus === 'adopted'
  const photos = mine.photos?.length ? mine.photos : [mine.photo, mine.photo].filter(Boolean)
  const traits = []
  if (mine.vaccinated) traits.push('Vaccinated')
  if (mine.neutered) traits.push('Neutered')
  if (mine.breed) traits.push(mine.breed)

  return {
    id: mine.id,
    title: mine.title,
    type: mine.type,
    badge: mine.badge,
    tone: mine.tone,
    status: closed ? 'sold' : 'available',
    isOwn: true,
    price: mine.price,
    ageMonths: (() => {
      const n = Number(String(mine.age || '').replace(/[^\d]/g, ''))
      if (!Number.isFinite(n) || n <= 0) return 12
      // Heuristic: values < 20 treated as years if labeled, else months
      if (/yr|year/i.test(String(mine.age || ''))) return Math.round(n * 12)
      if (/mo|month/i.test(String(mine.age || ''))) return n
      return n > 24 ? n : n * 12
    })(),
    gender: mine.gender,
    place: mine.area || 'Maadi',
    city: 'Cairo',
    distance: '0 km away',
    updatedRecently: true,
    vaccinated: Boolean(mine.vaccinated),
    microchip: false,
    photos: photos.length ? photos : [mine.photo],
    seller: {
      id: 'jana',
      name: 'Jana Gaber',
      avatar: '/photos/avatar.jpg',
      verified: true,
      rating: '5.0',
      reviews: 8,
      memberSince: '2026',
      replyMinutes: 30,
      replyTime: 'Usually replies in 30 min',
      phone: '+20 114 112 0002',
    },
    about:
      mine.description ||
      `Your ${mine.badge.toLowerCase()} listing for ${mine.title}.`,
    traits: traits.length
      ? traits
      : mine.type === 'adopt'
        ? ['Looking for a home']
        : ['Listed on Petze'],
    documents: [],
    vetChecked: Boolean(mine.vaccinated),
    adoptionRequirements: mine.type === 'adopt' ? ['Meet-and-greet required'] : null,
    lookingFor:
      mine.type === 'swap'
        ? mine.swapWishes || 'A compatible playmate nearby'
        : null,
  }
}

export function getSimilarListings(listing, limit = 6) {
  if (!listing) return []
  return marketplaceListings
    .filter(
      (item) =>
        item.id !== listing.id &&
        item.status === 'available' &&
        (item.type === listing.type || item.tone === listing.tone),
    )
    .slice(0, limit)
}

const EMPTY_CARDS = []

export function getCardListings() {
  if (useLiveBackend()) {
    const cached = queryClient.getQueryData(marketListingsQueryKey({}))
    if (cached?.items) return cached.items
    for (const [, value] of queryClient.getQueriesData({ queryKey: ['market-listings'] })) {
      if (value?.items?.length) return value.items
    }
    return EMPTY_CARDS
  }
  return marketplaceListings
    .filter((item) => item.status === 'available' || item.status == null)
    .map((item) => ({
      id: item.id,
      name: item.title,
      ageMonths: item.ageMonths,
      gender: item.gender,
      price: item.type === 'swap' ? 'Swap' : item.price,
      place: item.place,
      postedAtMs: item.postedAtMs,
      updatedRecently: item.updatedRecently,
      photo: item.photos[0],
      seller: item.seller.name,
      sellerId: item.seller.id,
      sellerPhoto: item.seller.avatar,
      rating: item.seller.rating,
      verified: item.seller.verified,
      badge: item.badge,
      tone: item.tone,
      type: item.type,
      isOwn: Boolean(item.isOwn),
      kennelId: item.kennelId || null,
    }))
}

export function getVerifiedSellers(limit = 0, resolveKennelLogo) {
  if (useLiveBackend()) {
    const cached = queryClient.getQueryData(verifiedSellersQueryKey(limit))
    if (cached) return cached
  }
  const map = new Map()
  getCardListings().forEach((item) => {
    if (item.isOwn) return
    if (/^jana\b/i.test(String(item.seller || ''))) return
    if (!item.verified) return
    const key = item.kennelId || item.sellerId || item.seller
    if (!key || map.has(key)) return
    const kennel = item.kennelId && typeof resolveKennelLogo === 'function' ? resolveKennelLogo(item.kennelId) : null
    map.set(key, {
      id: key,
      name: item.seller,
      photo: kennel?.logo || item.sellerPhoto,
      verified: kennel ? Boolean(kennel.verified) : item.verified,
      rating: kennel?.rating != null ? String(kennel.rating) : item.rating || '4.8',
      listingId: item.id,
      kennelId: item.kennelId || null,
    })
  })
  const list = [...map.values()]
  return limit > 0 ? list.slice(0, limit) : list
}

export const reportReasons = [
  'Suspicious or scam',
  'Wrong category',
  'Animal welfare concern',
  'Spam or duplicate',
  'Something else',
]
