import { getCardListings, getListing } from './marketplace.js'
import { getReviewsFor } from './reviews.js'
import {
  getVendorKennelRevision,
  getVendorParents,
  parentToAppShape,
  PUBLIC_KENNEL_TO_VENDOR,
  resolveListingParents,
  subscribeVendorKennel,
} from './vendorKennel.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as KennelsService from '../services/kennels.service.js'

export { subscribeVendorKennel as subscribeKennelParents, getVendorKennelRevision as getKennelParentsRevision }

export const kennelsQueryKey = ['kennels']
export const kennelQueryKey = (id) => ['kennel', id]

export function getListingParents(listing) {
  if (!listing) return []
  if (useLiveBackend()) {
    const cached = queryClient.getQueryData(['listing-parents', listing.id])
    if (cached) return cached
  }
  const fromVendor = resolveListingParents(listing)
  if (fromVendor.length) return fromVendor
  const kennel = listing.kennelId ? kennels.find((k) => k.id === listing.kennelId) : null
  return kennel?.parents ? [...kennel.parents] : []
}

export async function fetchListingParents(listing, locale = 'en') {
  if (!useLiveBackend()) return getListingParents(listing)
  const parents = await KennelsService.getListingParents(listing, { locale })
  if (listing?.id) {
    queryClient.setQueryData(['listing-parents', listing.id], parents)
  }
  return parents
}

export async function fetchKennels(locale = 'en') {
  if (!useLiveBackend()) return getKennels()
  return KennelsService.listKennels({ locale })
}

export async function fetchKennel(id, locale = 'en') {
  if (!useLiveBackend()) return getKennel(id)
  return KennelsService.getKennel(id, { locale })
}

export async function fetchKennelPuppies(kennelId, locale = 'en') {
  if (!useLiveBackend()) return getKennelPuppies(kennelId)
  return KennelsService.getKennelPuppies(kennelId, { locale })
}

export const kennels = [
  {
    id: 'kennel-nilegold',
    name: 'Nile Gold Kennels',
    cover: '/photos/feature-pup.jpg',
    logo: '/photos/buddy.jpg',
    verified: true,
    area: 'Maadi',
    city: 'Cairo',
    yearsActive: 8,
    rating: 4.9,
    reviewCount: 64,
    breeds: ['Golden Retriever', 'Labrador'],
    puppyIds: ['kennel-gold-1', 'kennel-lab-1'],
    phone: '+20 100 410 2201',
    whatsapp: '201004102201',
    address: 'Street 9, Zahraa Maadi, Cairo',
    lat: 29.9588,
    lng: 31.2721,
    visitingHours: [
      { day: 'Sat–Thu', hours: '10 AM – 6 PM' },
      { day: 'Fri', hours: '12 PM – 5 PM' },
    ],
    verification: {
      licenceChecked: true,
      siteVisited: true,
      vetPartner: true,
      checkedAt: 'Sep 2026',
    },
    parents: [
      {
        id: 'pg1',
        name: 'Luna',
        role: 'Dam',
        breed: 'Golden Retriever',
        photo: '/photos/buddy.jpg',
        health: ['Hip scored', 'Eye clear', 'DNA panel'],
      },
      {
        id: 'pg2',
        name: 'Max',
        role: 'Sire',
        breed: 'Golden Retriever',
        photo: '/photos/max.jpg',
        health: ['Hip scored', 'Elbow clear'],
      },
    ],
    about: 'Family kennel focused on temperament-first goldens and labs for Cairo homes.',
  },
  {
    id: 'kennel-desertwind',
    name: 'Desert Wind Huskies',
    cover: '/photos/husky1.jpg',
    logo: '/photos/husky2.jpg',
    verified: true,
    area: 'New Cairo',
    city: 'Cairo',
    yearsActive: 6,
    rating: 4.7,
    reviewCount: 41,
    breeds: ['Siberian Husky', 'Alaskan Malamute'],
    puppyIds: ['kennel-husky-1'],
    phone: '+20 111 520 3302',
    whatsapp: '201115203302',
    address: '90th Street South, New Cairo',
    lat: 30.0248,
    lng: 31.4762,
    visitingHours: [
      { day: 'Daily', hours: '11 AM – 7 PM' },
      { day: 'By appointment', hours: 'Evenings' },
    ],
    verification: {
      licenceChecked: true,
      siteVisited: true,
      vetPartner: true,
      checkedAt: 'Aug 2026',
    },
    parents: [
      {
        id: 'ph1',
        name: 'Storm',
        role: 'Sire',
        breed: 'Siberian Husky',
        photo: '/photos/husky2.jpg',
        health: ['Eye clear', 'DNA panel'],
      },
      {
        id: 'ph2',
        name: 'Sky',
        role: 'Dam',
        breed: 'Siberian Husky',
        photo: '/photos/luna-face.jpg',
        health: ['Hip scored', 'Thyroid normal'],
      },
    ],
    about: 'Working-line huskies raised with early socialization and clear health paperwork.',
  },
  {
    id: 'kennel-gizapaws',
    name: 'Giza Paws Estate',
    cover: '/photos/lab.jpg',
    logo: '/photos/rex.jpg',
    verified: true,
    area: 'Giza',
    city: 'Giza',
    yearsActive: 11,
    rating: 4.8,
    reviewCount: 92,
    breeds: ['Labrador', 'German Shepherd'],
    puppyIds: ['kennel-lab-2', 'kennel-gsd-1'],
    phone: '+20 122 630 4403',
    whatsapp: '201226304403',
    address: 'Pyramids Road, Giza',
    lat: 29.9792,
    lng: 31.1344,
    visitingHours: [
      { day: 'Sat–Wed', hours: '9 AM – 5 PM' },
      { day: 'Thu–Fri', hours: 'Appointment only' },
    ],
    verification: {
      licenceChecked: true,
      siteVisited: true,
      vetPartner: true,
      checkedAt: 'Oct 2026',
    },
    parents: [
      {
        id: 'pl1',
        name: 'Rex',
        role: 'Sire',
        breed: 'German Shepherd',
        photo: '/photos/rex.jpg',
        health: ['Hip scored', 'Elbow clear', 'DM clear'],
      },
      {
        id: 'pl2',
        name: 'Bella',
        role: 'Dam',
        breed: 'Labrador',
        photo: '/photos/lab.jpg',
        health: ['Hip scored', 'PRA clear'],
      },
    ],
    about: 'Long-running Giza kennel with outdoor runs and on-site vet partnership.',
  },
  {
    id: 'kennel-helioview',
    name: 'Heliopolis View Kennels',
    cover: '/photos/mix.jpg',
    logo: '/photos/mia.jpg',
    verified: true,
    area: 'Heliopolis',
    city: 'Cairo',
    yearsActive: 5,
    rating: 4.6,
    reviewCount: 28,
    breeds: ['Cavalier', 'Poodle'],
    puppyIds: ['kennel-cav-1'],
    phone: '+20 100 740 5504',
    whatsapp: '201007405504',
    address: 'El Merghany St., Heliopolis',
    lat: 30.0875,
    lng: 31.3188,
    visitingHours: [
      { day: 'Daily', hours: '12 PM – 8 PM' },
    ],
    verification: {
      licenceChecked: true,
      siteVisited: true,
      vetPartner: false,
      checkedAt: 'Jul 2026',
    },
    parents: [
      {
        id: 'pc1',
        name: 'Olive',
        role: 'Dam',
        breed: 'Cavalier',
        photo: '/photos/mia.jpg',
        health: ['Heart clear', 'DNA panel'],
      },
    ],
    about: 'Small-litter companion breeds for apartment families in East Cairo.',
  },
  {
    id: 'kennel-sheikhz',
    name: 'Sheikh Zayed Companions',
    cover: '/photos/buddy.jpg',
    logo: '/photos/feature-pup.jpg',
    verified: false,
    area: 'Sheikh Zayed',
    city: 'Giza',
    yearsActive: 3,
    rating: 4.4,
    reviewCount: 15,
    breeds: ['Golden Retriever', 'Beagle'],
    puppyIds: ['kennel-gold-2'],
    phone: '+20 111 850 6605',
    whatsapp: '201118506605',
    address: 'Green Belt, Sheikh Zayed',
    lat: 30.0266,
    lng: 30.9788,
    visitingHours: [
      { day: 'Weekends', hours: '10 AM – 4 PM' },
      { day: 'Weekdays', hours: 'By appointment' },
    ],
    verification: {
      licenceChecked: true,
      siteVisited: false,
      vetPartner: true,
      checkedAt: 'Jun 2026',
    },
    parents: [
      {
        id: 'pz1',
        name: 'Daisy',
        role: 'Dam',
        breed: 'Golden Retriever',
        photo: '/photos/feature-pup.jpg',
        health: ['Vaccinated', 'Dewormed'],
      },
    ],
    about: 'Home-based kennel with limited litters and transparent meet-and-greets.',
  },
  {
    id: 'kennel-zamalek',
    name: 'Zamalek River Kennels',
    cover: '/photos/max.jpg',
    logo: '/photos/mix.jpg',
    verified: true,
    area: 'Zamalek',
    city: 'Cairo',
    yearsActive: 9,
    rating: 4.85,
    reviewCount: 53,
    breeds: ['French Bulldog', 'Pug'],
    puppyIds: ['kennel-french-1'],
    phone: '+20 122 960 7706',
    whatsapp: '201229607706',
    address: 'Hassan Sabry St., Zamalek',
    lat: 30.0618,
    lng: 31.2199,
    visitingHours: [
      { day: 'Sat–Thu', hours: '11 AM – 6 PM' },
      { day: 'Fri', hours: 'Closed' },
    ],
    verification: {
      licenceChecked: true,
      siteVisited: true,
      vetPartner: true,
      checkedAt: 'Sep 2026',
    },
    parents: [
      {
        id: 'pf1',
        name: 'Bruno',
        role: 'Sire',
        breed: 'French Bulldog',
        photo: '/photos/mix.jpg',
        health: ['BOAS assessed', 'DNA panel'],
      },
      {
        id: 'pf2',
        name: 'Coco',
        role: 'Dam',
        breed: 'French Bulldog',
        photo: '/photos/persian.jpg',
        health: ['Heart clear', 'Patella normal'],
      },
    ],
    about: 'Boutique kennel for brachy breeds with mandatory vet screening before sale.',
  },
]

const EMPTY_KENNELS = []

export function getKennels() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(kennelsQueryKey) || EMPTY_KENNELS
  }
  return kennels.map((kennel) => ({
    ...kennel,
    puppiesAvailable: kennel.puppyIds.filter((id) => {
      const listing = getListing(id)
      return listing && listing.status === 'available'
    }).length,
  }))
}

export function getKennel(id) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(kennelQueryKey(id)) ||
      (queryClient.getQueryData(kennelsQueryKey) || []).find(
        (k) => k.id === id || k.slug === id || k.uuid === id,
      ) ||
      null
    )
  }
  const found = kennels.find((item) => item.id === id)
  if (!found) return null
  const vendorStoreId = PUBLIC_KENNEL_TO_VENDOR[id]
  const vendorParents = vendorStoreId
    ? getVendorParents(vendorStoreId).map(parentToAppShape)
    : null
  return {
    ...found,
    parents: vendorParents?.length ? vendorParents : found.parents,
    puppiesAvailable: found.puppyIds.filter((pid) => {
      const listing = getListing(pid)
      return listing && listing.status === 'available'
    }).length,
  }
}

export function getKennelByListingId(listingId) {
  const kennel = kennels.find((item) => item.puppyIds.includes(listingId))
  return kennel ? getKennel(kennel.id) : null
}

export function getKennelPuppies(kennelId) {
  const kennel = getKennel(kennelId)
  if (!kennel) return []
  const cards = getCardListings()
  return kennel.puppyIds
    .map((id) => cards.find((card) => card.id === id) || null)
    .filter(Boolean)
}

export function getKennelReviews(kennelId) {
  const kennel = getKennel(kennelId)
  if (!kennel) return []
  const extras = getReviewsFor('kennel', kennelId).map((review) => ({
    id: review.id,
    name: review.name,
    avatar: review.avatar,
    rating: review.rating,
    date: review.date,
    text: review.text || (review.tags?.length ? review.tags.join(' · ') : ''),
    reply: review.reply || null,
    replyFrom: review.replyFrom || kennel.name,
  }))
  const seeded = [
    {
      id: `${kennelId}-r1`,
      name: 'Sara M.',
      avatar: '/photos/seller1.jpg',
      rating: 5,
      date: '4 Nov 2026',
      text: 'Transparent paperwork and a calm visit. Puppy settled in well.',
      reply: 'Thank you Sara — we’re glad your puppy settled in.',
      replyFrom: kennel.name,
    },
    {
      id: `${kennelId}-r2`,
      name: 'Karim H.',
      avatar: '/photos/seller5.jpg',
      rating: 4,
      date: '21 Oct 2026',
      text: 'Parents looked healthy. Would have liked a slightly quieter visiting slot.',
      reply: null,
      replyFrom: null,
    },
  ]
  return [...extras, ...seeded]
}

export function whatsappUrl(kennel) {
  if (useLiveBackend()) return KennelsService.whatsappUrl(kennel)
  return `https://wa.me/${kennel.whatsapp}`
}

export function mapsUrl(kennel) {
  if (useLiveBackend()) return KennelsService.mapsUrl(kennel)
  return `https://www.google.com/maps/search/?api=1&query=${kennel.lat},${kennel.lng}`
}
