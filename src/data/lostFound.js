import { canCustomerPost } from './adminUsers.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as LostFoundService from '../services/lostfound.service.js'

export const lostFoundLocation = {
  label: 'Maadi',
  center: [29.9602, 31.2738],
}

export const lostFoundPostsQueryKey = (params = {}) => ['lost-found-posts', params]
export const lostFoundDetailQueryKey = (id) => ['lost-found-detail', id]
export const myLostFoundQueryKey = ['my-lost-found']

export async function fetchLostFoundPosts(params = {}) {
  if (!useLiveBackend()) return getLostFoundPostsMock()
  return LostFoundService.listPosts({
    mode: params.mode || null,
    species: params.species || null,
    area: params.area || null,
    locale: params.locale || 'en',
    lat: params.lat ?? lostFoundLocation.center[0],
    lng: params.lng ?? lostFoundLocation.center[1],
  })
}

export async function fetchLostFoundDetail(id, params = {}) {
  if (!useLiveBackend()) return getLostFoundDetailMock(id)
  return LostFoundService.getPostDetail(id, {
    locale: params.locale || 'en',
    lat: params.lat ?? lostFoundLocation.center[0],
    lng: params.lng ?? lostFoundLocation.center[1],
  })
}

export async function fetchMyLostFoundPosts(params = {}) {
  if (!useLiveBackend()) return getMyLostFoundPostsMock()
  return LostFoundService.listMyPosts({ locale: params.locale || 'en' })
}

export async function createLostFoundPostLive(draft) {
  if (draft?.lat == null || draft?.lng == null) {
    throw new Error('lost_found_location_required')
  }
  if (!useLiveBackend()) {
    return createLostFoundPostMock(draft)
  }
  return LostFoundService.createPost(draft)
}

export async function addSightingLive(id, sighting) {
  if (!useLiveBackend()) return addSightingToPostMock(id, sighting)
  if (sighting?.lat == null || sighting?.lng == null) {
    throw new Error('sighting_location_required')
  }
  return LostFoundService.addSighting(id, sighting)
}

export async function markPostReunitedLive(id, opts) {
  if (!useLiveBackend()) return markPostReunitedMock(id, opts)
  return LostFoundService.markReunited(id, opts)
}

export async function deleteLostFoundPostLive(id) {
  if (!useLiveBackend()) return deleteLostFoundPostMock(id)
  await LostFoundService.softDeletePost(id)
  return true
}

export async function shareLostFoundPostLive(id) {
  if (!useLiveBackend()) return null
  return LostFoundService.incrementShare(id)
}

export async function getLostFoundPhoneLive(id) {
  if (!useLiveBackend()) return getPostCallPhone(getLostFoundPost(id))
  return LostFoundService.getContactPhone(id)
}

export const lostFoundModes = [
  { id: 'lost', label: 'Lost' },
  { id: 'found', label: 'Found' },
  { id: 'reunited', label: 'Reunited' },
]

export const lostFoundChips = [
  { id: 'all', label: 'All' },
  { id: 'dogs', label: 'Dogs' },
  { id: 'cats', label: 'Cats' },
  { id: 'birds', label: 'Birds' },
  { id: '24h', label: 'Last 24h' },
  { id: 'near', label: 'Near me' },
  { id: 'reward', label: 'Reward offered' },
]

const listeners = new Set()
const POSTS_KEY = 'petze.lostFound.posts'

const seedLostFoundPosts = [
  // Lost (6)
  {
    id: 'lost-rocky',
    mode: 'lost',
    name: 'Rocky',
    species: 'dogs',
    breed: 'Golden Retriever',
    color: 'Golden',
    gender: 'Male',
    photo: '/photos/max.jpg',
    area: 'Degla, Maadi',
    postedAtMs: Date.now() - 7200000,
    agoHours: 2,
    distanceKm: 1.2,
    rewardEgp: 1000,
    collar: 'Red collar with bell',
    microchip: 'Yes',
    size: 'Medium',
    ageRange: 'Adult',
    description:
      'Friendly Golden Retriever who responds to Rocky. Last seen near Degla park wearing a red collar with a bell. Please call if you spot him.',
    descriptionAr:
      'جولدن ريتريفر ودود يستجيب لاسم روكي. شوهد آخر مرة قرب حديقة دجلة ويرتدي طوقًا أحمر عليه جرس. رجاءً اتصلوا إذا رأيتموه.',
    shares: 14,
    sightings: 3,
    lat: 29.9584,
    lng: 31.2701,
    contactViaPetze: true,
  },
  {
    id: 'lost-luna',
    mode: 'lost',
    name: 'Luna',
    species: 'dogs',
    breed: 'Siberian Husky',
    color: 'Black & white',
    gender: 'Female',
    photo: '/photos/husky1.jpg',
    area: 'Zahraa Maadi',
    postedAtMs: Date.now() - 18000000,
    agoHours: 5,
    distanceKm: 2.1,
    rewardEgp: 2000,
    description:
      'Escaped during a walk. Very energetic, may approach strangers. Microchipped and vaccinated.',
    descriptionAr:
      'هربت أثناء نزهة. نشيطة جدًا وقد تقترب من الغرباء. مُرقَّمة ومطعَّمة.',
    shares: 22,
    sightings: 5,
    lat: 29.9632,
    lng: 31.2788,
    contactViaPetze: true,
    isOwn: true,
    size: 'Medium',
    ageRange: 'Adult',
    collar: 'Blue collar',
    microchip: 'Yes',
  },
  {
    id: 'lost-milo',
    mode: 'lost',
    name: 'Milo',
    species: 'cats',
    breed: 'Domestic shorthair',
    color: 'Orange tabby',
    gender: 'Male',
    photo: '/photos/cat.jpg',
    area: 'New Maadi',
    postedAtMs: Date.now() - 86400000,
    agoHours: 26,
    distanceKm: 0.8,
    rewardEgp: null,
    description:
      'Indoor cat who slipped out the balcony. Shy but will come for treats. No collar.',
    descriptionAr:
      'قطة منزلية خرجت من الشرفة. خجولة لكنها تأتي للوجبات الخفيفة. بلا طوق.',
    shares: 9,
    sightings: 1,
    lat: 29.9611,
    lng: 31.2754,
    contactViaPetze: true,
  },
  {
    id: 'lost-coco',
    mode: 'lost',
    name: 'Coco',
    species: 'birds',
    breed: 'Cockatiel',
    color: 'Grey & yellow',
    gender: 'Female',
    photo: '/photos/parrot.jpg',
    area: 'Maadi Corniche',
    postedAtMs: Date.now() - 28800000,
    agoHours: 8,
    distanceKm: 3.4,
    rewardEgp: 500,
    description:
      'Flew from an open window. Whistles and says “hello”. May perch on balconies.',
    descriptionAr:
      'طارت من نافذة مفتوحة. تصفّر وتقول «hello». قد تحط على البلكونات.',
    shares: 11,
    sightings: 2,
    lat: 29.9558,
    lng: 31.2689,
    contactViaPetze: true,
  },
  {
    id: 'lost-bella',
    mode: 'lost',
    name: 'Bella',
    species: 'dogs',
    breed: 'Golden Retriever',
    color: 'Golden',
    gender: 'Female',
    photo: '/photos/buddy.jpg',
    area: 'Digla',
    postedAtMs: Date.now() - 259200000,
    agoHours: 72,
    distanceKm: 1.9,
    rewardEgp: 1500,
    description:
      'Went missing after fireworks. Soft temperament, pink harness. Please share widely.',
    descriptionAr:
      'اختفت بعد الألعاب النارية. طبع هادئ وطوق وردي.',
    shares: 31,
    sightings: 4,
    lat: 29.9572,
    lng: 31.2733,
    contactViaPetze: true,
  },
  {
    id: 'lost-nala',
    mode: 'lost',
    name: 'Nala',
    species: 'cats',
    breed: 'Persian',
    color: 'White',
    gender: 'Female',
    photo: '/photos/persian.jpg',
    area: 'Autostrad Maadi',
    postedAtMs: Date.now() - 43200000,
    agoHours: 12,
    distanceKm: 4.2,
    rewardEgp: null,
    description:
      'Fluffy white Persian with blue eyes. Needs daily eye cleaning. Last seen near Autostrad.',
    descriptionAr:
      'فارسية بيضاء ناعمة بعيون زرقاء. تحتاج عناية يومية بالفرو.',
    shares: 7,
    sightings: 0,
    lat: 29.9655,
    lng: 31.2812,
    contactViaPetze: true,
  },
  // Found (6)
  {
    id: 'found-lab',
    mode: 'found',
    name: 'Unknown dog',
    species: 'dogs',
    breed: 'Labrador mix',
    color: 'Chocolate',
    gender: 'Male',
    photo: '/photos/lab.jpg',
    area: 'Road 9, Maadi',
    postedAtMs: Date.now() - 10800000,
    agoHours: 3,
    distanceKm: 0.6,
    rewardEgp: null,
    description:
      'Found wandering near cafés on Road 9. Friendly, no tags. Safe with me overnight.',
    descriptionAr:
      'وُجد يتجول قرب كافيهات شارع 9. ودود وبدون طوق.',
    shares: 18,
    sightings: 0,
    lat: 29.9608,
    lng: 31.2719,
    contactViaPetze: true,
  },
  {
    id: 'found-kit',
    mode: 'found',
    name: 'Unknown cat',
    species: 'cats',
    breed: 'British Shorthair',
    color: 'Grey',
    gender: 'Female',
    photo: '/photos/kitten.jpg',
    area: 'Degla',
    postedAtMs: Date.now() - 21600000,
    agoHours: 6,
    distanceKm: 1.5,
    rewardEgp: null,
    description:
      'Young kitten found near a dumpster. Eating well. Looking for owner or foster.',
    descriptionAr:
      'قطة صغيرة وُجدت قرب صندوق قمامة. تأكل جيدًا. تبحث عن منزل.',
    shares: 12,
    sightings: 0,
    lat: 29.9591,
    lng: 31.2695,
    contactViaPetze: true,
  },
  {
    id: 'found-mix',
    mode: 'found',
    name: 'Unknown dog',
    species: 'dogs',
    breed: 'Street mix',
    color: 'Tan',
    gender: 'Female',
    photo: '/photos/mix.jpg',
    area: 'Zahraa Maadi',
    postedAtMs: Date.now() - 86400000,
    agoHours: 28,
    distanceKm: 2.8,
    rewardEgp: null,
    description:
      'Limping slightly on the front paw. Gentle around people. Currently at a temporary foster.',
    descriptionAr:
      'يعرج قليلًا على القدم الأمامية. لطيف مع الناس.',
    shares: 16,
    sightings: 1,
    lat: 29.9641,
    lng: 31.2766,
    contactViaPetze: true,
  },
  {
    id: 'found-bird',
    mode: 'found',
    name: 'Unknown bird',
    species: 'birds',
    breed: 'Budgie',
    color: 'Green & yellow',
    gender: 'Unknown',
    photo: '/photos/parrot.jpg',
    area: 'Maadi Grand Mall',
    postedAtMs: Date.now() - 14400000,
    agoHours: 4,
    distanceKm: 2.2,
    rewardEgp: null,
    description:
      'Caught on a balcony near the mall. Healthy and chatty. Please claim with a photo.',
    descriptionAr:
      'أُمسك على بلكونة قرب المول. بصحة جيدة وثرثار.',
    shares: 5,
    sightings: 0,
    lat: 29.9624,
    lng: 31.2801,
    contactViaPetze: true,
  },
  {
    id: 'found-rex',
    mode: 'found',
    name: 'Unknown dog',
    species: 'dogs',
    breed: 'German Shepherd mix',
    color: 'Black & tan',
    gender: 'Male',
    photo: '/photos/rex.jpg',
    area: 'Basateen edge',
    postedAtMs: Date.now() - 172800000,
    agoHours: 48,
    distanceKm: 5.1,
    rewardEgp: null,
    description:
      'Large dog found near the highway edge. Cautious but accepts food. Needs experienced owner.',
    descriptionAr:
      'كلب كبير وُجد قرب حافة الطريق السريع. حذِر لكنه يقبل المساعدة.',
    shares: 20,
    sightings: 2,
    lat: 29.9528,
    lng: 31.2844,
    contactViaPetze: true,
  },
  {
    id: 'found-mia',
    mode: 'found',
    name: 'Unknown cat',
    species: 'cats',
    breed: 'Domestic longhair',
    color: 'Calico',
    gender: 'Female',
    photo: '/photos/mia.jpg',
    area: 'Street 233',
    postedAtMs: Date.now() - 32400000,
    agoHours: 9,
    distanceKm: 1.1,
    rewardEgp: null,
    description:
      'Calico cat hanging around a building entrance. Seems used to people. Temporary shelter ready.',
    descriptionAr:
      'قطة كاليكو تدور عند مدخل عمارة. تبدو ضائعة.',
    shares: 8,
    sightings: 0,
    lat: 29.9616,
    lng: 31.2742,
    contactViaPetze: true,
  },
  // Reunited (2)
  {
    id: 'reunited-max',
    mode: 'reunited',
    name: 'Max',
    species: 'dogs',
    breed: 'Golden Retriever',
    color: 'Golden',
    gender: 'Male',
    photo: '/photos/max.jpg',
    area: 'Maadi',
    postedAtMs: Date.now() - 259200000,
    agoHours: 72,
    distanceKm: 1.2,
    rewardEgp: null,
    description: 'Found after 3 days in Maadi thanks to a neighbor tip and Petze shares.',
    descriptionAr:
      'عاد بعد 3 أيام في المعادي بفضل بلاغ جار ومشاركات بيتزي.',
    storyTitle: 'Max is home!',
    titleAr: 'ماكس في المنزل!',
    storyTitleAr: 'ماكس في المنزل!',
    storyCaption: 'Found after 3 days in Maadi',
    subtitleAr: 'وُجد بعد 3 أيام في المعادي',
    storyCaptionAr: 'وُجد بعد 3 أيام في المعادي',
    shares: 40,
    sightings: 6,
    lat: 29.9599,
    lng: 31.2725,
    contactViaPetze: true,
    isOwn: true,
  },
  {
    id: 'reunited-luna',
    mode: 'reunited',
    name: 'Luna',
    species: 'dogs',
    breed: 'Siberian Husky',
    color: 'Black & white',
    gender: 'Female',
    photo: '/photos/luna.jpg',
    area: 'Zahraa Maadi',
    postedAtMs: Date.now() - 604800000,
    agoHours: 168,
    distanceKm: 2.0,
    rewardEgp: null,
    description: 'Spotted near a bakery and safely returned the same evening.',
    descriptionAr:
      'شوهدت قرب مخبز وعادت سالمة في اليوم نفسه.',
    storyTitle: 'Luna is home!',
    titleAr: 'لونا في المنزل!',
    storyTitleAr: 'لونا في المنزل!',
    storyCaption: 'Back with her family in one day',
    subtitleAr: 'عادت لأسرتها في يوم واحد',
    storyCaptionAr: 'عادت لأسرتها في يوم واحد',
    shares: 28,
    sightings: 3,
    lat: 29.9638,
    lng: 31.2771,
    contactViaPetze: true,
  },
]

function readStoredPosts() {
  try {
    const raw = localStorage.getItem(POSTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeStoredPosts(extraPosts) {
  try {
    localStorage.setItem(POSTS_KEY, JSON.stringify(extraPosts))
  } catch {
    /* ignore */
  }
}

function buildLostFoundPosts() {
  const stored = readStoredPosts()
  const deletedIds = new Set(stored.filter((p) => p.deleted).map((p) => p.id))
  const overrides = Object.fromEntries(stored.filter((p) => !p.deleted).map((p) => [p.id, p]))
  const seeds = seedLostFoundPosts
    .filter((s) => !deletedIds.has(s.id))
    .map((s) => (overrides[s.id] ? { ...s, ...overrides[s.id] } : { ...s }))
  const extras = stored.filter(
    (p) => !p.deleted && !seedLostFoundPosts.some((s) => s.id === p.id),
  )
  return [...extras, ...seeds]
}

export let lostFoundPosts = buildLostFoundPosts()

const lostFoundSnapshots = {
  posts: lostFoundPosts,
  myPosts: lostFoundPosts.filter((p) => p.isOwn),
}

function rebuildLostFoundSnapshots() {
  lostFoundSnapshots.posts = lostFoundPosts
  lostFoundSnapshots.myPosts = lostFoundPosts.filter((p) => p.isOwn)
}

export function filterLostFoundPosts({
  posts = lostFoundPosts,
  mode = 'lost',
  query = '',
  chips = ['all'],
}) {
  const q = query.trim().toLowerCase()
  const speciesSelected = ['dogs', 'cats', 'birds'].filter((id) => chips.includes(id))

  return posts.filter((p) => {
    if (p.adminHidden || p.adminRemoved) return false
    if (p.mode !== mode) return false
    if (q) {
      const hay = `${p.name} ${p.breed} ${p.color} ${p.area} ${p.description}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    if (speciesSelected.length && !speciesSelected.includes(p.species)) return false
    if (chips.includes('24h') && p.agoHours > 24) return false
    if (chips.includes('near') && p.distanceKm > 2) return false
    if (chips.includes('reward') && !p.rewardEgp) return false
    return true
  })
}

export const mapFilterChips = [
  { id: 'all', label: 'All' },
  { id: 'lost', label: 'Lost' },
  { id: 'found', label: 'Found' },
  { id: 'dogs', label: 'Dogs' },
  { id: 'cats', label: 'Cats' },
  { id: '24h', label: 'Last 24h' },
]

export const mapRadiusOptions = [1, 3, 5, 10]

const MODE_PIN = {
  lost: '#ef4444',
  found: '#0b2545',
  reunited: '#94a3b8',
}

export function pinColorForPost(post) {
  return MODE_PIN[post.mode] || MODE_PIN.lost
}

export function filterLostFoundMapPosts({
  posts = lostFoundPosts,
  query = '',
  chips = ['all'],
  radiusKm = 5,
  includeReunited = false,
} = {}) {
  const q = query.trim().toLowerCase()
  const modeChip = ['lost', 'found'].find((id) => chips.includes(id))
  const speciesSelected = ['dogs', 'cats'].filter((id) => chips.includes(id))

  return posts
    .filter((p) => {
      if (p.adminHidden || p.adminRemoved) return false
      if (!includeReunited && p.mode === 'reunited') return false
      if (includeReunited && p.mode === 'reunited' && modeChip) return false
      if (modeChip && p.mode !== modeChip) return false
      if (!modeChip && !includeReunited && p.mode !== 'lost' && p.mode !== 'found') return false
      if (q) {
        const hay = `${p.name} ${p.breed} ${p.color} ${p.area}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (speciesSelected.length && !speciesSelected.includes(p.species)) return false
      if (chips.includes('24h') && p.agoHours > 24) return false
      if (typeof p.distanceKm === 'number' && p.distanceKm > radiusKm) return false
      return Boolean(p.lat && p.lng)
    })
    .map((p) => ({ ...p, pinColor: pinColorForPost(p) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

export function getPostCallPhone(post) {
  if (!post) return '+201000000000'
  if (post.phone) return post.phone
  const detail = getLostFoundDetail(post.id)
  return detail?.holdingPlace?.phone || detail?.owner?.phone || '+201000000000'
}

export function getLostFoundPost(id) {
  return lostFoundPosts.find((p) => p.id === id) || null
}

const defaultOwners = {
  lost: {
    id: 'nour',
    name: 'Nour A.',
    avatar: '/photos/seller2.jpg',
    verified: true,
    role: 'Owner',
  },
  found: {
    id: 'omar',
    name: 'Omar K.',
    avatar: '/photos/seller3.jpg',
    verified: true,
    role: 'Finder',
  },
  reunited: {
    id: 'nour',
    name: 'Nour A.',
    avatar: '/photos/seller2.jpg',
    verified: true,
    role: 'Owner',
  },
}

function buildPhotos(post) {
  if (post.photos?.length) return post.photos.slice(0, 6)
  const extras = photoPool.filter((src) => src !== post.photo)
  return [post.photo, ...extras].slice(0, 4)
}

function buildSightings(post) {
  if (post.mode !== 'lost') return []
  const count = Math.min(Math.max(post.sightings || 0, 0), 3)
  if (!count) return []
  const areas = [post.area, 'Road 9, Maadi', 'Zahraa Maadi', 'Digla']
  const reporters = [
    { name: 'Layla M.', avatar: '/photos/seller1.jpg' },
    { name: 'Sara T.', avatar: '/photos/seller4.jpg' },
    { name: 'Reem H.', avatar: '/photos/seller5.jpg' },
  ]
  return Array.from({ length: count }).map((_, index) => ({
    id: `${post.id}-s${index + 1}`,
    time: index === 0 ? '45 min ago' : index === 1 ? '3h ago' : 'Yesterday',
    area: areas[index % areas.length],
    note: index === 0 ? 'Spotted near the park gate, looked healthy.' : 'Seen briefly crossing the street.',
    photo: index === 0 ? '/photos/lab.jpg' : index === 1 ? null : '/photos/buddy.jpg',
    mapThumb: '/photos/clinic1.jpg',
    reporter: reporters[index % reporters.length],
    lat: post.lat + (index - 1) * 0.002,
    lng: post.lng + (index - 1) * 0.0025,
    latest: index === 0,
  }))
}

function timeBadge(post) {
  if (post.mode === 'reunited') return post.storyCaption || 'Home again'
  if (post.mode === 'found') return `Found ${post.ago}`
  if (post.agoHours >= 48) {
    const days = Math.max(2, Math.round(post.agoHours / 24))
    return `Missing for ${days} days`
  }
  if (post.agoHours >= 24) return 'Missing for 1 day'
  if (post.agoHours <= 0) return 'Missing just now'
  if (post.agoHours < 24) return `Missing for ${post.agoHours}h`
  return `Missing for ${post.ago}`
}

function buildMarks(post) {
  if (post.marks) return post.marks
  if (post.conditions?.includes('Has collar')) return 'Wearing a collar; look for tags or a bell.'
  if (post.name === 'Rocky') return 'White spot on chest, red collar with bell'
  if (post.name === 'Max') return 'White spot on chest, blue collar'
  if (post.name === 'Luna') return 'One blue eye, fluffy curled tail, blue collar'
  if (post.mode === 'found') return 'No tags visible; calm around people'
  return 'Friendly face, may approach for treats'
}

function getLostFoundDetailMock(id) {
  const post = getLostFoundPost(id)
  if (!post) return null

  const photos = buildPhotos(post)
  const sightings = post.sightingsList || buildSightings(post)
  const owner =
    post.owner ||
    (post.isOwn
      ? {
          id: 'me',
          name: 'Jana Gaber',
          avatar: '/photos/avatar.jpg',
          verified: true,
          role: post.mode === 'found' ? 'Finder' : 'Owner',
        }
      : defaultOwners[post.mode] || defaultOwners.lost)

  const nearby = lostFoundPosts
    .filter((p) => p.id !== post.id && p.mode !== 'reunited')
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 6)

  return {
    ...post,
    photos,
    size: post.size || (post.species === 'birds' ? 'Small' : post.species === 'cats' ? 'Small' : 'Medium'),
    ageRange: post.ageRange || (post.species === 'birds' ? 'Adult' : 'Young'),
    collar:
      post.collar ||
      (post.conditions?.includes('Has collar')
        ? 'Yes'
        : post.name === 'Rocky'
          ? 'Red collar with bell'
          : 'Unknown'),
    microchip: post.microchip || (post.name === 'Luna' || post.name === 'Rocky' || post.name === 'Max' ? 'Yes' : 'Unknown'),
    marks: buildMarks(post),
    seenAt: post.seenAt || `${post.area} · ${post.whenLabel || post.ago}`,
    seenDateTime: post.seenDateTime || `Today · ${post.ago}`,
    timeBadge: timeBadge(post),
    owner,
    postedAgo: post.postedAgo || post.ago,
    sightingsList: sightings,
    alerted: post.alerted || Math.max(240, (post.shares || 0) * 18),
    shareCount: post.shares || 0,
    sightingCount: post.sightings ?? sightings.length,
    holdingPlace:
      post.holdingPlace ||
      (post.mode === 'found'
        ? {
            name: 'At Vets of Cairo, Maadi',
            verified: true,
            phone: '+201001112233',
            whatsapp: '201001112233',
          }
        : null),
    storyTitle: post.storyTitle || (post.mode === 'reunited' ? `${post.name} is home!` : null),
    storyTitleAr: post.storyTitleAr || post.titleAr || null,
    titleAr: post.titleAr || post.storyTitleAr || null,
    storyCaption: post.storyCaption || null,
    storyCaptionAr: post.storyCaptionAr || post.subtitleAr || null,
    subtitleAr: post.subtitleAr || post.storyCaptionAr || null,
    expired: Boolean(post.expired) || (post.agoHours || 0) >= 24 * 30,
    isOwn: Boolean(post.isOwn),
    nearby,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${post.lat},${post.lng}`,
  }
}

export function getLostFoundDetail(id) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(lostFoundDetailQueryKey(id)) || null
  }
  return getLostFoundDetailMock(id)
}

export const lostFoundReportReasons = [
  'Fake post',
  'Selling the pet',
  'Wrong info',
  'Other',
]

export function updateLostFoundPost(id, patch) {
  lostFoundPosts = lostFoundPosts.map((p) => (p.id === id ? { ...p, ...patch } : p))
  const toStore = lostFoundPosts.filter((p) => {
    const seed = seedLostFoundPosts.find((s) => s.id === p.id)
    if (!seed) return true
    if (p.isOwn) return true
    if (seed.mode !== p.mode) return true
    if (p.sightingsList) return true
    return false
  })
  writeStoredPosts(toStore)
  notifyLostFound()
  return getLostFoundDetail(id)
}

function markPostReunitedMock(id, { photo, story } = {}) {
  const post = getLostFoundPost(id)
  if (!post) return null
  return updateLostFoundPost(id, {
    mode: 'reunited',
    storyTitle: `${post.name} is home!`,
    storyCaption: story?.trim() || `Found and reunited in ${post.area}`,
    description: story?.trim() || post.description,
    photo: photo || post.photo,
    photos: photo ? [photo, ...(post.photos || [post.photo]).filter((p) => p !== photo)] : post.photos,
    postedAtMs: Date.now() - 30000,
    agoHours: 0,
    updatedAt: Date.now(),
  })
}

export function markPostReunited(id, opts) {
  if (useLiveBackend()) {
    return markPostReunitedLive(id, opts)
  }
  return markPostReunitedMock(id, opts)
}

function getLostFoundPostsMock() {
  return lostFoundSnapshots.posts
}

function getMyLostFoundPostsMock() {
  return lostFoundSnapshots.myPosts
}

export function getLostFoundPosts() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(lostFoundPostsQueryKey({})) || []
  }
  return getLostFoundPostsMock()
}

export function getMyLostFoundPosts() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(myLostFoundQueryKey) || []
  }
  return getMyLostFoundPostsMock()
}

function deleteLostFoundPostMock(id) {
  const post = getLostFoundPost(id)
  if (!post?.isOwn) return lostFoundPosts
  lostFoundPosts = lostFoundPosts.filter((p) => p.id !== id)
  const stored = readStoredPosts()
  const deletedIds = [...new Set([...stored.filter((p) => p.deleted).map((p) => p.id), id])]
  const kept = stored.filter((p) => !p.deleted && p.id !== id && !deletedIds.includes(p.id))
  writeStoredPosts([
    ...kept,
    ...deletedIds.map((deletedId) => ({ id: deletedId, deleted: true, isOwn: true })),
  ])
  notifyLostFound()
  return lostFoundPosts
}

export function deleteLostFoundPost(id) {
  if (useLiveBackend()) return deleteLostFoundPostLive(id)
  return deleteLostFoundPostMock(id)
}

function addSightingToPostMock(id, sighting) {
  const detail = getLostFoundDetailMock(id)
  if (!detail) return null
  const next = [
    {
      id: `${id}-s-${Date.now()}`,
      time: sighting.time || 'Just now',
      area: sighting.area || detail.area,
      note: sighting.note || '',
      photo: sighting.photo || null,
      mapThumb: '/photos/clinic1.jpg',
      reporter: { name: 'You', avatar: '/photos/avatar.jpg' },
      lat: sighting.lat ?? detail.lat,
      lng: sighting.lng ?? detail.lng,
      latest: true,
    },
    ...detail.sightingsList.map((s) => ({ ...s, latest: false })),
  ]
  return updateLostFoundPost(id, {
    sightingsList: next,
    sightings: next.length,
  })
}

export function addSightingToPost(id, sighting) {
  if (useLiveBackend()) return addSightingLive(id, sighting)
  return addSightingToPostMock(id, sighting)
}

export function reunitedStories() {
  return lostFoundPosts.filter((p) => p.mode === 'reunited')
}

export function mapPinsForMode(mode) {
  if (mode === 'reunited') return reunitedStories()
  return lostFoundPosts.filter((p) => p.mode === mode).slice(0, 5)
}

export function subscribeLostFound(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notifyLostFound() {
  rebuildLostFoundSnapshots()
  listeners.forEach((listener) => listener(lostFoundSnapshots.posts))
}

export const breedSuggestions = [
  'Siberian Husky',
  'Golden Retriever',
  'Labrador Retriever',
  'German Shepherd',
  'Mixed breed',
  'Street mix',
  'Domestic shorthair',
  'Domestic longhair',
  'Persian',
  'British Shorthair',
  'Cockatiel',
  'Budgie',
  'Parrot',
  'Unknown',
]

export const colorChips = [
  'Black',
  'White',
  'Brown',
  'Golden',
  'Grey',
  'Orange',
  'Black & white',
  'Brown & white',
  'Calico',
  'Other',
]

export const sizeChips = ['Small', 'Medium', 'Large']
export const genderChips = ['Male', 'Female', 'Unknown']
export const ageRangeChips = ['Puppy / Kitten', 'Young', 'Adult', 'Senior']
export const foundTypeChips = ['Dog', 'Cat', 'Bird', 'Other']
export const conditionChips = ['Healthy', 'Injured', 'Scared', 'Has collar']
export const whenChips = ['Just now', 'Within 1 hour', 'Today', 'Yesterday', 'A few days ago']

export const photoPool = [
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
]

const DRAFT_KEY = 'petze.lostFound.draft'

export function emptyDraft(type = 'lost') {
  return {
    type: type === 'found' ? 'found' : 'lost',
    step: 1,
    petId: null,
    anotherPet: false,
    foundType: null,
    conditions: [],
    photos: [],
    name: '',
    breed: '',
    color: '',
    gender: '',
    size: '',
    ageRange: '',
    area: 'Degla, Maadi',
    when: 'Just now',
    description: '',
    rewardEgp: '',
    contactViaPetze: true,
    phoneVisible: false,
    // Location must come from GPS or an explicit MapPinSheet confirm — never a silent default.
    lat: null,
    lng: null,
    locationSource: null,
  }
}

export function loadDraft(type) {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return emptyDraft(type)
    const parsed = JSON.parse(raw)
    if (parsed?.type && parsed.type !== type) return emptyDraft(type)
    return { ...emptyDraft(type), ...parsed, type }
  } catch {
    return emptyDraft(type)
  }
}

export function saveDraft(draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* ignore quota */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

function speciesFromFoundType(foundType) {
  if (foundType === 'Dog') return 'dogs'
  if (foundType === 'Cat') return 'cats'
  if (foundType === 'Bird') return 'birds'
  return 'dogs'
}

function speciesFromBreed(breed, petId) {
  if (petId === 'luna' || petId === 'max') return 'dogs'
  const b = (breed || '').toLowerCase()
  if (b.includes('cat') || b.includes('persian') || b.includes('shorthair')) return 'cats'
  if (b.includes('bird') || b.includes('cockatiel') || b.includes('budgie') || b.includes('parrot')) {
    return 'birds'
  }
  return 'dogs'
}

function defaultFoundName(foundType) {
  if (foundType === 'Dog') return 'Unknown dog'
  if (foundType === 'Cat') return 'Unknown cat'
  if (foundType === 'Bird') return 'Unknown bird'
  return 'Unknown pet'
}

function createLostFoundPostMock(draft) {
  if (!canCustomerPost()) return { ok: false, error: 'restricted' }
  if (draft?.lat == null || draft?.lng == null) {
    return { ok: false, error: 'location_required' }
  }
  const mode = draft.type === 'found' ? 'found' : 'lost'
  const id = `${mode}-${Date.now()}`
  const photo = draft.photos[0] || '/photos/mix.jpg'
  const reward = draft.rewardEgp ? Number(String(draft.rewardEgp).replace(/,/g, '')) : null
  const post = {
    id,
    mode,
    name:
      mode === 'lost'
        ? draft.name.trim() || 'My pet'
        : draft.name.trim() || defaultFoundName(draft.foundType),
    species:
      mode === 'found'
        ? speciesFromFoundType(draft.foundType)
        : speciesFromBreed(draft.breed, draft.petId),
    breed: draft.breed.trim() || 'Unknown',
    color: draft.color || 'Unknown',
    gender: draft.gender || 'Unknown',
    photo,
    photos: draft.photos.length ? draft.photos : [photo],
    area: draft.area.trim() || 'Maadi',
    postedAtMs: Date.now() - 30000,
    agoHours: 0,
    distanceKm: 0.3,
    rewardEgp: mode === 'lost' && reward && !Number.isNaN(reward) ? reward : null,
    description:
      draft.description.trim() ||
      (mode === 'lost'
        ? 'Please help us bring them home. Contact via Petze.'
        : 'Found nearby and kept safe. Contact via Petze to claim.'),
    shares: 0,
    sightings: 0,
    lat: draft.lat,
    lng: draft.lng,
    contactViaPetze: Boolean(draft.contactViaPetze),
    size: draft.size || null,
    ageRange: draft.ageRange || null,
    conditions: draft.conditions || [],
    whenLabel: draft.when || 'Just now',
    isOwn: true,
    postedAgo: 'Just now',
  }

  const stored = readStoredPosts()
  writeStoredPosts([post, ...stored.filter((item) => item.id !== post.id)])
  lostFoundPosts = [post, ...lostFoundPosts.filter((item) => item.id !== post.id)]
  notifyLostFound()
  clearDraft()
  return post
}

export function createLostFoundPost(draft) {
  if (useLiveBackend()) return createLostFoundPostLive(draft)
  return createLostFoundPostMock(draft)
}
