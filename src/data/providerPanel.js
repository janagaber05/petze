import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as SosService from '../services/sos.service.js'
import * as ProviderPanelService from '../services/providerPanel.service.js'
import { submitReport } from './adminReports.js'
import { isProviderSuspended, isVetSosExcluded } from './adminModeration.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import { marketplaceListings, upsertMarketplaceListing } from './marketplace.js'
import { syncVendorReviewReply } from './reviews.js'
import { serviceProviders } from './services.js'
import { resolveProviderType } from './providerTypes.js'

export const providerBranchesQueryKey = (ids = []) => ['provider-branches', ...(ids || [])]
export const providerHoursQueryKey = (id) => ['provider-hours', id]
export const providerServicesQueryKey = (id) => ['provider-services', id]
export const providerReviewsQueryKey = (id) => ['provider-reviews', id]
export const providerTeamQueryKey = (id) => ['provider-team', id]
export const providerProfileQueryKey = (id) => ['provider-profile', id]
export const providerDashboardQueryKey = (id, range) => ['provider-dashboard', id, range]
export const providerAdoptionsQueryKey = (id) => ['provider-adoptions', id]
export const providerMedicalRequestsQueryKey = (id) => ['provider-medical-requests', id]
export const providerVerificationQueryKey = () => ['provider-verification']

export async function fetchProviderBranches(providerIds = []) {
  if (!useLiveBackend()) return getProviderBranches(providerIds)
  const list = await ProviderPanelService.listMyProviders()
  const filtered = providerIds?.length
    ? list.filter((p) => providerIds.includes(p.id) || providerIds.includes(p.uuid))
    : list
  queryClient.setQueryData(providerBranchesQueryKey(providerIds), filtered)
  for (const p of filtered) {
    queryClient.setQueryData(['provider-branch', p.id], p)
  }
  return filtered
}

export async function fetchProviderHours(providerId) {
  if (!useLiveBackend()) return getProviderHours(providerId)
  const hours = await ProviderPanelService.getHours(providerId)
  queryClient.setQueryData(providerHoursQueryKey(providerId), hours)
  return hours
}

export async function fetchProviderServices(providerId) {
  if (!useLiveBackend()) return getProviderServicesGuide(providerId)
  const groups = await ProviderPanelService.listServicesGuide(providerId)
  queryClient.setQueryData(providerServicesQueryKey(providerId), groups)
  return groups
}

export async function fetchProviderReviews(providerId) {
  if (!useLiveBackend()) return getProviderReviews(providerId)
  const list = await ProviderPanelService.listProviderReviews(providerId)
  queryClient.setQueryData(providerReviewsQueryKey(providerId), list)
  return list
}

export async function fetchProviderTeam(providerId) {
  if (!useLiveBackend()) return getProviderTeam(providerId)
  const list = await ProviderPanelService.listTeam(providerId)
  queryClient.setQueryData(providerTeamQueryKey(providerId), list)
  return list
}

export async function fetchEditableProfile(providerId) {
  if (!useLiveBackend()) return getEditableProfile(providerId)
  const profile = await ProviderPanelService.getEditableProfile(providerId)
  queryClient.setQueryData(providerProfileQueryKey(providerId), profile)
  return profile
}

export async function fetchDashboardKpis(providerId, rangeDays = 7) {
  if (!useLiveBackend()) return getDashboardKpis(providerId, rangeDays)
  const kpis = await ProviderPanelService.getDashboardKpis(providerId)
  queryClient.setQueryData(providerDashboardQueryKey(providerId, rangeDays), kpis)
  return kpis
}

export async function fetchAdoptionBundle(providerId) {
  if (!useLiveBackend()) {
    return {
      pets: getAdoptionPets(providerId),
      apps: getAdoptionApplications(providerId),
    }
  }
  const [pets, apps] = await Promise.all([
    ProviderPanelService.listAdoptionPets(providerId),
    ProviderPanelService.listAdoptionApplications(providerId),
  ])
  queryClient.setQueryData(providerAdoptionsQueryKey(providerId), { pets, apps })
  return { pets, apps }
}

export async function fetchProviderVerification() {
  if (!useLiveBackend()) return null
  const app = await ProviderPanelService.getVerificationApplication()
  queryClient.setQueryData(providerVerificationQueryKey(), app)
  return app
}

export async function fetchMedicalVerificationRequests(providerId) {
  if (!useLiveBackend()) return []
  const list = await ProviderPanelService.listVerificationRequests(providerId)
  queryClient.setQueryData(providerMedicalRequestsQueryKey(providerId), list)
  return list
}

export async function verifyMedicalRequest(recordId, providerId, expectedUpdatedAt) {
  if (!useLiveBackend()) return { ok: true }
  const row = await ProviderPanelService.verifyMedicalRecord(recordId, expectedUpdatedAt)
  if (providerId) {
    await queryClient.invalidateQueries({ queryKey: providerMedicalRequestsQueryKey(providerId) })
  }
  return row
}

export async function rejectMedicalRequest(recordId, reason, providerId) {
  if (!useLiveBackend()) return { ok: true }
  const row = await ProviderPanelService.rejectMedicalRecord(recordId, reason)
  if (providerId) {
    await queryClient.invalidateQueries({ queryKey: providerMedicalRequestsQueryKey(providerId) })
  }
  return row
}

const listeners = new Set()
let revision = 0

const WEEK_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']

const seedStatusById = Object.fromEntries(
  serviceProviders.map((p) => [
    p.id,
    p.status === 'closed' ? 'closed' : p.open24h && p.category === 'vets' ? 'emergency' : 'open',
  ]),
)

const seedEmergencyById = Object.fromEntries(
  serviceProviders
    .filter((p) => p.category === 'vets')
    .map((p) => [p.id, Boolean(p.open24h || p.services?.includes('Emergency'))]),
)

const seedAdoptionPets = {
  'shelter-hope': [
    {
      id: 'ap-1',
      name: 'Mango',
      species: 'Dog',
      breed: 'Mixed',
      age: '2y',
      sex: 'Male',
      gender: 'Male',
      photo: '/photos/mix.jpg',
      photos: ['/photos/mix.jpg'],
      vaccinated: true,
      description: 'Friendly mixed breed looking for an active home.',
      requirements: ['Fenced yard', 'Home visit'],
      status: 'available',
    },
    {
      id: 'ap-2',
      name: 'Nala',
      species: 'Cat',
      breed: 'Domestic',
      age: '1y',
      sex: 'Female',
      gender: 'Female',
      photo: '/photos/kitten.jpg',
      photos: ['/photos/kitten.jpg'],
      vaccinated: true,
      description: 'Curious indoor cat, great with calm homes.',
      requirements: ['Indoor only'],
      status: 'available',
    },
    {
      id: 'ap-3',
      name: 'Rocky',
      species: 'Dog',
      breed: 'Lab mix',
      age: '4y',
      sex: 'Male',
      gender: 'Male',
      photo: '/photos/lab.jpg',
      photos: ['/photos/lab.jpg'],
      vaccinated: true,
      description: 'Gentle lab mix.',
      requirements: [],
      status: 'adopted',
    },
  ],
}

const seedAdoptionApps = {
  'shelter-hope': [
    {
      id: 'aa-1',
      petId: 'ap-1',
      petName: 'Mango',
      applicant: 'Sara H.',
      phone: '01005556677',
      answers: 'Fenced yard, previous dog owner.',
      status: 'new',
      at: Date.now() - 7200000,
    },
    {
      id: 'aa-2',
      petId: 'ap-2',
      petName: 'Nala',
      applicant: 'Omar K.',
      phone: '01220001122',
      answers: 'Apartment, works from home.',
      status: 'contacted',
      at: Date.now() - 86400000,
    },
  ],
}

const seedTickets = [
  {
    id: 't-1',
    subject: 'Profile photo not updating',
    status: 'open',
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 't-2',
    subject: 'Verification question',
    status: 'resolved',
    createdAt: Date.now() - 86400000 * 10,
  },
]

const seedNotifications = [
  {
    id: 'n1',
    type: 'review',
    title: 'New 5★ review',
    body: 'Nour A. left a review on your profile.',
    unread: true,
    at: Date.now() - 3600000,
  },
  {
    id: 'n2',
    type: 'verification',
    title: 'Verification approved',
    body: 'Your documents were approved. Your profile is live.',
    unread: false,
    at: Date.now() - 86400000 * 3,
  },
  {
    id: 'n3',
    type: 'announcement',
    title: 'Petze tip',
    body: 'Add gallery photos to boost profile views.',
    unread: true,
    at: Date.now() - 86400000,
  },
]

const seedNotifPrefs = { email: true, sms: true, inPanel: true }

const stored = loadDemo(DEMO_STORAGE_KEYS.providerPanel, null)

let statusById = stored?.statusById
  ? { ...seedStatusById, ...stored.statusById }
  : { ...seedStatusById }
let emergencyById = stored?.emergencyById
  ? { ...seedEmergencyById, ...stored.emergencyById }
  : { ...seedEmergencyById }
let hoursById = stored?.hoursById ? cloneDemo(stored.hoursById) : {}
let profileEdits = stored?.profileEdits ? cloneDemo(stored.profileEdits) : {}
let teamById = stored?.teamById ? cloneDemo(stored.teamById) : {}
let servicesById = stored?.servicesById ? cloneDemo(stored.servicesById) : {}
let reviewsState = stored?.reviewsState ? cloneDemo(stored.reviewsState) : {}
let notifPrefs = stored?.notifPrefs
  ? { ...seedNotifPrefs, ...stored.notifPrefs }
  : { ...seedNotifPrefs }
let tickets = Array.isArray(stored?.tickets) ? stored.tickets : cloneDemo(seedTickets)
let notifications = Array.isArray(stored?.notifications)
  ? stored.notifications
  : cloneDemo(seedNotifications)
let adoptionPets = stored?.adoptionPets
  ? cloneDemo(stored.adoptionPets)
  : cloneDemo(seedAdoptionPets)
let adoptionApps = stored?.adoptionApps
  ? cloneDemo(stored.adoptionApps)
  : cloneDemo(seedAdoptionApps)

function dayKey(d = new Date()) {
  const x = new Date(d)
  return x.toISOString().slice(0, 10)
}

function emptyDayCounts() {
  return { view: 0, call: 0, whatsapp: 0, directions: 0, sosView: 0 }
}

function seedEventsForProviders() {
  const out = {}
  serviceProviders.forEach((p, pi) => {
    out[p.id] = {}
    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date()
      d.setHours(12, 0, 0, 0)
      d.setDate(d.getDate() - i)
      const key = dayKey(d)
      const base = 3 + ((i * 5 + pi * 3 + p.id.length) % 9)
      out[p.id][key] = {
        view: base + (i % 6),
        call: Math.max(0, Math.floor(base / 2) - (i % 2)),
        whatsapp: Math.max(0, Math.floor(base * 0.7)),
        directions: Math.max(0, Math.floor(base * 0.45)),
        sosView: p.category === 'vets' ? Math.max(0, Math.floor(base * 0.35) + (i % 3)) : 0,
      }
    }
  })
  return out
}

let eventsById = stored?.eventsById ? cloneDemo(stored.eventsById) : seedEventsForProviders()
let documentsById = stored?.documentsById ? cloneDemo(stored.documentsById) : {}
let emergencyToggledAt = stored?.emergencyToggledAt ? cloneDemo(stored.emergencyToggledAt) : {}

function persistPanel() {
  saveDemo(DEMO_STORAGE_KEYS.providerPanel, {
    statusById,
    emergencyById,
    hoursById,
    profileEdits,
    teamById,
    servicesById,
    reviewsState,
    notifPrefs,
    tickets,
    notifications,
    adoptionPets,
    adoptionApps,
    eventsById,
    documentsById,
    emergencyToggledAt,
  })
}

function notify() {
  revision += 1
  persistPanel()
  listeners.forEach((l) => l())
}

export function subscribeProviderPanel(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getProviderPanelRevision() {
  return revision
}

export function trackProviderEvent(providerId, type) {
  if (!providerId) return
  const key = dayKey(new Date())
  if (!eventsById[providerId]) eventsById[providerId] = {}
  if (!eventsById[providerId][key]) eventsById[providerId][key] = emptyDayCounts()
  const map = {
    view: 'view',
    call: 'call',
    whatsapp: 'whatsapp',
    directions: 'directions',
    sos: 'sosView',
    sosView: 'sosView',
  }
  const field = map[type]
  if (!field) return
  eventsById[providerId][key][field] = (eventsById[providerId][key][field] || 0) + 1
  notify()
}

function sumEvents(providerId, fromDate, toDate) {
  const days = eventsById[providerId] || {}
  const totals = emptyDayCounts()
  const series = []
  const cursor = new Date(fromDate)
  cursor.setHours(12, 0, 0, 0)
  const end = new Date(toDate)
  end.setHours(12, 0, 0, 0)
  while (cursor <= end) {
    const key = dayKey(cursor)
    const row = days[key] || emptyDayCounts()
    totals.view += row.view || 0
    totals.call += row.call || 0
    totals.whatsapp += row.whatsapp || 0
    totals.directions += row.directions || 0
    totals.sosView += row.sosView || 0
    series.push({
      day: key.slice(5),
      dayKey: key,
      taps: (row.call || 0) + (row.whatsapp || 0) + (row.directions || 0),
      view: row.view || 0,
      call: row.call || 0,
      whatsapp: row.whatsapp || 0,
      directions: row.directions || 0,
      sosView: row.sosView || 0,
    })
    cursor.setDate(cursor.getDate() + 1)
  }
  return { totals, series }
}

function pctChange(curr, prev) {
  if (!prev) return curr ? 100 : 0
  return Math.round(((curr - prev) / prev) * 1000) / 10
}

function rangeWindow(days) {
  const end = new Date()
  end.setHours(12, 0, 0, 0)
  const start = new Date(end)
  start.setDate(start.getDate() - (days - 1))
  const prevEnd = new Date(start)
  prevEnd.setDate(prevEnd.getDate() - 1)
  const prevStart = new Date(prevEnd)
  prevStart.setDate(prevStart.getDate() - (days - 1))
  return { start, end, prevStart, prevEnd }
}

export function pushProviderNotification(n) {
  notifications = [
    {
      id: n.id || `n-${Date.now()}`,
      type: n.type || 'announcement',
      titleKey: n.titleKey || '',
      title: n.title || '',
      body: n.body || '',
      unread: n.unread !== false,
      at: n.at || Date.now(),
      to: n.to || '/provider/notifications',
      providerId: n.providerId || null,
    },
    ...notifications,
  ]
  notify()
}

/** App-written review → provider panel inbox + review list */
export function ingestAppProviderReview(providerId, review) {
  if (!providerId || !review) return
  const list = getProviderReviews(providerId)
  if (list.some((r) => r.id === review.id)) return
  reviewsState[providerId] = [
    {
      id: review.id,
      author: review.name || 'Petze member',
      name: review.name || 'Petze member',
      avatar: review.avatar || '/photos/avatar.jpg',
      rating: review.rating,
      text: review.text || '',
      date: review.date || '',
      pet: review.pet || '',
      photos: review.photos || [],
      reply: '',
      reported: false,
    },
    ...list,
  ]
  pushProviderNotification({
    type: 'review',
    titleKey: 'provider.notifs.newReview',
    title: 'New review',
    body: `${review.name || 'Someone'} left a ${review.rating}★ review.`,
    to: '/provider/reviews',
    providerId,
  })
  notify()
}

export function getProfileCompleteness(providerId) {
  const edits = getEditableProfile(providerId)
  const hours = getProviderHours(providerId)
  const services = getProviderServicesGuide(providerId)
  const team = getProviderTeam(providerId)
  const type = resolveProviderType(getProviderBranch(providerId))
  const needsTeam = ['vet', 'groomer', 'trainer', 'boarding'].includes(type)
  const checks = [
    { id: 'logo', ok: Boolean(edits.logo), tipKey: 'provider.dash.tip.logo', to: '/provider/profile' },
    { id: 'cover', ok: Boolean(edits.cover), tipKey: 'provider.dash.tip.cover', to: '/provider/profile' },
    {
      id: 'gallery',
      ok: (edits.gallery || []).length >= 5,
      tipKey: 'provider.dash.tip.gallery',
      to: '/provider/profile',
    },
    {
      id: 'descEn',
      ok: Boolean(String(edits.description || '').trim()),
      tipKey: 'provider.dash.tip.descEn',
      to: '/provider/profile',
    },
    {
      id: 'descAr',
      ok: Boolean(String(edits.descriptionAr || '').trim()),
      tipKey: 'provider.dash.tip.descAr',
      to: '/provider/profile',
    },
    {
      id: 'phone',
      ok: Boolean(String(edits.phone || '').replace(/\D/g, '').length),
      tipKey: 'provider.dash.tip.phone',
      to: '/provider/profile',
    },
    {
      id: 'whatsapp',
      ok: Boolean(String(edits.whatsapp || '').replace(/\D/g, '').length),
      tipKey: 'provider.dash.tip.whatsapp',
      to: '/provider/profile',
    },
    {
      id: 'hours',
      ok: Boolean(hours?.week?.length),
      tipKey: 'provider.dash.tip.hours',
      to: '/provider/hours',
    },
    {
      id: 'services',
      ok: services.some((g) => g.items?.length),
      tipKey: 'provider.dash.tip.services',
      to: '/provider/services',
    },
    {
      id: 'location',
      ok: edits.lat != null && edits.lng != null,
      tipKey: 'provider.dash.tip.location',
      to: '/provider/profile',
    },
  ]
  if (needsTeam) {
    checks.push({
      id: 'team',
      ok: team.length > 0,
      tipKey: 'provider.dash.tip.team',
      to: '/provider/team',
    })
  }
  const done = checks.filter((c) => c.ok).length
  const completeness = Math.round((done / checks.length) * 100)
  const tips = checks.filter((c) => !c.ok)
  return { completeness, tips, checks }
}


export function getProviderBranches(providerIds = []) {
  if (useLiveBackend()) {
    const cached = queryClient.getQueryData(providerBranchesQueryKey(providerIds))
    if (cached) return cached
    const all = queryClient.getQueriesData({ queryKey: ['provider-branch'] })
    const list = []
    for (const [, row] of all) {
      if (row && (!providerIds?.length || providerIds.includes(row.id) || providerIds.includes(row.uuid))) {
        list.push(row)
      }
    }
    return list
  }
  return providerIds
    .map((id) => serviceProviders.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => applyLiveBranch(p))
}

export function getProviderBranch(providerId) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(['provider-branch', providerId]) ||
      getProviderBranches([providerId])[0] ||
      null
    )
  }
  const found = serviceProviders.find((p) => p.id === providerId)
  return found ? applyLiveBranch(found) : null
}

function applyLiveBranch(provider) {
  if (!provider) return null
  const edits = profileEdits[provider.id] || {}
  const status = statusById[provider.id]
  const hours = hoursById[provider.id]
  const open24h = hours ? Boolean(hours.open24h) : provider.open24h
  let appStatus = provider.status
  if (status === 'closed' || hours?.tempClosed) appStatus = 'closed'
  else if (status === 'open' || status === 'emergency') appStatus = 'open'
  return {
    ...provider,
    name: edits.nameEn || provider.name,
    photo: edits.logo || provider.photo,
    phone: edits.phone || provider.phone,
    whatsapp: edits.whatsapp || provider.whatsapp,
    place: edits.area || provider.place,
    lat: edits.lat ?? provider.lat,
    lng: edits.lng ?? provider.lng,
    homeVisits: edits.homeVisits != null ? edits.homeVisits : provider.homeVisits,
    petTypes: edits.petTypes || provider.petTypes,
    open24h,
    status: appStatus,
  }
}

/** Sync live panel fields onto the shared serviceProviders row (in place). */
function syncBranchRow(providerId) {
  const row = serviceProviders.find((p) => p.id === providerId)
  if (!row) return
  const live = applyLiveBranch(row)
  row.name = live.name
  row.photo = live.photo
  row.phone = live.phone
  row.whatsapp = live.whatsapp
  row.place = live.place
  row.lat = live.lat
  row.lng = live.lng
  row.homeVisits = live.homeVisits
  row.petTypes = live.petTypes
  row.open24h = live.open24h
  row.status = live.status
}

export function getProviderStatus(providerId) {
  if (useLiveBackend()) {
    const branch = getProviderBranch(providerId)
    if (!branch) return 'closed'
    if (branch.openStatus === 'emergency' || branch.emergencyAvailable) return 'emergency'
    return branch.openStatus === 'closed' || branch.status === 'closed' ? 'closed' : 'open'
  }
  return statusById[providerId] || 'closed'
}

export function cycleProviderStatus(providerId) {
  const type = resolveProviderType(getProviderBranch(providerId))
  const cur = getProviderStatus(providerId)
  let next = 'open'
  if (cur === 'open') next = type === 'vet' ? 'emergency' : 'closed'
  else if (cur === 'emergency') next = 'closed'
  else next = 'open'
  if (useLiveBackend()) {
    return ProviderPanelService.setOpenStatus(providerId, next).then(async () => {
      await fetchProviderBranches()
      notify()
      return next
    })
  }
  statusById[providerId] = next
  if (next === 'emergency') emergencyById[providerId] = true
  syncBranchRow(providerId)
  notify()
  return next
}

export function setProviderStatus(providerId, status) {
  if (useLiveBackend()) {
    return ProviderPanelService.setOpenStatus(providerId, status).then(async () => {
      await fetchProviderBranches()
      notify()
    })
  }
  statusById[providerId] = status
  syncBranchRow(providerId)
  notify()
}

export function isEmergencyAvailable(providerId) {
  if (useLiveBackend()) {
    return Boolean(getProviderBranch(providerId)?.emergencyAvailable)
  }
  return Boolean(emergencyById[providerId])
}

export function setEmergencyAvailable(providerId, on) {
  if (useLiveBackend()) {
    return ProviderPanelService.setEmergencyAvailable(providerId, on).then(async (enabled) => {
      await fetchProviderBranches()
      notify()
      return enabled
    })
  }
  emergencyById[providerId] = Boolean(on)
  if (on) statusById[providerId] = 'emergency'
  emergencyToggledAt[providerId] = { on: Boolean(on), at: Date.now() }
  syncBranchRow(providerId)
  notify()
}

function defaultHours(providerId) {
  const branch = serviceProviders.find((p) => p.id === providerId)
  return {
    week: WEEK_DAYS.map((day) => ({
      day,
      open: true,
      hours: branch?.open24h ? '00:00 – 24:00' : '9:00 – 22:00',
      break: '',
    })),
    open24h: Boolean(branch?.open24h),
    tempClosed: false,
    tempUntil: '',
    tempReason: '',
  }
}

export function getProviderHours(providerId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerHoursQueryKey(providerId)) || defaultHours(providerId)
  }
  if (!hoursById[providerId]) hoursById[providerId] = defaultHours(providerId)
  return hoursById[providerId]
}

export function setProviderHours(providerId, patch) {
  if (useLiveBackend()) {
    return ProviderPanelService.setHours(providerId, {
      ...getProviderHours(providerId),
      ...patch,
    }).then(async (hours) => {
      queryClient.setQueryData(providerHoursQueryKey(providerId), hours)
      await fetchProviderBranches()
      notify()
      return hours
    })
  }
  hoursById[providerId] = { ...getProviderHours(providerId), ...patch }
  syncBranchRow(providerId)
  notify()
  return hoursById[providerId]
}

function seedEditable(providerId) {
  const branch = serviceProviders.find((p) => p.id === providerId)
  if (!branch) {
    return {
      nameEn: '',
      nameAr: '',
      logo: '',
      cover: '',
      gallery: [],
      description: '',
      tags: [],
      phone: '',
      whatsapp: '',
      instagram: '',
      website: '',
      area: '',
      petTypes: [],
      homeVisits: false,
    }
  }
  const tags = []
  if (branch.homeVisits) tags.push('homeVisits')
  if (branch.open24h || branch.services?.includes('Emergency')) tags.push('emergency')
  tags.push('arabic', 'english')
  return {
    nameEn: branch.name || '',
    nameAr: branch.name || '',
    logo: branch.photo || '',
    cover: branch.photo || '',
    gallery: [branch.photo].filter(Boolean),
    description: `${branch.name} provides trusted pet care in ${branch.place || 'Cairo'}.`,
    descriptionAr: `${branch.name} يقدّم رعاية موثوقة للحيوانات في ${branch.place || 'القاهرة'}.`,
    tags,
    phone: branch.phone || '',
    whatsapp: branch.whatsapp || '',
    instagram: '',
    website: '',
    area: branch.place || 'Maadi',
    lat: branch.lat,
    lng: branch.lng,
    petTypes: branch.petTypes || [],
    homeVisits: Boolean(branch.homeVisits),
  }
}

export function getEditableProfile(providerId) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(providerProfileQueryKey(providerId)) || {
        ...seedEditable(providerId),
      }
    )
  }
  return { ...seedEditable(providerId), ...(profileEdits[providerId] || {}) }
}

export function setEditableProfile(providerId, patch) {
  if (useLiveBackend()) {
    return ProviderPanelService.updateProfile(providerId, {
      ...getEditableProfile(providerId),
      ...patch,
    }).then(async (profile) => {
      queryClient.setQueryData(providerProfileQueryKey(providerId), profile)
      await fetchProviderBranches()
      notify()
      return profile
    })
  }
  profileEdits[providerId] = { ...getEditableProfile(providerId), ...patch }
  syncBranchRow(providerId)
  notify()
  return profileEdits[providerId]
}

function seedTeam(providerId) {
  const branch = serviceProviders.find((p) => p.id === providerId)
  const category = branch?.category
  if (category === 'shelters' || category === 'boarding') return []
  if (category === 'groomers') {
    return [
      {
        id: 't1',
        name: 'Mariam F.',
        role: 'Lead groomer',
        experience: '8 yrs',
        certifications: '',
        photo: '/photos/seller1.jpg',
      },
      {
        id: 't2',
        name: 'Youssef H.',
        role: 'Stylist',
        experience: '4 yrs',
        certifications: '',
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
        experience: '10 yrs',
        certifications: 'CPDT-KA',
        photo: '/photos/seller3.jpg',
      },
      {
        id: 't2',
        name: 'Dina R.',
        role: 'Behavior coach',
        experience: '6 yrs',
        certifications: 'Fear Free',
        photo: '/photos/seller2.jpg',
      },
    ]
  }
  return [
    {
      id: 't1',
      name: 'Dr. Hana Karim',
      role: 'Lead vet',
      experience: '12 yrs',
      certifications: 'Syndicate member',
      photo: '/photos/vet-hana.jpg',
    },
    {
      id: 't2',
      name: 'Dr. Lina Farouk',
      role: 'Surgeon',
      experience: '9 yrs',
      certifications: 'Syndicate member',
      photo: '/photos/vet-lina.jpg',
    },
    {
      id: 't3',
      name: 'Nurse Maya',
      role: 'Head nurse',
      experience: '7 yrs',
      certifications: '',
      photo: '/photos/seller4.jpg',
    },
  ]
}

export function getProviderTeam(providerId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerTeamQueryKey(providerId)) || []
  }
  if (!teamById[providerId]) teamById[providerId] = seedTeam(providerId)
  return teamById[providerId]
}

export function setProviderTeam(providerId, team) {
  if (useLiveBackend()) {
    queryClient.setQueryData(providerTeamQueryKey(providerId), team)
    notify()
    return
  }
  teamById[providerId] = team
  notify()
}

export function upsertProviderTeamMember(providerId, member) {
  if (useLiveBackend()) {
    if (!member.profileId) return Promise.reject(new Error('profileId required'))
    return ProviderPanelService.addTeamMember(
      providerId,
      member.profileId,
      member.panelRole || member.role || 'staff',
      member,
    ).then(async () => {
      await fetchProviderTeam(providerId)
      notify()
      return member
    })
  }
  const list = [...getProviderTeam(providerId)]
  const id = member.id || `tm-${Date.now()}`
  const next = {
    id,
    name: member.name || '',
    role: member.role || '',
    experience: member.experience || '',
    certifications: member.certifications || '',
    photo: member.photo || '/photos/avatar.jpg',
  }
  const idx = list.findIndex((m) => m.id === id)
  if (idx >= 0) list[idx] = next
  else list.push(next)
  teamById[providerId] = list
  notify()
  return next
}

export function deleteProviderTeamMember(providerId, memberId) {
  if (useLiveBackend()) {
    return ProviderPanelService.removeTeamMember(providerId, memberId).then(async () => {
      await fetchProviderTeam(providerId)
      notify()
    })
  }
  teamById[providerId] = getProviderTeam(providerId).filter((m) => m.id !== memberId)
  notify()
}

function seedServiceGroups(providerId) {
  const branch = serviceProviders.find((p) => p.id === providerId)
  switch (branch?.category) {
    case 'vets':
      return [
        {
          id: 'checkups',
          title: 'Checkups',
          items: [
            { id: 's1', name: 'General checkup', description: 'Full physical exam', fromEgp: 350 },
            { id: 's2', name: 'Senior wellness', description: 'Age-focused screening', fromEgp: 450 },
          ],
        },
        {
          id: 'vaccines',
          title: 'Vaccines',
          items: [
            { id: 's3', name: 'Core vaccines', description: 'Dogs & cats', fromEgp: 280 },
            { id: 's4', name: 'Rabies', description: 'Annual booster', fromEgp: 180 },
          ],
        },
      ]
    case 'groomers':
      return [
        {
          id: 'packages',
          title: 'Packages',
          items: [
            {
              id: 's1',
              name: 'Full bath',
              description: 'Wash, dry, brush-out',
              fromEgp: 250,
              beforePhoto: '/photos/mix.jpg',
              afterPhoto: '/photos/buddy.jpg',
            },
            {
              id: 's2',
              name: 'Breed cut',
              description: 'Styled trim',
              fromEgp: 350,
              beforePhoto: '/photos/max.jpg',
              afterPhoto: '/photos/lab.jpg',
            },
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
              id: 's1',
              name: 'Standard suite',
              description: 'Indoor kennel with bedding',
              fromEgp: 280,
              photo: '/photos/clinic1.jpg',
              capacity: '1 pet',
            },
            {
              id: 's2',
              name: 'Deluxe suite',
              description: 'Larger room + window',
              fromEgp: 420,
              photo: '/photos/clinic2.jpg',
              capacity: '2 pets',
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
              id: 's1',
              name: 'Obedience',
              description: 'Sit, stay, leash manners',
              fromEgp: 1200,
              duration: '6 sessions',
              formats: ['Home', 'Center', 'Group'],
            },
            {
              id: 's2',
              name: 'Puppy training',
              description: 'Socialization & basics',
              fromEgp: 900,
              duration: '4 sessions',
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
              id: 's1',
              nameKey: 'volunteer',
              name: 'Volunteer',
              description: 'Walks, cleaning, events',
              contact: 'Call or WhatsApp to join',
            },
            {
              id: 's2',
              nameKey: 'donate',
              name: 'Donate supplies',
              description: 'Food, beds, medicine',
              contact: 'Drop-off during open hours',
            },
            {
              id: 's3',
              nameKey: 'foster',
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

export function getProviderServicesGuide(providerId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerServicesQueryKey(providerId)) || []
  }
  if (!servicesById[providerId]) servicesById[providerId] = seedServiceGroups(providerId)
  return servicesById[providerId]
}

export function setProviderServicesGuide(providerId, groups) {
  if (useLiveBackend()) {
    queryClient.setQueryData(providerServicesQueryKey(providerId), groups)
    notify()
    return groups
  }
  servicesById[providerId] = groups
  notify()
  return groups
}

export function upsertProviderService(providerId, groupId, item, groupTitle) {
  if (useLiveBackend()) {
    return ProviderPanelService.upsertService(providerId, groupId, item, groupTitle).then(
      async (row) => {
        await fetchProviderServices(providerId)
        notify()
        return row
      },
    )
  }
  const groups = cloneDemo(getProviderServicesGuide(providerId))
  let group = groups.find((g) => g.id === groupId)
  if (!group) {
    group = { id: groupId || `g-${Date.now()}`, title: groupTitle || 'Services', items: [] }
    groups.push(group)
  } else if (groupTitle) {
    group.title = groupTitle
  }
  const id = item.id || `svc-${Date.now()}`
  const next = { ...item, id }
  const idx = group.items.findIndex((i) => i.id === id)
  if (idx >= 0) group.items[idx] = next
  else group.items.push(next)
  servicesById[providerId] = groups
  notify()
  return next
}

export function deleteProviderService(providerId, groupId, itemId) {
  if (useLiveBackend()) {
    return ProviderPanelService.deleteService(providerId, groupId, itemId).then(async () => {
      await fetchProviderServices(providerId)
      notify()
    })
  }
  const groups = cloneDemo(getProviderServicesGuide(providerId))
  const group = groups.find((g) => g.id === groupId)
  if (!group) return
  group.items = group.items.filter((i) => i.id !== itemId)
  servicesById[providerId] = groups.filter((g) => g.items.length > 0 || g.id === groupId)
  notify()
}

export function getDashboardKpis(providerId, rangeDays = 7) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(providerDashboardQueryKey(providerId, rangeDays)) || {
        views: null,
        calls: null,
        whatsapp: null,
        directions: null,
        viewsTracked: false,
        contactsTracked: false,
        rating: getProviderBranch(providerId)?.rating || 0,
        reviewsCount: getProviderBranch(providerId)?.reviews || 0,
        range: `${rangeDays}d`,
        rangeDays,
        contactSeries: [],
        completeness: 0,
        tips: [],
        sosViews: null,
        changes: {},
        live: true,
      }
    )
  }
  const days = Number(rangeDays) || 7
  const branch = getProviderBranch(providerId)
  const type = resolveProviderType(branch)
  const { start, end, prevStart, prevEnd } = rangeWindow(days)
  const curr = sumEvents(providerId, start, end)
  const prev = sumEvents(providerId, prevStart, prevEnd)
  const { completeness, tips } = getProfileCompleteness(providerId)
  const base = {
    views: curr.totals.view,
    calls: curr.totals.call,
    whatsapp: curr.totals.whatsapp,
    directions: curr.totals.directions,
    viewsTracked: true,
    contactsTracked: true,
    rating: branch?.rating || 4.8,
    range: `${days}d`,
    rangeDays: days,
    contactSeries: curr.series,
    completeness,
    tips,
    sosViews: type === 'vet' ? curr.totals.sosView : 0,
    changes: {
      views: pctChange(curr.totals.view, prev.totals.view),
      calls: pctChange(curr.totals.call, prev.totals.call),
      whatsapp: pctChange(curr.totals.whatsapp, prev.totals.whatsapp),
      directions: pctChange(curr.totals.directions, prev.totals.directions),
      sosViews: pctChange(curr.totals.sosView, prev.totals.sosView),
      contacts: pctChange(
        curr.totals.call + curr.totals.whatsapp + curr.totals.directions,
        prev.totals.call + prev.totals.whatsapp + prev.totals.directions,
      ),
    },
  }
  if (type === 'shelter') {
    const pets = getAdoptionPets(providerId)
    return {
      ...base,
      petsListed: pets.filter((p) => p.status === 'available').length,
      applications: getAdoptionApplications(providerId).filter((a) => a.status === 'new').length,
      adopted: pets.filter((p) => p.status === 'adopted').length,
    }
  }
  return base
}

function seedReviews(providerId) {
  return [
    {
      id: `${providerId}-r1`,
      author: 'Nour A.',
      name: 'Nour A.',
      avatar: '/photos/seller2.jpg',
      rating: 5,
      text: 'Very professional and kind. Clear explanations and fair pricing.',
      date: '12 Oct 2026',
      pet: 'Luna · Husky',
      photos: ['/photos/husky1.jpg'],
      reply: '',
      reported: false,
    },
    {
      id: `${providerId}-r2`,
      author: 'Omar K.',
      name: 'Omar K.',
      avatar: '/photos/seller3.jpg',
      rating: 5,
      text: 'Quick appointment and the team followed up the next day.',
      date: '3 Oct 2026',
      pet: 'Milo · Cat',
      photos: [],
      reply: '',
      reported: false,
    },
  ]
}

export function getProviderReviews(providerId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerReviewsQueryKey(providerId)) || []
  }
  if (!reviewsState[providerId]) reviewsState[providerId] = seedReviews(providerId)
  return reviewsState[providerId]
}

export function replyProviderReview(providerId, reviewId, reply) {
  if (useLiveBackend()) {
    return ProviderPanelService.replyProviderReview(reviewId, reply).then(async () => {
      await fetchProviderReviews(providerId)
      notify()
      return getProviderReviews(providerId).find((r) => r.id === reviewId) || null
    })
  }
  const list = getProviderReviews(providerId).map((r) =>
    r.id === reviewId ? { ...r, reply } : r,
  )
  reviewsState[providerId] = list
  const found = list.find((r) => r.id === reviewId)
  if (found) {
    const branch = getProviderBranch(providerId)
    syncVendorReviewReply({
      id: found.id,
      type: 'provider',
      targetId: providerId,
      author: found.author || found.name,
      petTag: found.pet,
      rating: found.rating,
      date: found.date,
      text: found.text,
      photos: found.photos,
      reply,
      replyFrom: branch?.name || providerId,
    })
  }
  notify()
}

export function reportProviderReview(providerId, reviewId, reason = 'Abusive review') {
  const list = getProviderReviews(providerId).map((r) =>
    r.id === reviewId ? { ...r, reported: true } : r,
  )
  reviewsState[providerId] = list
  const found = list.find((r) => r.id === reviewId)
  const branch = getProviderBranch(providerId)
  submitReport({
    targetType: 'review',
    targetId: reviewId,
    reason,
    note: found?.text || '',
    reporter: branch?.name || 'Provider',
    reporterPhone: branch?.phone || '',
    target: {
      title: `${found?.author || found?.name || 'Review'} · ${'★'.repeat(found?.rating || 0)}`,
      photo: found?.photos?.[0] || found?.avatar || '',
      ownerName: found?.author || found?.name || '',
      ownerType: 'Provider review',
      link: `/admin/reviews?id=${reviewId}`,
      area: branch?.area || '',
    },
  })
  notify()
}

export function deleteProviderReviewReply(providerId, reviewId) {
  replyProviderReview(providerId, reviewId, '')
}

export function getProviderDocuments(providerId) {
  if (!documentsById[providerId]) {
    const type = resolveProviderType(getProviderBranch(providerId))
    const ids = {
      vet: ['clinicLicense', 'vetSyndicate'],
      groomer: ['commercialRegister'],
      boarding: ['commercialRegister', 'facilityPhotos'],
      shelter: ['ngoRegistration'],
      trainer: ['nationalId'],
    }[type] || ['commercialRegister']
    documentsById[providerId] = ids.map((docId) => ({
      id: docId,
      fileName: `${docId}.pdf`,
      uploadedAt: Date.now() - 86400000 * 40,
      expiry: new Date(Date.now() + 86400000 * 120).toISOString().slice(0, 10),
      status: 'approved',
    }))
  }
  const now = Date.now()
  return documentsById[providerId].map((d) => {
    if (d.expiry && new Date(d.expiry).getTime() < now && d.status === 'approved') {
      return { ...d, status: 'expired' }
    }
    return d
  })
}

export function uploadProviderDocument(providerId, docId, { fileName, expiry }) {
  getProviderDocuments(providerId)
  const list = [...documentsById[providerId]]
  const next = {
    id: docId,
    fileName: fileName || `${docId}.pdf`,
    uploadedAt: Date.now(),
    expiry: expiry || '',
    status: 'pending',
  }
  const idx = list.findIndex((d) => d.id === docId)
  if (idx >= 0) list[idx] = next
  else list.push(next)
  documentsById[providerId] = list
  notify()
  return next
}

export function checkProviderDocExpiryNotifications(providerId) {
  const docs = getProviderDocuments(providerId)
  const soon = Date.now() + 86400000 * 30
  docs.forEach((d) => {
    if (!d.expiry) return
    const exp = new Date(d.expiry).getTime()
    if (exp <= soon && exp >= Date.now()) {
      const exists = notifications.some(
        (n) => n.type === 'doc-expiry' && n.body?.includes(d.fileName) && n.providerId === providerId,
      )
      if (!exists) {
        pushProviderNotification({
          type: 'doc-expiry',
          titleKey: 'provider.notifs.docExpiring',
          title: 'Document expiring soon',
          body: `${d.fileName} · ${d.expiry}`,
          to: '/provider/settings',
          providerId,
        })
      }
    }
  })
}

export function recordEmergencyToggle(providerId, on) {
  emergencyToggledAt[providerId] = { on: Boolean(on), at: Date.now() }
  notify()
}

export function checkEmergencyReminder(providerId) {
  const branch = getProviderBranch(providerId)
  if (resolveProviderType(branch) !== 'vet') return
  if (isEmergencyAvailable(providerId)) return
  const meta = emergencyToggledAt[providerId]
  const since = meta?.at || Date.now() - 86400000 * 2
  if (Date.now() - since < 86400000) return
  const exists = notifications.some(
    (n) => n.type === 'emergency-reminder' && n.providerId === providerId && n.unread,
  )
  if (!exists) {
    pushProviderNotification({
      type: 'emergency-reminder',
      titleKey: 'provider.notifs.emergencyReminder',
      title: 'Emergency mode off',
      body: 'Turn on Emergency available to appear in SOS Open now.',
      to: '/provider',
      providerId,
    })
  }
}


export function getProviderAnalytics(providerId, rangeDays = 7) {
  const kpis = getDashboardKpis(providerId, rangeDays)
  return {
    views: kpis.views,
    viewsChange: kpis.changes.views,
    contacts: {
      calls: kpis.calls,
      whatsapp: kpis.whatsapp,
      directions: kpis.directions,
    },
    contactsChange: kpis.changes.contacts,
    sosViews: kpis.sosViews,
    sosChange: kpis.changes.sosViews,
    series: kpis.contactSeries,
    rangeDays: kpis.rangeDays,
    searchTerms: [
      { term: 'vet maadi', count: Math.max(4, Math.floor(kpis.views / 30)) },
      { term: 'emergency pet', count: Math.max(2, Math.floor(kpis.sosViews / 3) || 2) },
      { term: 'cat vaccine', count: Math.max(2, Math.floor(kpis.views / 50)) },
      { term: 'home visit vet', count: Math.max(1, Math.floor(kpis.calls / 4) || 1) },
    ],
    areas: [
      { id: 'Maadi', views: Math.floor(kpis.views * 0.4) },
      { id: 'Zahraa Maadi', views: Math.floor(kpis.views * 0.2) },
      { id: 'Digla', views: Math.floor(kpis.views * 0.15) },
      { id: 'New Cairo', views: Math.floor(kpis.views * 0.12) },
    ],
  }
}

export function getProviderNotifications() {
  return notifications
}

export function markProviderNotifRead(id) {
  notifications = notifications.map((n) => (n.id === id ? { ...n, unread: false } : n))
  notify()
}

export function markAllProviderNotifsRead() {
  notifications = notifications.map((n) => ({ ...n, unread: false }))
  notify()
}

export function getProviderNotifPrefs() {
  return { ...notifPrefs }
}

export function setProviderNotifPrefs(patch) {
  Object.assign(notifPrefs, patch)
  notify()
  return { ...notifPrefs }
}

function listingIdForPet(providerId, petId) {
  return `shelter-${providerId}-${petId}`
}

function shelterSeller(providerId) {
  const branch = getProviderBranch(providerId)
  const profile = getEditableProfile(providerId)
  return {
    id: providerId,
    name: profile.nameEn || branch?.name || 'Shelter',
    avatar: profile.logo || branch?.photo || '/photos/avatar.jpg',
    verified: true,
    rating: String(branch?.rating || 4.8),
    reviews: branch?.reviews || 0,
    memberSince: '2024',
    replyTime: 'Usually replies in 2 hours',
    phone: profile.phone || branch?.phone || '',
  }
}

function petToMarketplaceListing(providerId, pet) {
  const seller = shelterSeller(providerId)
  const photos =
    pet.photos?.length > 0 ? pet.photos : pet.photo ? [pet.photo] : ['/photos/mix.jpg']
  const requirements = Array.isArray(pet.requirements)
    ? pet.requirements
    : String(pet.requirements || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
  return {
    id: listingIdForPet(providerId, pet.id),
    title: pet.name,
    type: 'adopt',
    badge: pet.status === 'adopted' ? 'Adopted' : 'Adoption',
    tone: 'adopt',
    status: pet.status === 'adopted' ? 'adopted' : 'available',
    isOwn: false,
    price: 'Free',
    age: pet.age || '',
    gender: pet.gender || pet.sex || '',
    place: seller.name.includes('Hope') ? 'Maadi' : getEditableProfile(providerId).area || 'Cairo',
    city: 'Cairo',
    distance: 'Nearby',
    ago: 'Updated recently',
    vaccinated: Boolean(pet.vaccinated),
    microchip: false,
    photos,
    seller,
    about: pet.description || `${pet.name} is looking for a forever home.`,
    traits: [
      pet.species,
      pet.breed,
      pet.vaccinated ? 'Vaccinated' : null,
    ].filter(Boolean),
    documents: [],
    vetChecked: Boolean(pet.vaccinated),
    adoptionRequirements: requirements.length ? requirements : ['Meet-and-greet required'],
    lookingFor: null,
    shelterId: providerId,
    shelterPetId: pet.id,
  }
}

function syncPetToMarketplace(providerId, pet) {
  upsertMarketplaceListing(petToMarketplaceListing(providerId, pet))
}

function ensureShelterPetsSynced(providerId) {
  getAdoptionPets(providerId).forEach((pet) => syncPetToMarketplace(providerId, pet))
}

export function getAdoptionPets(providerId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerAdoptionsQueryKey(providerId))?.pets || []
  }
  if (!adoptionPets[providerId]) adoptionPets[providerId] = []
  return adoptionPets[providerId]
}

export function getAdoptionApplications(providerId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(providerAdoptionsQueryKey(providerId))?.apps || []
  }
  if (!adoptionApps[providerId]) adoptionApps[providerId] = []
  return adoptionApps[providerId]
}

export function getNewAdoptionAppCount(providerId) {
  return getAdoptionApplications(providerId).filter((a) => a.status === 'new').length
}

export function upsertAdoptionPet(providerId, pet) {
  if (useLiveBackend()) {
    return ProviderPanelService.upsertAdoptionPet(providerId, pet).then(async (row) => {
      await fetchAdoptionBundle(providerId)
      notify()
      return row
    })
  }
  const list = [...getAdoptionPets(providerId)]
  const id = pet.id || `ap-${Date.now()}`
  const photos =
    pet.photos?.length > 0 ? pet.photos : pet.photo ? [pet.photo] : ['/photos/mix.jpg']
  const next = {
    id,
    name: pet.name || 'Pet',
    species: pet.species || 'Dog',
    breed: pet.breed || '',
    age: pet.age || '',
    sex: pet.gender || pet.sex || '',
    gender: pet.gender || pet.sex || '',
    photo: photos[0],
    photos,
    vaccinated: Boolean(pet.vaccinated),
    description: pet.description || '',
    requirements: Array.isArray(pet.requirements)
      ? pet.requirements
      : String(pet.requirements || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
    status: pet.status || 'available',
  }
  const idx = list.findIndex((p) => p.id === id)
  if (idx >= 0) list[idx] = next
  else list.unshift(next)
  adoptionPets[providerId] = list
  syncPetToMarketplace(providerId, next)
  notify()
  return next
}

export function setAdoptionAppStatus(providerId, appId, status) {
  if (useLiveBackend()) {
    return ProviderPanelService.decideAdoptionApplication(appId, status).then(async () => {
      await fetchAdoptionBundle(providerId)
      notify()
    })
  }
  const list = getAdoptionApplications(providerId).map((a) =>
    a.id === appId ? { ...a, status } : a,
  )
  adoptionApps[providerId] = list
  if (status === 'approved') {
    const app = list.find((a) => a.id === appId)
    if (app) markPetAdopted(providerId, app.petId)
    else notify()
    return
  }
  notify()
}

export function markPetAdopted(providerId, petId) {
  adoptionPets[providerId] = getAdoptionPets(providerId).map((p) =>
    p.id === petId ? { ...p, status: 'adopted' } : p,
  )
  const pet = getAdoptionPets(providerId).find((p) => p.id === petId)
  if (pet) syncPetToMarketplace(providerId, pet)
  notify()
}

export function patchAdoptionPet(providerId, petId, patch) {
  adoptionPets[providerId] = getAdoptionPets(providerId).map((p) =>
    p.id === petId ? { ...p, ...patch } : p,
  )
  const pet = getAdoptionPets(providerId).find((p) => p.id === petId)
  if (pet) syncPetToMarketplace(providerId, pet)
  notify()
  return pet || null
}

export function submitShelterAdoptionApplication({
  providerId,
  petId,
  listingId,
  applicant,
  phone,
  answers,
}) {
  let shelterId = providerId
  let pet = null
  if (!shelterId && listingId) {
    const listing = marketplaceListings.find((l) => l.id === listingId)
    shelterId = listing?.shelterId || listing?.seller?.id
    petId = petId || listing?.shelterPetId
  }
  if (!shelterId) return null
  const pets = getAdoptionPets(shelterId)
  pet = pets.find((p) => p.id === petId) || pets[0]
  if (!pet) return null
  const app = {
    id: `aa-${Date.now()}`,
    petId: pet.id,
    petName: pet.name,
    applicant: applicant || 'Petze member',
    phone: phone || '',
    answers:
      typeof answers === 'string'
        ? answers
        : [
            answers?.homeType,
            answers?.otherPets,
            answers?.experience,
            answers?.message,
          ]
            .filter(Boolean)
            .join(' · '),
    status: 'new',
    at: Date.now(),
  }
  adoptionApps[shelterId] = [app, ...getAdoptionApplications(shelterId)]
  pushProviderNotification({
    id: `n-app-${app.id}`,
    type: 'adoption',
    titleKey: 'provider.notifs.newAdoption',
    title: 'New adoption application',
    body: `${app.applicant} · ${app.petName}`,
    to: '/provider/adoptions',
    providerId: shelterId,
  })
  return app
}

function speciesToMarketCategory(species) {
  const s = String(species || '').toLowerCase()
  if (s.includes('cat')) return 'cats'
  if (s.includes('bird') || s.includes('parrot')) return 'birds'
  if (s.includes('fish')) return 'fish'
  return 'dogs'
}

export function getShelterAdoptionCards(providerId) {
  ensureShelterPetsSynced(providerId)
  return getAdoptionPets(providerId)
    .filter((p) => p.status === 'available')
    .map((p) => {
      const listing = petToMarketplaceListing(providerId, p)
      return {
        id: listing.id,
        name: listing.title,
        detail: `${listing.age} · ${listing.gender}`,
        price: listing.price,
        place: listing.place,
        ago: listing.ago,
        photo: listing.photos[0],
        seller: listing.seller.name,
        sellerId: listing.seller.id,
        sellerPhoto: listing.seller.avatar,
        rating: listing.seller.rating,
        verified: true,
        badge: 'Adoption',
        tone: 'adopt',
        type: 'adopt',
        mode: 'adopt',
        category: speciesToMarketCategory(p.species),
        shelterId: providerId,
        isOwn: false,
      }
    })
}

/** All available shelter pets for Market Adopt / All feeds. */
export function getAllShelterAdoptionCards() {
  const shelterIds = [
    ...new Set([
      ...serviceProviders.filter((p) => p.category === 'shelters').map((p) => p.id),
      ...Object.keys(adoptionPets),
    ]),
  ]
  return shelterIds.flatMap((id) => getShelterAdoptionCards(id))
}

/** Nearby vets for Home — live panel/app data. */
export function getNearbyVets(limit = 6) {
  return serviceProviders
    .filter((p) => p.category === 'vets')
    .filter((p) => !isProviderSuspended(p.id) && !isVetSosExcluded(p.id))
    .map((p) => applyLiveBranch(p))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit)
    .map((p) => ({
      id: p.id,
      name: p.name,
      place: `${p.place} · ${p.distanceKm} km`,
      rating: String(p.rating),
      photo: p.photo,
    }))
}

/**
 * SOS “Open now” list = vets with emergency available OR open24h, and not Closed.
 * Excluded SOS-network vets and suspended providers never appear.
 */
export const sosVetsQueryKey = (coords = {}) => ['sos-emergency-vets', coords]

/** Map seed only — never a silent GPS fallback. */
export const SOS_MAP_SEED = SosService.MAP_SEED_CENTER

export async function fetchSosOpenVets({ lat, lng, locale = 'en' } = {}) {
  if (!useLiveBackend()) return getSosOpenVetsMock()
  if (lat == null || lng == null) {
    throw new Error('lat_lng_required')
  }
  return SosService.nearestEmergencyVets({ lat, lng, locale })
}

export function resolveSosLocation(opts) {
  return SosService.resolveUserLocation(opts)
}

export function getSosOpenVets() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(sosVetsQueryKey({})) || []
  }
  return getSosOpenVetsMock()
}

function getSosOpenVetsMock() {
  return serviceProviders
    .filter((p) => p.category === 'vets')
    .filter((p) => !isProviderSuspended(p.id) && !isVetSosExcluded(p.id))
    .map((p) => applyLiveBranch(p))
    .filter((p) => {
      const status = getProviderStatus(p.id)
      if (status === 'closed') return false
      const hours = getProviderHours(p.id)
      if (hours.tempClosed) return false
      return isEmergencyAvailable(p.id) || Boolean(p.open24h) || Boolean(hours.open24h)
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .map((p) => ({
      id: p.id,
      name: p.name,
      km: String(p.distanceKm),
      hours: p.open24h || getProviderHours(p.id).open24h ? 'open24' : 'until10',
      photo: p.photo,
      phone: p.phone,
    }))
}

export function getEmergencyOpenCount() {
  return getSosOpenVets().length
}

export function getProviderTickets() {
  return tickets
}

export function createProviderTicket({ subject, message }) {
  const ticket = {
    id: `t-${Date.now()}`,
    subject,
    message,
    status: 'open',
    createdAt: Date.now(),
  }
  tickets = [ticket, ...tickets]
  notify()
  return ticket
}

export const providerPolicies = [
  {
    id: 'listing',
    title: 'Listing policy',
    titleAr: 'سياسة الإدراج',
    summary: 'Profiles must show accurate hours, contacts, and licenses.',
    summaryAr: 'يجب أن تعرض الملفات ساعات واتصالات وتراخيص دقيقة.',
  },
  {
    id: 'contact',
    title: 'Contact-only rules',
    titleAr: 'قواعد التواصل فقط',
    summary: 'Petze v1 is contact-only — no bookings or payments in-app.',
    summaryAr: 'الإصدار الأول للتواصل فقط — بدون حجوزات أو مدفوعات داخل التطبيق.',
  },
]

export const providerFaqs = [
  {
    id: 'f1',
    cat: 'profile',
    q: 'When does my profile go live?',
    qAr: 'متى يظهر ملفي؟',
    a: 'After Petze approves your verification documents.',
    aAr: 'بعد موافقة بيتزي على مستندات التحقق.',
  },
  {
    id: 'f2',
    cat: 'contacts',
    q: 'Do customers book through Petze?',
    qAr: 'هل يحجز العملاء عبر بيتزي؟',
    a: 'No. v1 is contact-only — call, WhatsApp, or directions.',
    aAr: 'لا. الإصدار الأول للتواصل فقط — اتصال أو واتساب أو الاتجاهات.',
  },
  {
    id: 'f3',
    cat: 'sos',
    q: 'How does Emergency available work?',
    qAr: 'كيف يعمل وضع الطوارئ؟',
    a: 'Vets who toggle Emergency appear in the SOS “Open now” list.',
    aAr: 'العيادات التي تفعّل الطوارئ تظهر في قائمة الطوارئ المفتوحة الآن.',
  },
]

// Hydrate marketplace from seed shelter pets once
Object.keys(adoptionPets).forEach((id) => ensureShelterPetsSynced(id))
Object.keys(statusById).forEach((id) => syncBranchRow(id))
