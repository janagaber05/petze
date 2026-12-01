import { DEMO_STORAGE_KEYS, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as NotificationsService from '../services/notifications.service.js'

const listeners = new Set()
const STORAGE_KEY = 'petze.notifications.state'

export const notificationsQueryKey = (params = {}) => ['notifications', params]

export async function fetchNotifications(params = {}) {
  if (!useLiveBackend()) return notifications
  return NotificationsService.listNotifications(params)
}

export async function markNotificationReadLive(id, read = true) {
  if (!useLiveBackend()) return markNotificationReadMock(id, read)
  await NotificationsService.markRead(id, read)
  return true
}

export async function markAllNotificationsReadLive() {
  if (!useLiveBackend()) return markAllNotificationsReadMock()
  await NotificationsService.markAllRead()
  return true
}

export async function deleteNotificationLive(id) {
  if (!useLiveBackend()) return deleteNotificationMock(id)
  await NotificationsService.softDelete(id)
  return true
}

export async function fetchNotificationSettingsLive() {
  if (!useLiveBackend()) return null
  return NotificationsService.getNotificationSettings()
}

export async function updateNotificationSettingsLive(patch) {
  if (!useLiveBackend()) return null
  return NotificationsService.updateNotificationSettings(patch)
}

export const notificationFilters = [
  { id: 'all', label: 'All' },
  { id: 'orders', label: 'Orders' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'health', label: 'Pet health' },
  { id: 'lost-found', label: 'Lost & Found' },
  { id: 'sos', label: 'SOS' },
  { id: 'offers', label: 'Offers' },
]

const seedNotifications = [
  {
    id: 'n-sos-1',
    type: 'sos',
    filter: 'sos',
    title: 'SOS alert nearby',
    body: 'An injured street dog was reported 0.8 km away. Volunteers needed.',
    titleAr: "تنبيه طوارئ قريب",
    bodyAr: "أُبلغ عن كلب شارع مصاب على بُعد 0.8 كم. نحتاج متطوعين.",
    time: '8 min ago',
    createdAt: Date.now() - 8 * 60 * 1000,
    unread: true,
    urgent: true,
    group: 'today',
    to: '/sos',
    actions: [{ id: 'open', label: 'Open SOS', labelAr: "افتح الطوارئ", tone: 'danger' }],
  },
  {
    id: 'n-lost-1',
    type: 'lost-found',
    filter: 'lost-found',
    title: 'Lost dog near you',
    body: 'Max · 1.2 km away · last seen in Degla',
    titleAr: "كلب مفقود بالقرب منك",
    bodyAr: "ماكس · 1.2 كم · شوهد آخر مرة في الدجلة",
    time: '20 min ago',
    createdAt: Date.now() - 20 * 60 * 1000,
    unread: true,
    urgent: true,
    group: 'today',
    image: '/photos/max.jpg',
    to: '/lost-found/lost-rocky',
    actions: [{ id: 'view', label: 'View', labelAr: "عرض", tone: 'primary' }],
  },
  {
    id: 'n-order-1',
    type: 'orders',
    filter: 'orders',
    title: 'Your order is on the way',
    body: 'Mahmoud is 5 min away with your Pet Mart order.',
    titleAr: "طلبك في الطريق",
    bodyAr: "محمود على بُعد 5 دقائق بطلبك من Pet Mart.",
    time: '35 min ago',
    createdAt: Date.now() - 35 * 60 * 1000,
    unread: true,
    group: 'today',
    image: '/photos/seller3.jpg',
    to: '/orders/track/demo',
    actions: [{ id: 'track', label: 'Track', labelAr: "تتبّع", tone: 'primary' }],
  },
  {
    id: 'n-health-1',
    type: 'health',
    filter: 'health',
    title: "Luna's rabies booster is due",
    body: '12 Nov · Dr. Hana Karim',
    titleAr: 'تذكير لقاح داء الكلب للونا',
    bodyAr: '12 نوفمبر · د. هناء كريم',
    time: '1h ago',
    createdAt: Date.now() - 60 * 60 * 1000,
    unread: true,
    group: 'today',
    image: '/photos/luna-face.jpg',
    to: '/pets/luna',
    actions: [
      { id: 'call', label: 'Call vet', labelAr: "اتصل بالبيطري", tone: 'primary' },
      { id: 'remind', label: 'Remind me later', tone: 'ghost' },
    ],
  },
  {
    id: 'n-market-1',
    type: 'marketplace',
    filter: 'marketplace',
    title: 'Omar sent you a message',
    body: 'Is the puppy still available?',
    titleAr: 'عمر أرسل لك رسالة',
    bodyAr: 'هل الجرو ما زال متاحًا؟',
    time: '2h ago',
    createdAt: Date.now() - 2 * 60 * 60 * 1000,
    unread: true,
    group: 'today',
    image: '/photos/seller3.jpg',
    to: '/chat/omar',
    actions: [{ id: 'reply', label: 'Reply', labelAr: "رد", tone: 'primary' }],
  },
  {
    id: 'n-offer-1',
    type: 'offers',
    filter: 'offers',
    title: '20% off at Paws Kitchen today',
    body: 'Fresh meals for dogs & cats · ends at midnight.',
    titleAr: "خصم 20٪ اليوم في Paws Kitchen",
    bodyAr: "وجبات طازجة للكلاب والقطط · حتى منتصف الليل.",
    time: '3h ago',
    createdAt: Date.now() - 3 * 60 * 60 * 1000,
    unread: true,
    group: 'today',
    to: '/orders/store/paws-kitchen',
    actions: [{ id: 'shop', label: 'Shop now', labelAr: "تسوّق الآن", tone: 'primary' }],
  },
  {
    id: 'n-lost-2',
    type: 'lost-found',
    filter: 'lost-found',
    title: 'New sighting of Max',
    body: 'Seen in Degla, Maadi · 45 min ago',
    titleAr: "مشاهدة جديدة لماكس",
    bodyAr: "شوهد في الدجلة، المعادي · منذ 45 دقيقة",
    time: 'Yesterday',
    createdAt: Date.now() - 26 * 60 * 60 * 1000,
    unread: true,
    group: 'yesterday',
    image: '/photos/max.jpg',
    to: '/lost-found/lost-rocky',
    actions: [{ id: 'location', label: 'See location', labelAr: "عرض الموقع", tone: 'primary' }],
  },
  {
    id: 'n-market-2',
    type: 'marketplace',
    filter: 'marketplace',
    title: 'New offer: 3,000 EGP',
    body: 'Hassan offered on your Rex listing.',
    titleAr: "عرض جديد: 3,000 ج.م",
    bodyAr: "حسن قدّم عرضًا على إعلان ركس.",
    time: 'Yesterday',
    createdAt: Date.now() - 28 * 60 * 60 * 1000,
    unread: false,
    group: 'yesterday',
    image: '/photos/rex.jpg',
    to: '/marketplace/rex-home',
    actions: [
      { id: 'accept', label: 'Accept', labelAr: "قبول", tone: 'primary' },
      { id: 'view', label: 'View', tone: 'ghost' },
    ],
  },
  {
    id: 'n-review-1',
    type: 'reviews',
    filter: 'orders',
    title: 'Rate your order from Pet Mart Maadi',
    body: 'How was delivery and packaging?',
    titleAr: "قيّم طلبك من Pet Mart المعادي",
    bodyAr: "كيف كانت التوصيل والتعبئة؟",
    time: 'Yesterday',
    createdAt: Date.now() - 30 * 60 * 60 * 1000,
    unread: true,
    group: 'yesterday',
    image: '/photos/clinic1.jpg',
    to: '/orders/store/pet-mart/reviews',
    rating: true,
  },
  {
    id: 'n-order-2',
    type: 'orders',
    filter: 'orders',
    title: 'Order delivered',
    body: 'Your Paws Kitchen order arrived. Enjoy!',
    titleAr: "تم توصيل الطلب",
    bodyAr: "وصل طلبك من Paws Kitchen. بالعافية!",
    time: 'Yesterday',
    createdAt: Date.now() - 32 * 60 * 60 * 1000,
    unread: false,
    group: 'yesterday',
    to: '/orders/ord-delivered',
  },
  {
    id: 'n-health-2',
    type: 'health',
    filter: 'health',
    title: "Max's checkup reminder",
    body: 'Annual wellness visit is coming up next week.',
    titleAr: 'تذكير فحص ماكس',
    bodyAr: 'الفحص السنوي الأسبوع القادم.',
    time: '2 days ago',
    createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'week',
    image: '/photos/max.jpg',
    to: '/pets/max',
    actions: [{ id: 'open', label: 'Open pet', labelAr: "افتح الملف", tone: 'ghost' }],
  },
  {
    id: 'n-system-1',
    type: 'system',
    filter: 'marketplace',
    title: 'Your listing was approved and is now live',
    body: 'Buddy is visible to buyers nearby.',
    titleAr: 'تمت الموافقة على إعلانك وهو مباشر الآن',
    bodyAr: 'بادي ظاهر للمشترين بالقرب منك.',
    time: '3 days ago',
    createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'week',
    to: '/marketplace/buddy-home',
  },
  {
    id: 'n-market-3',
    type: 'marketplace',
    filter: 'marketplace',
    title: 'Someone saved your listing',
    body: 'Nour saved Mia · keep replies ready.',
    titleAr: "شخص حفظ إعلانك",
    bodyAr: "نور حفظت ميا · جهّزي الردود.",
    time: '3 days ago',
    createdAt: Date.now() - 3.2 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'week',
    image: '/photos/mia.jpg',
    to: '/marketplace/mia-home',
  },
  {
    id: 'n-offer-2',
    type: 'offers',
    filter: 'offers',
    title: 'Free delivery weekend',
    body: 'Orders over 300 EGP from Pet Mart · Sat–Sun.',
    titleAr: "توصيل مجاني نهاية الأسبوع",
    bodyAr: "طلبات فوق 300 ج.م من Pet Mart · السبت–الأحد.",
    time: '4 days ago',
    createdAt: Date.now() - 4 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'week',
    to: '/orders/store/pet-mart',
  },
  {
    id: 'n-lost-3',
    type: 'lost-found',
    filter: 'lost-found',
    title: 'Reunited story near you',
    body: 'Luna is home after one day — read how neighbors helped.',
    titleAr: "قصة لمّ شمل بالقرب منك",
    bodyAr: "لونا عادت بعد يوم — اقرأ كيف ساعد الجيران.",
    time: '5 days ago',
    createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'week',
    image: '/photos/luna.jpg',
    to: '/lost-found/reunited-luna',
    actions: [{ id: 'read', label: 'Read story', labelAr: "اقرأ القصة", tone: 'ghost' }],
  },
  {
    id: 'n-sos-2',
    type: 'sos',
    filter: 'sos',
    title: 'First-aid tip: heatstroke',
    body: 'Quick steps while you wait for a vet.',
    titleAr: "نصيحة إسعاف: ضربة شمس",
    bodyAr: "خطوات سريعة أثناء انتظار البيطري.",
    time: '6 days ago',
    createdAt: Date.now() - 6 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'week',
    to: '/sos',
  },
  {
    id: 'n-order-3',
    type: 'orders',
    filter: 'orders',
    title: 'Refund processed',
    body: '120 EGP was returned to Petze Wallet.',
    titleAr: "تم تنفيذ الاسترداد",
    bodyAr: "أُعيد 120 ج.م إلى محفظة بيتزي.",
    time: '1 week ago',
    createdAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'earlier',
    to: '/profile/wallet',
  },
  {
    id: 'n-health-3',
    type: 'health',
    filter: 'health',
    title: 'Vaccination card updated',
    body: 'DHPP marked done for Luna.',
    titleAr: 'تم تحديث بطاقة التطعيم',
    bodyAr: 'تم تسجيل DHPP للونا.',
    time: '10 days ago',
    createdAt: Date.now() - 10 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'earlier',
    image: '/photos/luna-face.jpg',
    to: '/pets/luna',
  },
  {
    id: 'n-offer-3',
    type: 'offers',
    filter: 'offers',
    title: 'New groomer near Maadi',
    body: 'Fluff & Buff is offering first-visit nail trims.',
    titleAr: "مصفف جديد قرب المعادي",
    bodyAr: "Fluff & Buff يقدّم قص أظافر لأول زيارة.",
    time: '12 days ago',
    createdAt: Date.now() - 12 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'earlier',
    to: '/services/groom-fluff',
  },
  {
    id: 'n-market-4',
    type: 'marketplace',
    filter: 'marketplace',
    title: 'Price drop nearby',
    body: 'Golden Retriever listing updated · 3,200 EGP.',
    titleAr: "انخفاض سعر بالقرب منك",
    bodyAr: "إعلان جولدن ريتريفر محدّث · 3,200 ج.م.",
    time: '2 weeks ago',
    createdAt: Date.now() - 14 * 24 * 60 * 60 * 1000,
    unread: false,
    group: 'earlier',
    image: '/photos/buddy.jpg',
    to: '/market',
  },
]

function readOverrides() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { deleted: [], unread: {}, mutedTypes: [] }
    const parsed = JSON.parse(raw)
    return {
      deleted: Array.isArray(parsed.deleted) ? parsed.deleted : [],
      unread: parsed.unread && typeof parsed.unread === 'object' ? parsed.unread : {},
      mutedTypes: Array.isArray(parsed.mutedTypes) ? parsed.mutedTypes : [],
      pushEnabled: parsed.pushEnabled === true,
    }
  } catch {
    return { deleted: [], unread: {}, mutedTypes: [], pushEnabled: false }
  }
}

function writeOverrides(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

let overrides = readOverrides()
let runtimeNotifications = loadDemo(DEMO_STORAGE_KEYS.notifications, [])
if (!Array.isArray(runtimeNotifications)) runtimeNotifications = []

function notify() {
  listeners.forEach((listener) => listener())
}

function persistRuntime() {
  saveDemo(DEMO_STORAGE_KEYS.notifications, runtimeNotifications)
}

function buildList() {
  return [...runtimeNotifications, ...seedNotifications]
    .filter((item) => !overrides.deleted.includes(item.id))
    .filter((item) => !overrides.mutedTypes.includes(item.type))
    .map((item) => ({
      ...item,
      unread:
        overrides.unread[item.id] !== undefined ? Boolean(overrides.unread[item.id]) : item.unread,
    }))
    .sort((a, b) => {
      if (a.urgent && a.unread && !(b.urgent && b.unread)) return -1
      if (b.urgent && b.unread && !(a.urgent && a.unread)) return 1
      return b.createdAt - a.createdAt
    })
}

/** Push a live customer notification (e.g. auto-rejected order). */
export function pushCustomerNotification(partial) {
  const item = {
    time: 'Just now',
    createdAt: Date.now(),
    unread: true,
    group: 'today',
    urgent: false,
    actions: [{ id: 'open', label: 'View', labelAr: 'عرض', tone: 'primary' }],
    ...partial,
    id: partial.id || `n-rt-${Date.now()}`,
  }
  runtimeNotifications = [item, ...runtimeNotifications.filter((n) => n.id !== item.id)]
  persistRuntime()
  return refresh()
}

export let notifications = buildList()

export function subscribeNotifications(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function refresh() {
  notifications = buildList()
  notify()
  return notifications
}

registerDemoReload(DEMO_STORAGE_KEYS.notifications, (data) => {
  runtimeNotifications = Array.isArray(data) ? data : []
  refresh()
})

export function getUnreadCount(list = notifications) {
  return list.filter((item) => item.unread).length
}

export function getFilterUnreadCounts(list = notifications) {
  const counts = { all: 0 }
  notificationFilters.forEach((f) => {
    if (f.id !== 'all') counts[f.id] = 0
  })
  list.forEach((item) => {
    if (!item.unread) return
    counts.all += 1
    if (counts[item.filter] !== undefined) counts[item.filter] += 1
  })
  return counts
}

export function filterNotifications(list, filterId) {
  if (!filterId || filterId === 'all') return list
  return list.filter((item) => item.filter === filterId)
}

export const notificationGroups = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'This week' },
  { id: 'earlier', label: 'Earlier' },
]

export function groupNotifications(list) {
  return notificationGroups
    .map((group) => ({
      ...group,
      items: list.filter((item) => item.group === group.id),
    }))
    .filter((group) => group.items.length)
}

function markNotificationReadMock(id, read = true) {
  overrides = {
    ...overrides,
    unread: { ...overrides.unread, [id]: !read },
  }
  writeOverrides(overrides)
  return refresh()
}

export function markNotificationRead(id, read = true) {
  if (useLiveBackend()) return markNotificationReadLive(id, read)
  return markNotificationReadMock(id, read)
}

function markAllNotificationsReadMock() {
  const unreadMap = { ...overrides.unread }
  notifications.forEach((item) => {
    unreadMap[item.id] = false
  })
  overrides = { ...overrides, unread: unreadMap }
  writeOverrides(overrides)
  return refresh()
}

export function markAllNotificationsRead() {
  if (useLiveBackend()) return markAllNotificationsReadLive()
  return markAllNotificationsReadMock()
}

export function toggleNotificationRead(id) {
  const current = notifications.find((item) => item.id === id)
  return markNotificationRead(id, Boolean(current?.unread))
}

function deleteNotificationMock(id) {
  overrides = {
    ...overrides,
    deleted: [...new Set([...overrides.deleted, id])],
  }
  writeOverrides(overrides)
  return refresh()
}

export function deleteNotification(id) {
  if (useLiveBackend()) return deleteNotificationLive(id)
  return deleteNotificationMock(id)
}

export function muteNotificationType(type) {
  overrides = {
    ...overrides,
    mutedTypes: [...new Set([...overrides.mutedTypes, type])],
  }
  writeOverrides(overrides)
  return refresh()
}

export function getPushEnabled() {
  return overrides.pushEnabled === true
}

export function setPushEnabled(enabled) {
  overrides = { ...overrides, pushEnabled: Boolean(enabled) }
  writeOverrides(overrides)
  notify()
  return overrides.pushEnabled
}
