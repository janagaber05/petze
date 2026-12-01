import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as ProvidersService from '../services/providers.service.js'
import { getCardListings } from './marketplace.js'
import {
  getEditableProfile,
  getProviderBranch,
  getProviderHours,
  getProviderReviews,
  getProviderServicesGuide,
  getProviderStatus,
  getProviderTeam,
  getShelterAdoptionCards,
  isEmergencyAvailable,
} from './providerPanel.js'
import { getReviewsFor } from './reviews.js'
import { mapsUrl, serviceProviders, whatsappUrl } from './services.js'

export const providerProfileQueryKey = (id) => ['provider-profile', id]

export async function fetchProviderProfile(id, locale = 'en') {
  if (!useLiveBackend()) return getMockProviderProfile(id)
  return ProvidersService.getProviderProfile(id, { locale })
}

export async function submitAdoptionApplication(input) {
  if (!useLiveBackend()) {
    return { id: `mock-app-${Date.now()}`, status: 'new' }
  }
  return ProvidersService.submitAdoptionApplication(input)
}

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const galleryPool = [
  '/photos/clinic1.jpg',
  '/photos/clinic2.jpg',
  '/photos/clinic3.jpg',
  '/photos/clinic-a.jpg',
  '/photos/clinic-d.jpg',
  '/photos/vet-hana.jpg',
  '/photos/buddy.jpg',
  '/photos/lab.jpg',
  '/photos/max.jpg',
  '/photos/feature-pup.jpg',
]

const defaultReviews = [
  {
    id: 'r1',
    name: 'Nour A.',
    avatar: '/photos/seller2.jpg',
    pet: 'Luna · Husky',
    rating: 5,
    date: '12 Oct 2026',
    text: 'Very professional and kind with Luna. Clear explanations and fair pricing.',
    photos: ['/photos/husky1.jpg'],
  },
  {
    id: 'r2',
    name: 'Omar K.',
    avatar: '/photos/seller3.jpg',
    pet: 'Milo · Cat',
    rating: 5,
    date: '3 Oct 2026',
    text: 'Quick appointment and the team followed up the next day. Highly recommend.',
    photos: [],
  },
  {
    id: 'r3',
    name: 'Layla M.',
    avatar: '/photos/seller1.jpg',
    pet: 'Rex · Labrador',
    rating: 4,
    date: '28 Sep 2026',
    text: 'Good experience overall. Waiting room was a bit busy on Friday evening.',
    photos: ['/photos/lab.jpg', '/photos/buddy.jpg'],
  },
  {
    id: 'r4',
    name: 'Sara T.',
    avatar: '/photos/seller4.jpg',
    pet: 'Mimi · Persian',
    rating: 5,
    date: '18 Sep 2026',
    text: 'Clean place and gentle handling. Will come back for vaccines.',
    photos: [],
  },
]

function todayLabel() {
  return WEEK[new Date().getDay()]
}

function buildHours(provider) {
  if (provider.open24h) {
    return {
      closesLabel: null,
      opensLabel: null,
      week: WEEK.map((day) => ({
        day,
        hours: 'Open 24h',
        isToday: day === todayLabel(),
      })),
    }
  }
  const open = '9 AM'
  const close = '10 PM'
  return {
    closesLabel: close,
    opensLabel: open,
    week: WEEK.map((day) => ({
      day,
      hours: day === 'Fri' ? '10 AM – 6 PM' : `${open} – ${close}`,
      isToday: day === todayLabel(),
    })),
  }
}

function buildGallery(provider) {
  const extras = galleryPool.filter((src) => src !== provider.photo)
  return [provider.photo, ...extras].slice(0, 6)
}

function buildTags(provider) {
  const tags = []
  if (provider.homeVisits) tags.push('Home visits')
  if (provider.open24h || provider.services.includes('Emergency')) tags.push('Emergency')
  tags.push('Arabic & English')
  if (provider.category === 'training' && provider.formats?.includes('Group')) {
    tags.push('Group classes')
  }
  if (provider.category === 'shelters') tags.push('Adoption')
  return [...new Set(tags)].slice(0, 4)
}

function buildTeam(category) {
  if (category === 'shelters' || category === 'boarding') return []
  if (category === 'groomers') {
    return [
      {
        id: 't1',
        name: 'Mariam F.',
        role: 'Lead groomer',
        years: 8,
        photo: '/photos/seller1.jpg',
      },
      {
        id: 't2',
        name: 'Youssef H.',
        role: 'Stylist',
        years: 4,
        photo: '/photos/seller3.jpg',
      },
    ]
  }
  if (category === 'training') {
    return [
      {
        id: 't1',
        name: 'Karim S.',
        role: 'Head trainer',
        years: 10,
        photo: '/photos/seller3.jpg',
      },
      {
        id: 't2',
        name: 'Dina R.',
        role: 'Behavior coach',
        years: 6,
        photo: '/photos/seller2.jpg',
      },
      {
        id: 't3',
        name: 'Ahmed N.',
        role: 'Puppy specialist',
        years: 5,
        photo: '/photos/seller5.jpg',
      },
    ]
  }
  return [
    {
      id: 't1',
      name: 'Dr. Hana Karim',
      role: 'Lead vet',
      years: 12,
      photo: '/photos/vet-hana.jpg',
    },
    {
      id: 't2',
      name: 'Dr. Lina Farouk',
      role: 'Surgeon',
      years: 9,
      photo: '/photos/vet-lina.jpg',
    },
    {
      id: 't3',
      name: 'Nurse Maya',
      role: 'Head nurse',
      years: 7,
      photo: '/photos/seller4.jpg',
    },
  ]
}

function buildServiceGroups(provider) {
  switch (provider.category) {
    case 'vets':
      return [
        {
          id: 'checkups',
          title: 'Checkups',
          items: [
            { name: 'General checkup', description: 'Full physical exam', fromEgp: 350 },
            { name: 'Senior wellness', description: 'Age-focused screening', fromEgp: 450 },
          ],
        },
        {
          id: 'vaccines',
          title: 'Vaccines',
          items: [
            { name: 'Core vaccines', description: 'Dogs & cats', fromEgp: 280 },
            { name: 'Rabies', description: 'Annual booster', fromEgp: 180 },
          ],
        },
        {
          id: 'diagnostics',
          title: 'Diagnostics',
          items: [
            { name: 'X-ray', description: 'Single view', fromEgp: 600 },
            { name: 'Lab tests', description: 'Blood panel', fromEgp: 400 },
          ],
        },
        {
          id: 'surgery',
          title: 'Surgery',
          items: [
            { name: 'Spay / Neuter', description: 'Includes aftercare plan', fromEgp: 1800 },
            { name: 'Soft tissue', description: 'Quote after consult', fromEgp: 2500 },
          ],
        },
      ]
    case 'groomers':
      return [
        {
          id: 'bath',
          title: 'Bath & brush',
          items: [
            { name: 'Full bath', description: 'Wash, dry, brush-out', fromEgp: 250 },
            { name: 'Deshedding', description: 'Coat care add-on', fromEgp: 180 },
          ],
        },
        {
          id: 'cut',
          title: 'Haircut',
          items: [
            { name: 'Breed cut', description: 'Styled trim', fromEgp: 350 },
            { name: 'Puppy cut', description: 'Gentle first groom', fromEgp: 300 },
          ],
        },
        {
          id: 'spa',
          title: 'Spa packages',
          items: [
            { name: 'Nail trim', description: 'Clip & file', fromEgp: 80 },
            { name: 'Spa day', description: 'Bath + cut + nails', fromEgp: 520 },
          ],
        },
      ]
    case 'boarding':
      return [
        {
          id: 'rooms',
          title: 'Room types',
          items: [
            {
              name: 'Standard suite',
              description: 'Indoor kennel with bedding',
              fromEgp: 280,
              photo: '/photos/clinic1.jpg',
            },
            {
              name: 'Deluxe suite',
              description: 'Larger room + window',
              fromEgp: 420,
              photo: '/photos/clinic2.jpg',
            },
            {
              name: 'VIP villa',
              description: 'Private space + webcam',
              fromEgp: 650,
              photo: '/photos/clinic3.jpg',
            },
          ],
        },
      ]
    case 'training':
      return [
        {
          id: 'programs',
          title: 'Programs',
          items: [
            {
              name: 'Obedience',
              description: 'Sit, stay, leash manners',
              fromEgp: 1200,
              duration: '6 sessions',
              formats: ['Home', 'Center', 'Group'],
            },
            {
              name: 'Puppy training',
              description: 'Socialization & basics',
              fromEgp: 900,
              duration: '4 sessions',
              formats: ['Center', 'Group'],
            },
            {
              name: 'Behavior',
              description: 'Anxiety & reactivity',
              fromEgp: 1600,
              duration: '8 sessions',
              formats: ['Home', 'Online'],
            },
            {
              name: 'Agility',
              description: 'Sport & fitness course',
              fromEgp: 1400,
              duration: '6 sessions',
              formats: ['Center', 'Group'],
            },
          ],
        },
      ]
    case 'shelters':
      return [
        {
          id: 'help',
          title: 'How to help',
          items: [
            {
              name: 'Volunteer',
              description: 'Walks, cleaning, events',
              contact: 'Call or WhatsApp to join',
            },
            {
              name: 'Donate supplies',
              description: 'Food, beds, medicine',
              contact: 'Drop-off during open hours',
            },
            {
              name: 'Foster',
              description: 'Temporary home for a pet',
              contact: 'Apply via WhatsApp',
            },
          ],
        },
      ]
    default:
      return []
  }
}

function buildDescription(provider) {
  const map = {
    vets: `${provider.name} offers trusted veterinary care in ${provider.place}. From routine checkups to emergency support, the team treats pets with patience and clear guidance.`,
    groomers: `${provider.name} is a grooming studio in ${provider.place} focused on gentle handling and breed-aware styling. Walk-ins welcome when slots are free.`,
    boarding: `${provider.name} provides comfortable boarding in ${provider.place} with daily updates and supervised play. Great for weekends or longer stays.`,
    shelters: `${provider.name} rescues and rehomes pets across ${provider.place}. Visit to meet animals ready for adoption or ask how you can help.`,
    training: `${provider.name} helps pets build confidence through structured training in ${provider.place}. Programs adapt to age, energy, and home routine.`,
  }
  return map[provider.category] || `${provider.name} serves pet parents in ${provider.place}.`
}

function statusPill(provider, hours) {
  if (provider.open24h) return { label: 'Open 24h', tone: 'success' }
  if (provider.status === 'closed') {
    return {
      label: hours.opensLabel ? `Closed · Opens ${hours.opensLabel}` : 'Closed',
      tone: 'neutral',
      closed: true,
      opensLabel: hours.opensLabel,
    }
  }
  if (provider.status === 'closes_soon') {
    return {
      label: hours.closesLabel ? `Closes soon · ${hours.closesLabel}` : 'Closes soon',
      tone: 'warn',
    }
  }
  return {
    label: hours.closesLabel ? `Open now · closes ${hours.closesLabel}` : 'Open now',
    tone: 'success',
  }
}

const categoryExtras = {
  groomers: {
    beforeAfter: [
      { id: 'ba1', before: '/photos/mix.jpg', after: '/photos/buddy.jpg' },
      { id: 'ba2', before: '/photos/max.jpg', after: '/photos/lab.jpg' },
      { id: 'ba3', before: '/photos/persian.jpg', after: '/photos/kitten.jpg' },
      { id: 'ba4', before: '/photos/feature-pup.jpg', after: '/photos/husky1.jpg' },
    ],
  },
  boarding: {
    included: ['Walks', 'Cameras', 'Vet on call', 'Meals'],
    requirements: ['Up-to-date vaccines', 'Recent deworming', 'Temperament check'],
  },
  training: {
    certifications: ['CPDT-KA', 'Fear Free', 'Petze Verified Trainer'],
  },
}

const seedProfileOverrides = {
  'vet-paws': {
    description:
      'Paws & Claws Clinic is a full-service vet clinic in Maadi known for calm exam rooms, same-day vaccines, and clear treatment plans for cats and dogs.',
  },
  'shelter-hope': {
    adoptionIds: ['adopt-golden', 'mia-home'],
  },
  'shelter-street': {
    adoptionIds: ['mia-home', 'adopt-golden'],
  },
  'shelter-safe': {
    adoptionIds: ['adopt-golden'],
  },
  'shelter-feathers': {
    adoptionIds: ['mia-home'],
  },
}

const profilesStored = loadDemo(DEMO_STORAGE_KEYS.providerProfiles, null)
let profileOverrides = profilesStored?.profileOverrides
  ? { ...cloneDemo(seedProfileOverrides), ...profilesStored.profileOverrides }
  : cloneDemo(seedProfileOverrides)

function persistProfiles() {
  saveDemo(DEMO_STORAGE_KEYS.providerProfiles, { profileOverrides })
}

export function setProviderProfileOverride(id, patch) {
  profileOverrides[id] = { ...(profileOverrides[id] || {}), ...patch }
  persistProfiles()
}

function adoptionCards(ids) {
  const cards = getCardListings().filter((item) => item.tone === 'adopt')
  if (!ids?.length) return cards.slice(0, 4)
  const matched = ids
    .map((cardId) => cards.find((card) => card.id === cardId))
    .filter(Boolean)
  return matched.length ? matched : cards.slice(0, 4)
}

function tagLabel(tag) {
  const map = {
    homeVisits: 'Home visits',
    emergency: 'Emergency',
    arabic: 'Arabic',
    english: 'English',
    certifiedTrainer: 'Certified trainer',
  }
  return map[tag] || tag
}

function hoursFromPanel(providerId, provider) {
  const panel = getProviderHours(providerId)
  const today = WEEK[new Date().getDay()]
  if (panel.open24h) {
    return {
      closesLabel: null,
      opensLabel: null,
      week: WEEK.map((day) => ({
        day,
        hours: 'Open 24h',
        isToday: day === today,
      })),
    }
  }
  const week = (panel.week || []).map((d) => ({
    day: d.day,
    hours: d.open === false ? 'Closed' : d.hours,
    isToday: d.day === today || (d.day === 'Thu' && today === 'Thu'),
  }))
  if (week.length) {
    const todayRow = week.find((d) => d.isToday) || week[0]
    return {
      closesLabel: todayRow?.hours?.includes('–')
        ? todayRow.hours.split('–')[1]?.trim()
        : null,
      opensLabel: panel.tempClosed ? panel.tempUntil : null,
      week,
      tempClosed: panel.tempClosed,
    }
  }
  return buildHours(provider)
}

function statusPillFromPanel(providerId, provider, hours) {
  const status = getProviderStatus(providerId)
  if (status === 'closed' || hours.tempClosed) {
    return {
      label: hours.opensLabel ? `Closed · Opens ${hours.opensLabel}` : 'Closed',
      tone: 'neutral',
      closed: true,
      opensLabel: hours.opensLabel,
    }
  }
  if (status === 'emergency' || isEmergencyAvailable(providerId)) {
    return { label: 'Emergency available', tone: 'warn' }
  }
  if (provider.open24h || hours.week?.every((d) => d.hours === 'Open 24h')) {
    return { label: 'Open 24h', tone: 'success' }
  }
  return statusPill(provider, hours)
}

export function getProvider(id) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(providerProfileQueryKey(id)) ||
      (queryClient.getQueryData(['service-providers', {}]) || []).find(
        (p) => p.id === id || p.slug === id || p.uuid === id,
      ) ||
      null
    )
  }
  return getProviderBranch(id) || serviceProviders.find((p) => p.id === id) || null
}

export function getProviderProfile(id) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerProfileQueryKey(id)) || null
  }
  return getMockProviderProfile(id)
}

function getMockProviderProfile(id) {
  const provider = getProviderBranch(id) || serviceProviders.find((p) => p.id === id) || null
  if (!provider) return null

  const edits = getEditableProfile(id)
  const hours = hoursFromPanel(id, provider)
  const extras = categoryExtras[provider.category] || {}
  const override = profileOverrides[id] || {}

  const panelReviews = getProviderReviews(id).map((review) => ({
    id: review.id,
    name: review.author || review.name,
    avatar: review.avatar || '/photos/avatar.jpg',
    pet: review.pet,
    rating: review.rating,
    date: review.date,
    text: review.text,
    photos: review.photos || [],
    reply: review.reply || '',
    replyFrom: review.reply ? provider.name : '',
  }))
  const userReviews = getReviewsFor('provider', id).map((review) => ({
    id: review.id,
    name: review.name,
    avatar: review.avatar,
    pet: review.pet,
    rating: review.rating,
    date: review.date,
    text: review.text || (review.tags?.length ? review.tags.join(' · ') : ''),
    photos: review.photos || [],
    reply: review.reply || '',
    replyFrom: review.replyFrom || (review.reply ? provider.name : ''),
  }))
  const byId = new Map()
  ;[...userReviews, ...panelReviews].forEach((r) => {
    if (!byId.has(r.id)) byId.set(r.id, r)
    else {
      const prev = byId.get(r.id)
      byId.set(r.id, {
        ...prev,
        ...r,
        reply: r.reply || prev.reply,
        replyFrom: r.replyFrom || prev.replyFrom,
      })
    }
  })
  const reviews = [...byId.values()]

  const shelterCards = provider.category === 'shelters' ? getShelterAdoptionCards(id) : []
  const adoptionListings =
    shelterCards.length > 0 ? shelterCards : adoptionCards(override.adoptionIds)

  const gallery =
    edits.gallery?.length > 0 ? edits.gallery : buildGallery(provider)
  const tags = (edits.tags || []).map(tagLabel)
  const serviceGroups = getProviderServicesGuide(id)
  const team = getProviderTeam(id).map((m) => ({
    ...m,
    years: m.experience ? Number(String(m.experience).replace(/\D/g, '')) || undefined : m.years,
  }))

  const beforeAfter =
    extras.beforeAfter ||
    serviceGroups
      .flatMap((g) => g.items || [])
      .filter((item) => item.beforePhoto || item.afterPhoto)
      .map((item, i) => ({
        id: `ba-${i}`,
        before: item.beforePhoto,
        after: item.afterPhoto,
      }))

  return {
    ...provider,
    name: edits.nameEn || provider.name,
    gallery,
    logo: edits.logo || provider.photo,
    description: edits.description || override.description || buildDescription(provider),
    tags: tags.length ? tags : buildTags(provider),
    address: `${edits.area || provider.place}, Cairo, Egypt`,
    phone: edits.phone || provider.phone,
    whatsapp: edits.whatsapp || provider.whatsapp,
    hours,
    statusPill: statusPillFromPanel(id, provider, hours),
    team,
    serviceGroups,
    petsTreated: edits.petTypes?.length ? edits.petTypes : provider.petTypes,
    beforeAfter,
    included: extras.included || [],
    requirements: extras.requirements || [],
    certifications: extras.certifications || [],
    adoptionListings,
    reviewCount: provider.reviews + userReviews.length,
    reviews,
    ratingBreakdown: { 5: 72, 4: 18, 3: 6, 2: 3, 1: 1 },
    verifiedAt: 'Oct 2026',
    mapsUrl: mapsUrl(provider),
    whatsappUrl: whatsappUrl(provider),
  }
}

export const providerReportReasons = [
  'Wrong info',
  'Closed permanently',
  'Welfare concern',
  'Other',
]
