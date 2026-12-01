import { getReviewsFor } from './reviews.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as PlacesService from '../services/places.service.js'

export const placesLocation = {
  label: 'Maadi',
  center: [29.9602, 31.2738],
  zoom: 13,
}

export const placesQueryKey = (params = {}) => ['places', params]
export const placeQueryKey = (id) => ['place', id]
export const placeReviewsQueryKey = (id) => ['place-reviews', id]

export async function fetchPlaces({
  category = 'all',
  cityId = null,
  locale = 'en',
  lat = placesLocation.center[0],
  lng = placesLocation.center[1],
} = {}) {
  if (!useLiveBackend()) return getPlacesMock()
  return PlacesService.listPlaces({ category, cityId, locale, lat, lng })
}

export async function fetchPlace(id, { locale = 'en' } = {}) {
  if (!useLiveBackend()) return getPlaceMock(id)
  return PlacesService.getPlace(id, { locale })
}

export async function fetchPlaceReviews(id) {
  if (!useLiveBackend()) return getPlaceReviewsMock(id)
  return PlacesService.listPlaceReviews(id)
}

export async function savePlaceLive(id) {
  if (!useLiveBackend()) return id
  return PlacesService.savePlace(id)
}

export async function unsavePlaceLive(id) {
  if (!useLiveBackend()) return id
  return PlacesService.unsavePlace(id)
}

export const placeCategories = [
  { id: 'all', label: 'All' },
  { id: 'cafes', label: 'Cafés' },
  { id: 'restaurants', label: 'Restaurants' },
  { id: 'parks', label: 'Parks' },
  { id: 'malls', label: 'Malls' },
  { id: 'hotels', label: 'Hotels' },
  { id: 'day-trips', label: 'Day trips' },
]

export const placeAreas = [
  'Maadi',
  'Zamalek',
  'New Cairo',
  'Heliopolis',
  'Dokki',
  'Giza',
  '6th of October',
  'Sheikh Zayed',
]

export const dogSizes = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
]

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function hours(open = '9 AM', close = '11 PM', friOpen = '10 AM', friClose = '11 PM') {
  return WEEK.map((day) => ({
    day,
    hours: day === 'Fri' ? `${friOpen} – ${friClose}` : `${open} – ${close}`,
    isToday: day === WEEK[new Date().getDay()],
  }))
}

function isOpenNow(week) {
  const today = week.find((row) => row.isToday)
  if (!today) return false
  const text = today.hours.toLowerCase()
  if (text.includes('24')) return true
  return true
}

export const places = [
  {
    id: 'cafe-pawfee',
    name: 'Pawfee Maadi',
    category: 'cafes',
    categoryLabel: 'Café',
    area: 'Maadi',
    distanceKm: 0.8,
    rating: 4.8,
    reviews: 126,
    verified: true,
    photo: '/photos/food.jpg',
    photos: ['/photos/food.jpg', '/photos/food-b.jpg', '/photos/clinic1.jpg'],
    pinColor: '#0b2545',
    lat: 29.9612,
    lng: 31.2715,
    setting: 'indoor',
    dogSizes: ['small', 'medium', 'large'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: true,
    offLeash: false,
    tags: ['Indoor allowed', 'Water bowls', 'Pet menu'],
    amenities: ['Water bowls', 'Pet treats', 'Shade', 'Wi‑Fi'],
    policy: {
      indoor: true,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium', 'Large'],
      notes: 'Dogs welcome on patio and indoor seats with a mat.',
    },
    hours: hours('8 AM', '12 AM'),
    address: '12 Road 9, Maadi, Cairo',
    phone: '+20 100 555 0190',
    about: 'Specialty coffee with a dedicated pet patio and a small dog menu.',
  },
  {
    id: 'cafe-tailbean',
    name: 'Tail & Bean',
    category: 'cafes',
    categoryLabel: 'Café',
    area: 'Zamalek',
    distanceKm: 6.4,
    rating: 4.6,
    reviews: 88,
    verified: true,
    photo: '/photos/food-b.jpg',
    photos: ['/photos/food-b.jpg', '/photos/food-c.jpg', '/photos/food-d.jpg'],
    pinColor: '#0b2545',
    lat: 30.0621,
    lng: 31.2194,
    setting: 'outdoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: true,
    waterBowls: true,
    petMenu: false,
    offLeash: false,
    tags: ['Outdoor seating', 'Cats welcome', 'Water bowls'],
    amenities: ['Water bowls', 'High chairs', 'Garden seats'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: true,
      cats: true,
      sizes: ['Small', 'Medium'],
      notes: 'Garden tables only. Cats in carriers indoors at the counter.',
    },
    hours: hours('9 AM', '11 PM'),
    address: '26 Hassan Sabry St., Zamalek',
    phone: '+20 111 222 3340',
    about: 'Quiet garden café popular with small dogs and laptop pet parents.',
  },
  {
    id: 'rest-barkyard',
    name: 'The Barkyard',
    category: 'restaurants',
    categoryLabel: 'Restaurant',
    area: 'New Cairo',
    distanceKm: 11.2,
    rating: 4.7,
    reviews: 210,
    verified: true,
    photo: '/photos/food-c.jpg',
    photos: ['/photos/food-c.jpg', '/photos/food.jpg', '/photos/feature-pup.jpg'],
    pinColor: '#10b981',
    lat: 30.0275,
    lng: 31.4752,
    setting: 'outdoor',
    dogSizes: ['small', 'medium', 'large'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: true,
    offLeash: false,
    tags: ['Pet menu', 'Water bowls', 'Large dogs OK'],
    amenities: ['Pet menu', 'Valet', 'Kids menu', 'Water bowls'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium', 'Large'],
      notes: 'Terrace seating for dogs. Staff provide water and a simple pet plate.',
    },
    hours: hours('12 PM', '1 AM', '1 PM', '1 AM'),
    address: '90th Street South, New Cairo',
    phone: '+20 100 777 2211',
    about: 'Casual grill with a dog-friendly terrace and weekend brunch.',
  },
  {
    id: 'rest-nilepaws',
    name: 'Nile Paws Kitchen',
    category: 'restaurants',
    categoryLabel: 'Restaurant',
    area: 'Maadi',
    distanceKm: 1.5,
    rating: 4.5,
    reviews: 64,
    verified: false,
    photo: '/photos/food-d.jpg',
    photos: ['/photos/food-d.jpg', '/photos/food-b.jpg'],
    pinColor: '#10b981',
    lat: 29.9568,
    lng: 31.2599,
    setting: 'outdoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: false,
    tags: ['Outdoor seating', 'Water bowls'],
    amenities: ['River view', 'Water bowls', 'Shade'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium'],
      notes: 'Dogs on the open deck only. Please keep them off dining chairs.',
    },
    hours: hours('1 PM', '12 AM'),
    address: 'Corniche el Nile, Maadi',
    phone: '+20 122 333 4488',
    about: 'Nile-view dinners with a relaxed leash-friendly deck.',
  },
  {
    id: 'park-degla',
    name: 'Degla Natural Protectorate',
    category: 'parks',
    categoryLabel: 'Park',
    area: 'Maadi',
    distanceKm: 2.1,
    rating: 4.9,
    reviews: 340,
    verified: true,
    photo: '/photos/feature-pup.jpg',
    photos: ['/photos/feature-pup.jpg', '/photos/buddy.jpg', '/photos/lab.jpg', '/photos/mix.jpg'],
    pinColor: '#10b981',
    lat: 29.9488,
    lng: 31.2781,
    setting: 'outdoor',
    dogSizes: ['small', 'medium', 'large'],
    catsAllowed: false,
    waterBowls: false,
    petMenu: false,
    offLeash: true,
    tags: ['Off-leash area', 'Large dogs OK', 'Trails'],
    amenities: ['Trails', 'Parking', 'Off-leash zone', 'Benches'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: false,
      cats: false,
      sizes: ['Small', 'Medium', 'Large'],
      notes: 'Leash on entry paths. Off-leash in marked morning hours if under voice control.',
    },
    hours: hours('6 AM', '6 PM', '6 AM', '5 PM'),
    address: 'Zahraa Maadi, Cairo',
    phone: '+20 100 200 3001',
    about: 'Desert trails and open space — a favorite morning walk for Maadi dogs.',
  },
  {
    id: 'park-family',
    name: 'Family Park',
    category: 'parks',
    categoryLabel: 'Park',
    area: 'New Cairo',
    distanceKm: 12.8,
    rating: 4.4,
    reviews: 152,
    verified: true,
    photo: '/photos/buddy.jpg',
    photos: ['/photos/buddy.jpg', '/photos/lab.jpg', '/photos/max.jpg'],
    pinColor: '#10b981',
    lat: 30.0201,
    lng: 31.4922,
    setting: 'outdoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: false,
    tags: ['Water bowls', 'Lawn areas'],
    amenities: ['Lawn', 'Cafés nearby', 'Parking', 'Water stations'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium'],
      notes: 'Dogs on leash in public lawns. Avoid playground zones.',
    },
    hours: hours('8 AM', '10 PM'),
    address: 'International Garden, New Cairo',
    phone: '+20 100 555 8899',
    about: 'Big lawns and weekend picnics with well-behaved leashed dogs.',
  },
  {
    id: 'mall-point90',
    name: 'Point 90 Mall',
    category: 'malls',
    categoryLabel: 'Mall',
    area: 'New Cairo',
    distanceKm: 10.5,
    rating: 4.3,
    reviews: 97,
    verified: true,
    photo: '/photos/clinic-d.jpg',
    photos: ['/photos/clinic-d.jpg', '/photos/clinic1.jpg', '/photos/food-c.jpg'],
    pinColor: '#f59e0b',
    lat: 30.0258,
    lng: 31.4948,
    setting: 'indoor',
    dogSizes: ['small'],
    catsAllowed: false,
    waterBowls: false,
    petMenu: false,
    offLeash: false,
    tags: ['Indoor allowed', 'Small dogs'],
    amenities: ['AC', 'Pet-friendly stores', 'Parking'],
    policy: {
      indoor: true,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small'],
      notes: 'Small dogs in carriers or on short leash. Check individual store rules.',
    },
    hours: hours('10 AM', '12 AM'),
    address: 'AUC Avenue, New Cairo',
    phone: '+20 2 2537 0000',
    about: 'Select pet-friendly corridors and outdoor plaza seating.',
  },
  {
    id: 'mall-cairofestival',
    name: 'Cairo Festival City',
    category: 'malls',
    categoryLabel: 'Mall',
    area: 'New Cairo',
    distanceKm: 9.8,
    rating: 4.2,
    reviews: 188,
    verified: false,
    photo: '/photos/clinic2.jpg',
    photos: ['/photos/clinic2.jpg', '/photos/clinic3.jpg'],
    pinColor: '#f59e0b',
    lat: 30.0289,
    lng: 31.4088,
    setting: 'outdoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: false,
    tags: ['Outdoor plaza', 'Water bowls'],
    amenities: ['Outdoor plaza', 'Water bowls', 'Parking'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium'],
      notes: 'Pets on the outdoor plaza only — not inside the mall halls.',
    },
    hours: hours('10 AM', '12 AM'),
    address: 'Cairo Festival City, New Cairo',
    phone: '+20 2 2614 0000',
    about: 'Outdoor plaza walks between errands; keep dogs leashed.',
  },
  {
    id: 'hotel-sofitelmaadi',
    name: 'Pet Stay Maadi',
    category: 'hotels',
    categoryLabel: 'Hotel',
    area: 'Maadi',
    distanceKm: 1.9,
    rating: 4.7,
    reviews: 54,
    verified: true,
    photo: '/photos/clinic3.jpg',
    photos: ['/photos/clinic3.jpg', '/photos/clinic-a.jpg', '/photos/food.jpg'],
    pinColor: '#0b2545',
    lat: 29.9591,
    lng: 31.2655,
    setting: 'indoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: true,
    waterBowls: true,
    petMenu: true,
    offLeash: false,
    tags: ['Indoor allowed', 'Cats welcome', 'Pet menu'],
    amenities: ['Pet beds', 'Room service treats', 'Garden walk'],
    policy: {
      indoor: true,
      outdoor: true,
      leashRequired: true,
      cats: true,
      sizes: ['Small', 'Medium'],
      notes: 'Advance notice required. Extra cleaning fee may apply.',
    },
    hours: hours('24h', '24h', '24h', '24h').map((row) => ({ ...row, hours: 'Open 24h' })),
    address: 'Street 9, Maadi',
    phone: '+20 2 2358 0000',
    about: 'Boutique rooms with pet beds and a quiet garden loop.',
  },
  {
    id: 'hotel-gizapaws',
    name: 'Giza Garden Suites',
    category: 'hotels',
    categoryLabel: 'Hotel',
    area: 'Giza',
    distanceKm: 14.2,
    rating: 4.5,
    reviews: 41,
    verified: true,
    photo: '/photos/clinic-a.jpg',
    photos: ['/photos/clinic-a.jpg', '/photos/husky1.jpg'],
    pinColor: '#0b2545',
    lat: 29.9773,
    lng: 31.1325,
    setting: 'outdoor',
    dogSizes: ['small', 'medium', 'large'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: false,
    tags: ['Large dogs OK', 'Garden'],
    amenities: ['Garden', 'Parking', 'Water bowls'],
    policy: {
      indoor: true,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium', 'Large'],
      notes: 'Lobby welcome with leash. Ground-floor suites preferred for large dogs.',
    },
    hours: hours('24h', '24h').map((row) => ({ ...row, hours: 'Open 24h' })),
    address: 'Pyramids Road, Giza',
    phone: '+20 2 3388 1122',
    about: 'Garden suites near the pyramids with dog-friendly ground floors.',
  },
  {
    id: 'day-saqqara',
    name: 'Saqqara Day Out',
    category: 'day-trips',
    categoryLabel: 'Day trip',
    area: 'Giza',
    distanceKm: 28.5,
    rating: 4.6,
    reviews: 73,
    verified: true,
    photo: '/photos/husky2.jpg',
    photos: ['/photos/husky2.jpg', '/photos/luna.jpg', '/photos/mix.jpg'],
    pinColor: '#ef4444',
    lat: 29.8714,
    lng: 31.2164,
    setting: 'outdoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: false,
    tags: ['Day trip', 'Water bowls', 'Shade stops'],
    amenities: ['Guided walk', 'Water stops', 'Parking'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: true,
      cats: false,
      sizes: ['Small', 'Medium'],
      notes: 'Pets stay outside museum buildings. Bring water and a short leash.',
    },
    hours: hours('8 AM', '4 PM'),
    address: 'Saqqara archaeological area, Giza',
    phone: '+20 100 444 7788',
    about: 'Morning heritage walk with leash-friendly outdoor routes.',
  },
  {
    id: 'day-fayoum',
    name: 'Fayoum Lakeside',
    category: 'day-trips',
    categoryLabel: 'Day trip',
    area: 'Giza',
    distanceKm: 95,
    rating: 4.8,
    reviews: 59,
    verified: true,
    photo: '/photos/luna-face.jpg',
    photos: ['/photos/luna-face.jpg', '/photos/luna.jpg', '/photos/feature-pup.jpg'],
    pinColor: '#ef4444',
    lat: 29.3084,
    lng: 30.8441,
    setting: 'outdoor',
    dogSizes: ['small', 'medium', 'large'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: true,
    tags: ['Off-leash area', 'Beach day', 'Large dogs OK'],
    amenities: ['Lakeside path', 'Off-leash beach strip', 'Parking'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: false,
      cats: false,
      sizes: ['Small', 'Medium', 'Large'],
      notes: 'Leash near cafés. Off-leash on the marked sand strip if friendly.',
    },
    hours: hours('7 AM', '6 PM'),
    address: 'Tunis Village / lakeside, Fayoum',
    phone: '+20 111 555 9090',
    about: 'Weekend lakeside day trip with an open stretch for social dogs.',
  },
  {
    id: 'cafe-octpaws',
    name: 'October Paws Lounge',
    category: 'cafes',
    categoryLabel: 'Café',
    area: '6th of October',
    distanceKm: 22.4,
    rating: 4.4,
    reviews: 47,
    verified: false,
    photo: '/photos/mia.jpg',
    photos: ['/photos/mia.jpg', '/photos/kitten.jpg', '/photos/food-b.jpg'],
    pinColor: '#0b2545',
    lat: 29.9522,
    lng: 30.9235,
    setting: 'indoor',
    dogSizes: ['small', 'medium'],
    catsAllowed: true,
    waterBowls: true,
    petMenu: true,
    offLeash: false,
    tags: ['Indoor allowed', 'Cats welcome', 'Pet menu'],
    amenities: ['Pet menu', 'AC', 'Water bowls'],
    policy: {
      indoor: true,
      outdoor: true,
      leashRequired: true,
      cats: true,
      sizes: ['Small', 'Medium'],
      notes: 'Cats and small dogs welcome indoors. Large dogs on the terrace.',
    },
    hours: hours('10 AM', '12 AM'),
    address: 'Mall of Arabia vicinity, 6th of October',
    phone: '+20 100 321 6540',
    about: 'Family café with indoor mats and a simple pet brunch plate.',
  },
  {
    id: 'park-sheikh',
    name: 'Sheikh Zayed Green Belt',
    category: 'parks',
    categoryLabel: 'Park',
    area: 'Sheikh Zayed',
    distanceKm: 24.1,
    rating: 4.5,
    reviews: 112,
    verified: true,
    photo: '/photos/rex.jpg',
    photos: ['/photos/rex.jpg', '/photos/max.jpg', '/photos/lab.jpg'],
    pinColor: '#10b981',
    lat: 30.0271,
    lng: 30.9755,
    setting: 'outdoor',
    dogSizes: ['small', 'medium', 'large'],
    catsAllowed: false,
    waterBowls: true,
    petMenu: false,
    offLeash: true,
    tags: ['Off-leash area', 'Water bowls', 'Large dogs OK'],
    amenities: ['Jogging path', 'Off-leash hour', 'Water bowls'],
    policy: {
      indoor: false,
      outdoor: true,
      leashRequired: false,
      cats: false,
      sizes: ['Small', 'Medium', 'Large'],
      notes: 'Off-leash 7–9 AM in Zone B. Leash after 9 AM.',
    },
    hours: hours('6 AM', '9 PM'),
    address: 'Green Belt, Sheikh Zayed',
    phone: '+20 100 888 1212',
    about: 'Neighborhood green belt with a timed off-leash window.',
  },
]

function withOpenStatus(place) {
  const openNow = isOpenNow(place.hours)
  return { ...place, openNow }
}

function getPlacesMock() {
  return places.map(withOpenStatus)
}

function getPlaceMock(id) {
  const found = places.find((item) => item.id === id)
  return found ? withOpenStatus(found) : null
}

export function getPlaces() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(placesQueryKey({})) || []
  }
  return getPlacesMock()
}

export function getPlace(id) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(placeQueryKey(id)) ||
      (queryClient.getQueryData(placesQueryKey({})) || []).find((p) => p.id === id) ||
      null
    )
  }
  return getPlaceMock(id)
}

export function emptyPlaceFilters() {
  return {
    areas: [],
    setting: 'any',
    dogSizes: [],
    catsAllowed: false,
    waterBowls: false,
    petMenu: false,
    offLeash: false,
  }
}

export function filterPlaces({
  list = getPlaces(),
  query = '',
  category = 'all',
  filters = emptyPlaceFilters(),
} = {}) {
  const q = query.trim().toLowerCase()
  return list.filter((place) => {
    if (category !== 'all' && place.category !== category) return false
    if (q) {
      const hay = `${place.name} ${place.area} ${place.categoryLabel} ${place.tags.join(' ')}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    if (filters.areas?.length && !filters.areas.includes(place.area)) return false
    if (filters.setting === 'indoor' && place.setting !== 'indoor') return false
    if (filters.setting === 'outdoor' && place.setting !== 'outdoor') return false
    if (filters.dogSizes?.length && !filters.dogSizes.every((size) => place.dogSizes.includes(size))) {
      return false
    }
    if (filters.catsAllowed && !place.catsAllowed) return false
    if (filters.waterBowls && !place.waterBowls) return false
    if (filters.petMenu && !place.petMenu) return false
    if (filters.offLeash && !place.offLeash) return false
    return true
  })
}

export function mapsUrl(place) {
  return `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`
}

function getPlaceReviewsMock(id) {
  const place = getPlaceMock(id)
  if (!place) return []
  const extras = getReviewsFor('place', id).map((review) => ({
    id: review.id,
    name: review.name,
    avatar: review.avatar,
    rating: review.rating,
    date: review.date,
    text: review.text || (review.tags?.length ? review.tags.join(' · ') : ''),
    photos: review.photos || [],
  }))
  const seeded = [
    {
      id: `${id}-r1`,
      name: 'Nour A.',
      avatar: '/photos/seller2.jpg',
      rating: 5,
      date: '2 Nov 2026',
      text: 'Staff brought water right away and Luna loved the patio.',
      photos: place.photos.slice(0, 1),
    },
    {
      id: `${id}-r2`,
      name: 'Omar K.',
      avatar: '/photos/seller3.jpg',
      rating: 4,
      date: '18 Oct 2026',
      text: 'Great spot. A bit busy on Fridays but very pet-aware.',
      photos: [],
    },
  ]
  return [...extras, ...seeded]
}

export function getPlaceReviews(id) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(placeReviewsQueryKey(id)) || []
  }
  return getPlaceReviewsMock(id)
}

export function toMapItem(place) {
  return {
    id: place.id,
    name: place.name,
    photo: place.photo,
    lat: place.lat,
    lng: place.lng,
    verified: place.verified,
    category: place.category,
    pinColor: place.pinColor,
    rating: place.rating,
    distanceKm: place.distanceKm,
  }
}
