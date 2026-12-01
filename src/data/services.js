import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as ProvidersService from '../services/providers.service.js'

export const serviceLocation = {
  label: 'Maadi',
  center: [29.9602, 31.2738],
  zoom: 14,
}

export const providersQueryKey = (params = {}) => ['service-providers', params]

export async function fetchProviders({
  category = 'all',
  locale = 'en',
  lat = serviceLocation.center[0],
  lng = serviceLocation.center[1],
} = {}) {
  if (!useLiveBackend()) return serviceProviders
  return ProvidersService.listProviders({ category, locale, lat, lng })
}

export function getCachedProviders(params = {}) {
  if (!useLiveBackend()) return serviceProviders
  return queryClient.getQueryData(providersQueryKey(params)) || []
}

export const serviceCategories = [
  {
    id: 'all',
    label: 'All',
    icon: 'grid',
    countLabel: '105 near you',
    pinColor: '#0b2545',
  },
  {
    id: 'vets',
    label: 'Vets',
    icon: 'stethoscope',
    countLabel: '48 near you',
    pinColor: '#0b2545',
  },
  {
    id: 'groomers',
    label: 'Groomers',
    icon: 'scissors',
    countLabel: '21 near you',
    pinColor: '#10b981',
  },
  {
    id: 'boarding',
    label: 'Boarding',
    icon: 'kennel',
    countLabel: '12 near you',
    pinColor: '#f59e0b',
  },
  {
    id: 'shelters',
    label: 'Shelters',
    icon: 'paw',
    countLabel: '9 near you',
    pinColor: '#ef4444',
  },
  {
    id: 'training',
    label: 'Training',
    icon: 'training',
    countLabel: '15 near you',
    pinColor: '#0b2545',
  },
]

export const quickFilters = [
  { id: 'open', label: 'Open now' },
  { id: '24h', label: '24h' },
  { id: 'verified', label: 'Verified only' },
  { id: 'rated', label: 'Top rated' },
  { id: 'home', label: 'Home visits' },
  { id: 'nearest', label: 'Nearest' },
]

export const petTypeChips = ['Dogs', 'Cats', 'Birds', 'Exotic']

export const ratingFilters = [
  { id: '4', label: '4+' },
  { id: '4.5', label: '4.5+' },
]

export const trainingTypeChips = ['Obedience', 'Puppy', 'Behavior', 'Agility', 'Guard']

export const trainingFormatChips = ['Home visit', 'At center', 'Online', 'Group']

export const trainingPetAgeChips = ['Puppy', 'Adult', 'Senior']

export const servicesByCategory = {
  vets: ['Vaccines', 'Surgery', 'X-ray', 'Dental', 'Emergency', 'Lab tests'],
  groomers: ['Bath', 'Haircut', 'Nail trim', 'Deshedding', 'Spa'],
  boarding: ['Daycare', 'Overnight', 'Training', 'Pickup'],
  training: ['Obedience', 'Puppy training', 'Behavior', 'Agility', 'Guard'],
  shelters: ['Adoption', 'Rescue', 'Foster', 'Spay/Neuter'],
}

const trainingTypeAliases = {
  Obedience: ['Obedience'],
  Puppy: ['Puppy', 'Puppy training'],
  Behavior: ['Behavior'],
  Agility: ['Agility'],
  Guard: ['Guard'],
}

export const serviceProviders = [
  // Vets
  {
    id: 'vet-paws',
    category: 'vets',
    name: 'Paws & Claws Clinic',
    typeLabel: 'Vet clinic',
    specialty: 'Cats & dogs',
    specialtyAr: 'قطط وكلاب',
    photo: '/photos/clinic1.jpg',
    verified: true,
    rating: 4.9,
    reviews: 210,
    distanceKm: 1.2,
    place: 'Maadi',
    status: 'open',
    open24h: true,
    homeVisits: true,
    petTypes: ['Dogs', 'Cats'],
    services: ['Vaccines', 'Surgery', 'X-ray'],
    phone: '+201001112233',
    whatsapp: '201001112233',
    lat: 29.9618,
    lng: 31.2688,
  },
  {
    id: 'vet-nile',
    category: 'vets',
    name: 'Nile Pet Hospital',
    typeLabel: 'Hospital',
    specialty: 'Emergency & surgery',
    specialtyAr: 'طوارئ وجراحة',
    photo: '/photos/clinic2.jpg',
    verified: true,
    rating: 4.8,
    reviews: 164,
    distanceKm: 2.4,
    place: 'Maadi',
    status: 'open',
    open24h: true,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats', 'Exotic'],
    services: ['Emergency', 'Surgery', 'Lab tests'],
    phone: '+201112223344',
    whatsapp: '201112223344',
    lat: 29.9586,
    lng: 31.2754,
  },
  {
    id: 'vet-care',
    category: 'vets',
    name: 'Care Vet Center',
    typeLabel: 'Vet clinic',
    specialty: 'General care',
    specialtyAr: 'رعاية عامة',
    photo: '/photos/clinic3.jpg',
    verified: true,
    rating: 4.7,
    reviews: 98,
    distanceKm: 3.1,
    place: 'Zahraa Maadi',
    status: 'closes_soon',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs', 'Cats', 'Birds'],
    services: ['Vaccines', 'Dental', 'X-ray'],
    phone: '+201223334455',
    whatsapp: '201223334455',
    lat: 29.9642,
    lng: 31.2812,
  },
  {
    id: 'vet-sunset',
    category: 'vets',
    name: 'Sunset Animal Care',
    typeLabel: 'Vet clinic',
    specialty: 'Cats only',
    specialtyAr: 'قطط فقط',
    photo: '/photos/clinic-a.jpg',
    verified: false,
    rating: 4.4,
    reviews: 52,
    distanceKm: 4.6,
    place: 'Digla',
    status: 'closed',
    open24h: false,
    homeVisits: false,
    petTypes: ['Cats'],
    services: ['Vaccines', 'Dental'],
    phone: '+201005556677',
    whatsapp: '201005556677',
    lat: 29.9551,
    lng: 31.2695,
  },
  {
    id: 'vet-home',
    category: 'vets',
    name: 'Dr. Hana Home Visits',
    typeLabel: 'Mobile vet',
    specialty: 'Home visits',
    specialtyAr: 'زيارات منزلية',
    photo: '/photos/vet-hana.jpg',
    verified: true,
    rating: 4.95,
    reviews: 76,
    distanceKm: 0.8,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs', 'Cats'],
    services: ['Vaccines', 'Lab tests'],
    phone: '+201147778899',
    whatsapp: '201147778899',
    lat: 29.9609,
    lng: 31.2721,
  },
  // Groomers
  {
    id: 'groom-fluff',
    category: 'groomers',
    name: 'Fluff & Buff',
    typeLabel: 'Groomer',
    specialty: 'Dogs & cats',
    specialtyAr: 'كلاب وقطط',
    photo: '/photos/clinic-d.jpg',
    verified: true,
    rating: 4.8,
    reviews: 120,
    distanceKm: 1.5,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats'],
    services: ['Bath', 'Haircut', 'Nail trim'],
    phone: '+201009998877',
    whatsapp: '201009998877',
    lat: 29.9594,
    lng: 31.2702,
  },
  {
    id: 'groom-sparkle',
    category: 'groomers',
    name: 'Sparkle Pets Spa',
    typeLabel: 'Spa',
    specialty: 'Full grooming',
    specialtyAr: 'عناية كاملة',
    photo: '/photos/seller1.jpg',
    verified: true,
    rating: 4.6,
    reviews: 88,
    distanceKm: 2.8,
    place: 'New Maadi',
    status: 'closes_soon',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs'],
    services: ['Bath', 'Deshedding', 'Spa'],
    phone: '+201015551122',
    whatsapp: '201015551122',
    lat: 29.9635,
    lng: 31.2778,
  },
  {
    id: 'groom-cut',
    category: 'groomers',
    name: 'Cutie Cuts',
    typeLabel: 'Groomer',
    specialty: 'Small breeds',
    specialtyAr: 'سلالات صغيرة',
    photo: '/photos/seller2.jpg',
    verified: false,
    rating: 4.3,
    reviews: 41,
    distanceKm: 3.4,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats'],
    services: ['Haircut', 'Nail trim'],
    phone: '+201026667788',
    whatsapp: '201026667788',
    lat: 29.9572,
    lng: 31.2746,
  },
  {
    id: 'groom-mobile',
    category: 'groomers',
    name: 'Mobile Paw Polish',
    typeLabel: 'Mobile groomer',
    specialty: 'At your door',
    specialtyAr: 'عند بابك',
    photo: '/photos/seller4.jpg',
    verified: true,
    rating: 4.7,
    reviews: 63,
    distanceKm: 1.9,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs', 'Cats'],
    services: ['Bath', 'Haircut', 'Spa'],
    phone: '+201037778899',
    whatsapp: '201037778899',
    lat: 29.9611,
    lng: 31.2804,
  },
  // Boarding
  {
    id: 'board-happy',
    category: 'boarding',
    name: 'Happy Tails Boarding',
    typeLabel: 'Kennel',
    specialty: 'Dogs & cats',
    specialtyAr: 'كلاب وقطط',
    photo: '/photos/clinic1.jpg',
    verified: true,
    rating: 4.7,
    reviews: 95,
    distanceKm: 2.1,
    place: 'Maadi',
    status: 'open',
    open24h: true,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats'],
    services: ['Daycare', 'Overnight', 'Pickup'],
    phone: '+201048889900',
    whatsapp: '201048889900',
    lat: 29.9655,
    lng: 31.2715,
  },
  {
    id: 'board-oasis',
    category: 'boarding',
    name: 'Pet Oasis Lodge',
    typeLabel: 'Boarding',
    specialty: 'Large yard',
    specialtyAr: 'فناء واسع',
    photo: '/photos/clinic2.jpg',
    verified: true,
    rating: 4.5,
    reviews: 70,
    distanceKm: 4.2,
    place: 'Basateen',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs'],
    services: ['Overnight', 'Training'],
    phone: '+201059990011',
    whatsapp: '201059990011',
    lat: 29.9544,
    lng: 31.2828,
  },
  {
    id: 'board-cozy',
    category: 'boarding',
    name: 'Cozy Cat Stay',
    typeLabel: 'Cattery',
    specialty: 'Cats only',
    specialtyAr: 'قطط فقط',
    photo: '/photos/persian.jpg',
    verified: false,
    rating: 4.2,
    reviews: 33,
    distanceKm: 2.9,
    place: 'Digla',
    status: 'closed',
    open24h: false,
    homeVisits: false,
    petTypes: ['Cats'],
    services: ['Daycare', 'Overnight'],
    phone: '+201060001122',
    whatsapp: '201060001122',
    lat: 29.9568,
    lng: 31.2669,
  },
  {
    id: 'board-train',
    category: 'boarding',
    name: 'Bark Academy Stay',
    typeLabel: 'Board & train',
    specialty: 'Training packages',
    specialtyAr: 'باقات تدريب',
    photo: '/photos/lab.jpg',
    verified: true,
    rating: 4.85,
    reviews: 54,
    distanceKm: 5.1,
    place: 'Autostrad',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs'],
    services: ['Overnight', 'Training', 'Pickup'],
    phone: '+201071112233',
    whatsapp: '201071112233',
    lat: 29.9668,
    lng: 31.2851,
  },
  // Shelters
  {
    id: 'shelter-hope',
    category: 'shelters',
    name: 'Hope Animal Shelter',
    typeLabel: 'Shelter',
    specialty: 'Rescue & adopt',
    specialtyAr: 'إنقاذ وتبنّي',
    photo: '/photos/mix.jpg',
    verified: true,
    rating: 4.9,
    reviews: 140,
    distanceKm: 3.3,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats'],
    services: ['Adoption', 'Rescue', 'Foster'],
    adoptionCount: 12,
    phone: '+201082223344',
    whatsapp: '201082223344',
    lat: 29.9589,
    lng: 31.2789,
  },
  {
    id: 'shelter-street',
    category: 'shelters',
    name: 'Street Paws Egypt',
    typeLabel: 'Rescue',
    specialty: 'Street animals',
    specialtyAr: 'حيوانات الشارع',
    photo: '/photos/max.jpg',
    verified: true,
    rating: 4.6,
    reviews: 101,
    distanceKm: 4.8,
    place: 'Zahraa Maadi',
    status: 'open',
    open24h: true,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats'],
    services: ['Rescue', 'Spay/Neuter', 'Adoption'],
    adoptionCount: 8,
    phone: '+201093334455',
    whatsapp: '201093334455',
    lat: 29.9627,
    lng: 31.2844,
  },
  {
    id: 'shelter-feathers',
    category: 'shelters',
    name: 'Feather Friends',
    typeLabel: 'Shelter',
    specialty: 'Birds & exotics',
    specialtyAr: 'طيور وغرائب',
    photo: '/photos/parrot.jpg',
    verified: false,
    rating: 4.1,
    reviews: 27,
    distanceKm: 6.2,
    place: 'Helwan',
    status: 'closes_soon',
    open24h: false,
    homeVisits: false,
    petTypes: ['Birds', 'Exotic'],
    services: ['Adoption', 'Rescue'],
    adoptionCount: 5,
    phone: '+201104445566',
    whatsapp: '201104445566',
    lat: 29.9512,
    lng: 31.2733,
  },
  {
    id: 'shelter-safe',
    category: 'shelters',
    name: 'Safe Haven Pets',
    typeLabel: 'Shelter',
    specialty: 'Foster network',
    specialtyAr: 'شبكة رعاية مؤقتة',
    photo: '/photos/kitten.jpg',
    verified: true,
    rating: 4.75,
    reviews: 66,
    distanceKm: 2.6,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs', 'Cats'],
    services: ['Foster', 'Adoption', 'Spay/Neuter'],
    adoptionCount: 15,
    phone: '+201115556677',
    whatsapp: '201115556677',
    lat: 29.9601,
    lng: 31.2677,
  },
  // Training
  {
    id: 'train-sit',
    category: 'training',
    name: 'Sit Stay School',
    typeLabel: 'Trainer',
    specialty: 'Obedience',
    specialtyAr: 'طاعة',
    photo: '/photos/buddy.jpg',
    verified: true,
    rating: 4.9,
    reviews: 112,
    distanceKm: 1.4,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs'],
    petAges: ['Puppy', 'Adult'],
    services: ['Obedience', 'Puppy training', 'Behavior'],
    formats: ['Home visit', 'Group'],
    formatCaption: 'Home visits · Group classes',
    phone: '+201121112233',
    whatsapp: '201121112233',
    lat: 29.9597,
    lng: 31.2718,
  },
  {
    id: 'train-pup',
    category: 'training',
    name: 'Puppy Pro Classes',
    typeLabel: 'Training school',
    specialty: 'Puppies & basics',
    specialtyAr: 'جراءراء وأساسيات',
    photo: '/photos/feature-pup.jpg',
    verified: true,
    rating: 4.7,
    reviews: 86,
    distanceKm: 2.3,
    place: 'Zahraa Maadi',
    status: 'open',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs'],
    petAges: ['Puppy'],
    services: ['Puppy training', 'Obedience'],
    formats: ['At center', 'Group'],
    formatCaption: 'At center · Group classes',
    phone: '+201132223344',
    whatsapp: '201132223344',
    lat: 29.9631,
    lng: 31.2762,
  },
  {
    id: 'train-agile',
    category: 'training',
    name: 'Agile Paws Club',
    typeLabel: 'Agility',
    specialty: 'Sport & fitness',
    specialtyAr: 'رياضة ولياقة',
    photo: '/photos/lab.jpg',
    verified: true,
    rating: 4.8,
    reviews: 64,
    distanceKm: 3.6,
    place: 'Digla',
    status: 'closes_soon',
    open24h: false,
    homeVisits: false,
    petTypes: ['Dogs'],
    petAges: ['Adult'],
    services: ['Agility', 'Obedience'],
    formats: ['At center', 'Group'],
    formatCaption: 'At center · Group classes',
    phone: '+201143334455',
    whatsapp: '201143334455',
    lat: 29.9561,
    lng: 31.2699,
  },
  {
    id: 'train-calm',
    category: 'training',
    name: 'Calm Canine Behavior',
    typeLabel: 'Behaviorist',
    specialty: 'Behavior & anxiety',
    specialtyAr: 'سلوك وقلق',
    photo: '/photos/vet-lina.jpg',
    verified: true,
    rating: 4.95,
    reviews: 49,
    distanceKm: 1.8,
    place: 'Maadi',
    status: 'open',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs', 'Cats'],
    petAges: ['Puppy', 'Adult', 'Senior'],
    services: ['Behavior', 'Obedience'],
    formats: ['Home visit', 'Online'],
    formatCaption: 'Home visits · Online',
    phone: '+201154445566',
    whatsapp: '201154445566',
    lat: 29.9614,
    lng: 31.2749,
  },
  {
    id: 'train-guard',
    category: 'training',
    name: 'Guardian K9 Academy',
    typeLabel: 'Protection trainer',
    specialty: 'Guard & protection',
    specialtyAr: 'حراسة وحماية',
    photo: '/photos/max.jpg',
    verified: true,
    rating: 4.6,
    reviews: 38,
    distanceKm: 4.1,
    place: 'New Maadi',
    status: 'open',
    open24h: false,
    homeVisits: true,
    petTypes: ['Dogs'],
    petAges: ['Adult'],
    services: ['Guard', 'Obedience', 'Agility'],
    formats: ['Home visit', 'At center'],
    formatCaption: 'Home visits · At center',
    phone: '+201165556677',
    whatsapp: '201165556677',
    lat: 29.9648,
    lng: 31.2795,
  },
]

export const defaultFilters = {
  distanceKm: 20,
  openNow: false,
  open24h: false,
  verifiedOnly: false,
  petTypes: [],
  services: [],
  rating: null,
  trainingTypes: [],
  formats: [],
  petAges: [],
}

function matchesTrainingType(provider, types) {
  if (!types.length) return true
  return types.some((type) => {
    const aliases = trainingTypeAliases[type] || [type]
    return aliases.some((alias) => provider.services.includes(alias))
  })
}

export function statusMeta(status) {
  if (status === 'open') return { label: 'Open now', tone: 'success' }
  if (status === 'closes_soon') return { label: 'Closes soon', tone: 'warn' }
  return { label: 'Closed', tone: 'neutral' }
}

export function filterProviders({
  providers = serviceProviders,
  category = 'all',
  query = '',
  quick = [],
  filters = defaultFilters,
}) {
  const q = query.trim().toLowerCase()
  const activeCategory = !category || category === 'all' ? null : category

  let list = providers.filter((p) => {
    if (activeCategory && p.category !== activeCategory) return false
    if (q) {
      const hay = `${p.name} ${p.typeLabel} ${p.specialty} ${p.place} ${p.services.join(' ')} ${
        p.formatCaption || ''
      }`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    if (p.distanceKm > filters.distanceKm) return false
    if (filters.openNow && p.status !== 'open' && p.status !== 'closes_soon') return false
    if (filters.open24h && !p.open24h) return false
    if (filters.verifiedOnly && !p.verified) return false
    if (filters.rating === '4' && p.rating < 4) return false
    if (filters.rating === '4.5' && p.rating < 4.5) return false
    if (filters.petTypes.length && !filters.petTypes.some((t) => p.petTypes.includes(t))) return false
    if (filters.services.length && !filters.services.some((s) => p.services.includes(s))) return false
    if (!matchesTrainingType(p, filters.trainingTypes || [])) return false
    if (
      filters.formats?.length &&
      !(p.formats || []).some((f) => filters.formats.includes(f))
    ) {
      return false
    }
    if (
      filters.petAges?.length &&
      !(p.petAges || []).some((age) => filters.petAges.includes(age))
    ) {
      return false
    }
    return true
  })

  if (quick.includes('open')) {
    list = list.filter((p) => p.status === 'open' || p.status === 'closes_soon')
  }
  if (quick.includes('24h')) list = list.filter((p) => p.open24h)
  if (quick.includes('verified')) list = list.filter((p) => p.verified)
  if (quick.includes('rated')) list = list.filter((p) => p.rating >= 4.7)
  if (quick.includes('home')) list = list.filter((p) => p.homeVisits)
  if (quick.includes('nearest')) {
    list = [...list].sort((a, b) => a.distanceKm - b.distanceKm)
  }

  return list
}

export function emergencyOpenCount() {
  return serviceProviders.filter((p) => {
    if (p.category !== 'vets') return false
    if (p.status === 'closed') return false
    return Boolean(p.open24h)
  }).length
}

export function mapsUrl(provider) {
  return `https://www.google.com/maps/search/?api=1&query=${provider.lat},${provider.lng}`
}

export function whatsappUrl(provider) {
  return `https://wa.me/${provider.whatsapp}`
}
