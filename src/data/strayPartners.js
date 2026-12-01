import { DEMO_STORAGE_KEYS, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as SosService from '../services/sos.service.js'
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'

export const nearestPartnersQueryKey = (params = {}) => ['sos-nearest-partners', params]
export const myStrayReportsQueryKey = ['my-stray-reports']

export async function fetchNearestPartners({
  animal = 'dog',
  lat,
  lng,
  locale = 'en',
} = {}) {
  if (!useLiveBackend()) return getSortedPartners({ animal })
  if (lat == null || lng == null) throw new Error('lat_lng_required')
  return SosService.nearestSosPartners({
    lat,
    lng,
    animalType: animal || 'other',
    locale,
  })
}

export async function createStrayReportLive(report) {
  if (report?.lat == null || report?.lng == null) {
    throw new Error('stray_location_required')
  }
  if (!useLiveBackend()) {
    saveStrayReport(report)
    return { ...report, id: `mock-${Date.now()}`, status: 'new', live: false }
  }
  const created = await SosService.createStrayReport({
    animalType: report.animal || 'other',
    conditions: report.conditions || [],
    consciousness: report.consciousness || null,
    note: report.note || null,
    addressLine: report.address || null,
    landmark: report.landmark || null,
    photoUrls: report.photos || [],
    lat: report.lat,
    lng: report.lng,
  })
  const merged = {
    ...report,
    ...created,
    notifiedCount: report.notifiedCount || 0,
  }
  saveStrayReport(merged)
  await queryClient.invalidateQueries({ queryKey: myStrayReportsQueryKey })
  return merged
}

export async function fetchMyStrayReports() {
  if (!useLiveBackend()) {
    const local = loadStrayReport()
    return local?.createdAt ? [local] : []
  }
  return SosService.listMyStrayReports()
}

const STORAGE_KEY = 'petze.strayReport'
/** Populated after strayPartners seed; null = all partners enabled. */
let enabledPartnerIds = null

export const strayLocation = {
  label: 'Maadi',
  center: [29.9602, 31.2738],
  zoom: 13,
  address: 'Near Road 9, Maadi, Cairo',
  landmark: 'Outside Degla Park gate',
}

export const animalTypes = [
  { id: 'dog', label: 'Dog' },
  { id: 'cat', label: 'Cat' },
  { id: 'other', label: 'Other' },
]

export const conditionChips = [
  'Bleeding',
  "Can't walk",
  'Hit by car',
  'Weak/sick',
  'Puppy/kitten alone',
  'Trapped',
]

export const consciousnessOptions = [
  { id: 'alert', label: 'Alert' },
  { id: 'weak', label: 'Weak' },
  { id: 'unresponsive', label: 'Unresponsive' },
]

export const photoPool = [
  '/photos/mix.jpg',
  '/photos/buddy.jpg',
  '/photos/lab.jpg',
  '/photos/mia.jpg',
  '/photos/kitten.jpg',
  '/photos/rex.jpg',
]

export const firstAidTips = [
  {
    id: 'distance',
    title: 'Keep a safe distance',
    text: 'Stay calm and give the animal space. Injured animals may bite if scared.',
  },
  {
    id: 'food',
    title: "Don't give food or water",
    text: 'Wait for a partner. Food or water can make some injuries worse.',
  },
  {
    id: 'cover',
    title: 'Cover gently with a cloth',
    text: 'A light blanket or jacket can reduce stress and keep them still.',
  },
  {
    id: 'warm',
    title: 'Keep them warm',
    text: 'Shock makes animals cold. Block wind and keep them dry if you can.',
  },
]

export const strayPartners = [
  {
    id: 'sp-maadi-rescue',
    name: 'Maadi Stray Rescue',
    photo: '/photos/clinic1.jpg',
    area: 'Maadi',
    distanceKm: 1.1,
    openNow: true,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 100 111 2201',
    whatsapp: '201001112201',
    verified: true,
    pinColor: '#ef4444',
    lat: 29.9618,
    lng: 31.2702,
  },
  {
    id: 'sp-nile-intake',
    name: 'Nile Free Intake Vet',
    photo: '/photos/clinic2.jpg',
    area: 'Maadi',
    distanceKm: 1.8,
    openNow: true,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 100 222 3302',
    whatsapp: '201002223302',
    verified: true,
    pinColor: '#ef4444',
    lat: 29.9584,
    lng: 31.2655,
  },
  {
    id: 'sp-degla-shelter',
    name: 'Degla Paw Shelter',
    photo: '/photos/clinic3.jpg',
    area: 'Maadi',
    distanceKm: 2.4,
    openNow: true,
    acceptsDogs: true,
    acceptsCats: false,
    freeIntake: true,
    phone: '+20 111 333 4403',
    whatsapp: '201113334403',
    verified: true,
    pinColor: '#10b981',
    lat: 29.9495,
    lng: 31.2768,
  },
  {
    id: 'sp-zamalek-care',
    name: 'Zamalek Animal Care',
    photo: '/photos/clinic-a.jpg',
    area: 'Zamalek',
    distanceKm: 6.2,
    openNow: true,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: false,
    phone: '+20 122 444 5504',
    whatsapp: '201224445504',
    verified: true,
    pinColor: '#4c6fff',
    lat: 30.0612,
    lng: 31.2201,
  },
  {
    id: 'sp-giza-hope',
    name: 'Giza Hope Rescue',
    photo: '/photos/clinic-d.jpg',
    area: 'Giza',
    distanceKm: 12.5,
    openNow: false,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 100 555 6605',
    whatsapp: '201005556605',
    verified: true,
    pinColor: '#10b981',
    lat: 29.9872,
    lng: 31.1455,
  },
  {
    id: 'sp-newcairo-vet',
    name: 'New Cairo Emergency Vet',
    photo: '/photos/clinic1.jpg',
    area: 'New Cairo',
    distanceKm: 10.8,
    openNow: true,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 111 666 7706',
    whatsapp: '201116667706',
    verified: true,
    pinColor: '#ef4444',
    lat: 30.0264,
    lng: 31.4788,
  },
  {
    id: 'sp-heliopolis-safe',
    name: 'Heliopolis Safe Haven',
    photo: '/photos/clinic2.jpg',
    area: 'Heliopolis',
    distanceKm: 14.1,
    openNow: false,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 100 777 8807',
    whatsapp: '201007778807',
    verified: false,
    pinColor: '#f59e0b',
    lat: 30.0912,
    lng: 31.3244,
  },
  {
    id: 'sp-october-paws',
    name: 'October Paws Shelter',
    photo: '/photos/clinic3.jpg',
    area: '6th of October',
    distanceKm: 22.0,
    openNow: true,
    acceptsDogs: true,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 122 888 9908',
    whatsapp: '201228889908',
    verified: true,
    pinColor: '#10b981',
    lat: 29.9544,
    lng: 30.9212,
  },
  {
    id: 'sp-dokki-clinic',
    name: 'Dokki Free Clinic',
    photo: '/photos/clinic-a.jpg',
    area: 'Dokki',
    distanceKm: 8.4,
    openNow: true,
    acceptsDogs: false,
    acceptsCats: true,
    freeIntake: true,
    phone: '+20 100 999 0010',
    whatsapp: '201009990010',
    verified: true,
    pinColor: '#4c6fff',
    lat: 30.0388,
    lng: 31.2112,
  },
]

export function emptyStrayReport() {
  return {
    photos: [],
    animal: '',
    conditions: [],
    consciousness: '',
    note: '',
    address: '',
    landmark: '',
    // Location must come from GPS or an explicit map pin — never a silent default.
    lat: null,
    lng: null,
    locationSource: null,
    canStay: true,
    createdAt: null,
    notifiedCount: 0,
  }
}

export function saveStrayReport(report) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(report))
  } catch {
    /* ignore */
  }
  return report
}

export function loadStrayReport() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyStrayReport()
    return { ...emptyStrayReport(), ...JSON.parse(raw) }
  } catch {
    return emptyStrayReport()
  }
}

export function clearStrayReport() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

export function getSortedPartners({ animal } = {}) {
  if (useLiveBackend()) {
    const cached =
      queryClient.getQueryData(nearestPartnersQueryKey({ animal })) ||
      queryClient.getQueryData(nearestPartnersQueryKey({})) ||
      []
    if (cached.length) return cached
  }
  return [...strayPartners]
    .filter((partner) => {
      if (Array.isArray(enabledPartnerIds) && !enabledPartnerIds.includes(partner.id)) return false
      if (animal === 'dog' && !partner.acceptsDogs) return false
      if (animal === 'cat' && !partner.acceptsCats) return false
      return true
    })
    .map((partner) => ({
      ...partner,
      openNow:
        openOverrides[partner.id] != null ? openOverrides[partner.id] : partner.openNow,
    }))
    .sort((a, b) => {
      if (a.openNow !== b.openNow) return a.openNow ? -1 : 1
      return a.distanceKm - b.distanceKm
    })
}

export function getNearestOpenPartner(animal) {
  return getSortedPartners({ animal }).find((p) => p.openNow) || getSortedPartners({ animal })[0] || null
}

export function whatsappUrl(partner) {
  return `https://wa.me/${partner.whatsapp}`
}

export function toMapItem(partner) {
  return {
    id: partner.id,
    name: partner.name,
    photo: partner.photo,
    lat: partner.lat,
    lng: partner.lng,
    verified: partner.verified,
    pinColor: partner.pinColor,
    distanceKm: partner.distanceKm,
  }
}

export function summarizeReport(report) {
  const animalLabel =
    animalTypes.find((item) => item.id === report.animal)?.label || 'Animal'
  const condition =
    report.conditions?.length > 0 ? report.conditions.slice(0, 2).join(' · ') : 'Condition unknown'
  const consciousness =
    consciousnessOptions.find((item) => item.id === report.consciousness)?.label || ''
  return {
    animalLabel,
    condition,
    consciousness,
    address: report.address || strayLocation.address,
    landmark: report.landmark || '',
    canStay: Boolean(report.canStay),
    photo: report.photos?.[0] || '/photos/mix.jpg',
    photoCount: report.photos?.length || 0,
  }
}

const adminListeners = new Set()
let adminRevision = 0
/** Admin open/closed override for live SOS partner list. */
let openOverrides = {}
const defaultEnabled = strayPartners.filter((p) => p.freeIntake).map((p) => p.id)
enabledPartnerIds = loadDemo(DEMO_STORAGE_KEYS.strayPartners, defaultEnabled)
if (!Array.isArray(enabledPartnerIds)) enabledPartnerIds = [...defaultEnabled]

export function setPartnerOpenOverride(partnerId, open) {
  if (open == null) delete openOverrides[partnerId]
  else openOverrides[partnerId] = Boolean(open)
  adminRevision += 1
  adminListeners.forEach((l) => l())
}

function persistPartners() {
  saveDemo(DEMO_STORAGE_KEYS.strayPartners, enabledPartnerIds)
}

function notifyAdmin() {
  adminRevision += 1
  persistPartners()
  adminListeners.forEach((l) => l())
}

export function subscribeStrayPartners(listener) {
  adminListeners.add(listener)
  return () => adminListeners.delete(listener)
}

export function getStrayPartnersRevision() {
  return adminRevision
}

export function getStrayPartnerIds() {
  return [...enabledPartnerIds]
}

export function isStrayPartner(providerId) {
  return enabledPartnerIds.includes(providerId)
}

export function setStrayPartner(providerId, enabled) {
  const set = new Set(enabledPartnerIds)
  if (enabled) set.add(providerId)
  else set.delete(providerId)
  enabledPartnerIds = [...set]
  notifyAdmin()
  try {
    logAdminAction({
      admin: getAdminSession()?.name || 'admin',
      action: enabled ? 'stray.partner_on' : 'stray.partner_off',
      targetType: 'provider',
      targetId: providerId,
    })
  } catch {
    /* ignore */
  }
  return isStrayPartner(providerId)
}

registerDemoReload(DEMO_STORAGE_KEYS.strayPartners, (data) => {
  enabledPartnerIds = Array.isArray(data) ? data : [...defaultEnabled]
  adminRevision += 1
  adminListeners.forEach((l) => l())
})
