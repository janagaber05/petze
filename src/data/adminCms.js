/**
 * Admin Part 3 — banners, platform promo codes, category manager.
 */
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'

const listeners = new Set()
let revision = 0
const now = Date.now()
const DAY = 86400000

const seedBanners = [
  {
    id: 'bn-home-1',
    placement: 'home',
    image: '/photos/feature-pup.jpg',
    titleEn: 'SOS help nearby',
    titleAr: 'مساعدة طوارئ قريبة',
    subtitleEn: 'Open vets and partners around you',
    subtitleAr: 'عيادات وشركاء بالقرب منك',
    ctaEn: 'Open SOS',
    ctaAr: 'افتح الطوارئ',
    link: '/sos',
    order: 0,
    enabled: true,
    startAt: now - 7 * DAY,
    endAt: now + 60 * DAY,
  },
  {
    id: 'bn-home-2',
    placement: 'home',
    image: '/photos/food.jpg',
    titleEn: 'Fresh meals from Paws Kitchen',
    titleAr: 'وجبات طازجة من Paws Kitchen',
    subtitleEn: 'Cooked daily for dogs and cats',
    subtitleAr: 'تُطهى يوميًا للكلاب والقطط',
    ctaEn: 'Order now',
    ctaAr: 'اطلب الآن',
    link: '/orders/store/paws-kitchen',
    order: 1,
    enabled: true,
    startAt: now - 7 * DAY,
    endAt: now + 60 * DAY,
  },
  {
    id: 'bn-home-3',
    placement: 'home',
    image: '/photos/feature-pup.jpg',
    titleEn: 'Adopt a friend',
    titleAr: 'تبنَّ صديقًا',
    subtitleEn: 'Verified shelters on Petze',
    subtitleAr: 'ملاجئ موثّقة على بيتزي',
    ctaEn: 'Browse adoptions',
    ctaAr: 'تصفح التبني',
    link: '/market?mode=adopt',
    linkMode: 'adopt',
    order: 2,
    enabled: true,
    startAt: now - 7 * DAY,
    endAt: now + 60 * DAY,
  },
  {
    id: 'bn-market-1',
    placement: 'market',
    image: '/photos/feature-pup.jpg',
    titleEn: 'Adopt with confidence',
    titleAr: 'تبنَّ بثقة',
    subtitleEn: 'Verified shelters across Cairo',
    subtitleAr: 'ملاجئ موثّقة في القاهرة',
    ctaEn: 'Browse adoptions',
    ctaAr: 'تصفح التبني',
    link: '/market?mode=adopt',
    linkMode: 'adopt',
    order: 0,
    enabled: true,
    startAt: now - 7 * DAY,
    endAt: now + 60 * DAY,
  },
  {
    id: 'bn-market-2',
    placement: 'market',
    image: '/photos/food.jpg',
    titleEn: 'Order fresh bowls',
    titleAr: 'اطلب وجبات طازجة',
    subtitleEn: 'Paws Kitchen · Maadi',
    subtitleAr: 'Paws Kitchen · المعادي',
    ctaEn: 'Open store',
    ctaAr: 'افتح المتجر',
    link: '/orders/store/paws-kitchen',
    order: 1,
    enabled: true,
    startAt: now - 7 * DAY,
    endAt: now + 60 * DAY,
  },
]

const seedPromos = [
  {
    id: 'pp-1',
    code: 'FIRST20',
    type: 'percent',
    value: 20,
    minOrder: 100,
    maxDiscount: 80,
    usageLimit: 5000,
    perUserLimit: 1,
    used: 842,
    startAt: now - 30 * DAY,
    endAt: now + 90 * DAY,
    appliesTo: 'all',
    storeIds: [],
    vendorTypes: [],
    enabled: true,
  },
  {
    id: 'pp-2',
    code: 'PETZE30',
    type: 'fixed',
    value: 30,
    minOrder: 150,
    maxDiscount: 30,
    usageLimit: 10000,
    perUserLimit: 3,
    used: 1204,
    startAt: now - 30 * DAY,
    endAt: now + 90 * DAY,
    appliesTo: 'all',
    storeIds: [],
    vendorTypes: [],
    enabled: true,
  },
]

const seedCategories = {
  orderNow: [
    { id: 'food', nameEn: 'Food', nameAr: 'طعام', icon: 'bag', order: 0, enabled: true },
    { id: 'pharmacy', nameEn: 'Pharmacy', nameAr: 'صيدلية', icon: 'doc', order: 1, enabled: true },
    { id: 'kitchen', nameEn: 'Fresh kitchen', nameAr: 'مطبخ طازج', icon: 'heart', order: 2, enabled: true },
  ],
  marketplace: [
    { id: 'dogs', nameEn: 'Dogs', nameAr: 'كلاب', icon: 'dog', order: 0, enabled: true },
    { id: 'cats', nameEn: 'Cats', nameAr: 'قطط', icon: 'cat', order: 1, enabled: true },
    { id: 'birds', nameEn: 'Birds', nameAr: 'طيور', icon: 'bird', order: 2, enabled: true },
    { id: 'fish', nameEn: 'Fish', nameAr: 'أسماك', icon: 'fish', order: 3, enabled: true },
  ],
  services: [
    { id: 'vets', nameEn: 'Vets', nameAr: 'بياطرة', icon: 'heart', order: 0, enabled: true },
    { id: 'grooming', nameEn: 'Grooming', nameAr: 'تجميل', icon: 'star', order: 1, enabled: true },
    { id: 'boarding', nameEn: 'Boarding', nameAr: 'إيواء', icon: 'store', order: 2, enabled: true },
    { id: 'training', nameEn: 'Training', nameAr: 'تدريب', icon: 'paw', order: 3, enabled: true },
  ],
}

const stored = loadDemo(DEMO_STORAGE_KEYS.adminCms, null)
let banners = Array.isArray(stored?.banners) ? stored.banners : cloneDemo(seedBanners)
let promos = Array.isArray(stored?.promos) ? stored.promos : cloneDemo(seedPromos)
let categories = stored?.categories ? cloneDemo(stored.categories) : cloneDemo(seedCategories)

{
  const byId = new Map(banners.map((b) => [b.id, b]))
  seedBanners.forEach((s) => {
    const cur = byId.get(s.id)
    // Upsert seeds so link/placement fixes apply even with older localStorage
    byId.set(s.id, cur ? { ...cur, ...s, enabled: cur.enabled !== false } : cloneDemo(s))
  })
  // Drop legacy market slide not in the 2-banner set
  byId.delete('bn-market-3')
  banners = [...byId.values()]
  const ph = new Set(promos.map((p) => p.id))
  seedPromos.forEach((s) => {
    if (!ph.has(s.id)) promos.push(cloneDemo(s))
  })
  saveDemo(DEMO_STORAGE_KEYS.adminCms, { banners, promos, categories })
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.adminCms, { banners, promos, categories })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

export function subscribeAdminCms(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAdminCmsRevision() {
  return revision
}

export function getBanners(placement) {
  const t = Date.now()
  return banners
    .filter((b) => (!placement || b.placement === placement) && b.enabled !== false)
    .filter((b) => (!b.startAt || b.startAt <= t) && (!b.endAt || b.endAt >= t))
    .sort((a, b) => a.order - b.order)
}

export function getAllBanners() {
  return [...banners].sort((a, b) => a.placement.localeCompare(b.placement) || a.order - b.order)
}

export function getBanner(id) {
  return banners.find((b) => b.id === id) || null
}

export function saveBanner(banner) {
  if (!banner?.id) {
    const row = {
      ...banner,
      id: `bn-${Date.now()}`,
      order: banners.filter((b) => b.placement === banner.placement).length,
      enabled: banner.enabled !== false,
    }
    banners = [...banners, row]
    logAdminAction({
      admin: adminName(),
      action: 'cms.banner_create',
      targetType: 'banner',
      targetId: row.id,
    })
    bump()
    return row
  }
  banners = banners.map((b) => (b.id === banner.id ? { ...b, ...banner } : b))
  logAdminAction({
    admin: adminName(),
    action: 'cms.banner_save',
    targetType: 'banner',
    targetId: banner.id,
  })
  bump()
  return getBanner(banner.id)
}

export function setBannerEnabled(id, enabled) {
  banners = banners.map((b) => (b.id === id ? { ...b, enabled: Boolean(enabled) } : b))
  logAdminAction({
    admin: adminName(),
    action: enabled ? 'cms.banner_on' : 'cms.banner_off',
    targetType: 'banner',
    targetId: id,
  })
  bump()
}

export function reorderBanners(placement, orderedIds) {
  const orderMap = Object.fromEntries(orderedIds.map((id, i) => [id, i]))
  banners = banners.map((b) =>
    b.placement === placement && orderMap[b.id] != null ? { ...b, order: orderMap[b.id] } : b,
  )
  logAdminAction({
    admin: adminName(),
    action: 'cms.banner_reorder',
    targetType: 'banner',
    targetId: placement,
  })
  bump()
}

export function getPlatformPromos({ enabledOnly = false } = {}) {
  return promos.filter((p) => !enabledOnly || p.enabled)
}

export function getPlatformPromo(id) {
  return promos.find((p) => p.id === id) || null
}

export function savePlatformPromo(promo) {
  if (!promo?.id) {
    const row = { ...promo, id: `pp-${Date.now()}`, used: 0, enabled: promo.enabled !== false }
    promos = [row, ...promos]
    logAdminAction({
      admin: adminName(),
      action: 'cms.promo_create',
      targetType: 'promo',
      targetId: row.id,
      note: row.code,
    })
    bump()
    return row
  }
  promos = promos.map((p) => (p.id === promo.id ? { ...p, ...promo } : p))
  logAdminAction({
    admin: adminName(),
    action: 'cms.promo_save',
    targetType: 'promo',
    targetId: promo.id,
  })
  bump()
  return getPlatformPromo(promo.id)
}

export function setPlatformPromoEnabled(id, enabled) {
  promos = promos.map((p) => (p.id === id ? { ...p, enabled: Boolean(enabled) } : p))
  bump()
}

/** Validate platform promo for cart — returns match shape compatible with cartPromos. */
export function validatePlatformPromo(code, subtotal = 0, { storeId, vendorType } = {}) {
  const c = String(code || '')
    .trim()
    .toUpperCase()
  if (!c) return { ok: false, error: 'empty' }
  const t = Date.now()
  const promo = promos.find((p) => p.enabled && p.code.toUpperCase() === c)
  if (!promo) return { ok: false, error: 'notFound' }
  if (promo.startAt && promo.startAt > t) return { ok: false, error: 'inactive' }
  if (promo.endAt && promo.endAt < t) return { ok: false, error: 'inactive' }
  if (promo.usageLimit != null && promo.used >= promo.usageLimit) return { ok: false, error: 'limit' }
  if (subtotal < (promo.minOrder || 0)) return { ok: false, error: 'minOrder' }
  if (promo.appliesTo === 'stores' && storeId && !(promo.storeIds || []).includes(storeId)) {
    return { ok: false, error: 'unsupported' }
  }
  if (
    promo.appliesTo === 'vendorTypes' &&
    vendorType &&
    !(promo.vendorTypes || []).includes(vendorType)
  ) {
    return { ok: false, error: 'unsupported' }
  }
  return {
    ok: true,
    promo: {
      code: promo.code,
      label: `${promo.code} · ${promo.type === 'percent' ? `−${promo.value}%` : `−${promo.value} EGP`}`,
      type: promo.type,
      value: promo.value,
      maxDiscount: promo.maxDiscount,
      source: 'platform',
    },
  }
}

export function getCategories(group) {
  const list = categories[group] || []
  return [...list].filter((c) => c.enabled !== false).sort((a, b) => a.order - b.order)
}

export function getAllCategories(group) {
  return [...(categories[group] || [])].sort((a, b) => a.order - b.order)
}

export function saveCategory(group, cat) {
  const list = categories[group] || []
  if (!cat.id) {
    const row = { ...cat, id: `cat-${Date.now()}`, order: list.length, enabled: true }
    categories = { ...categories, [group]: [...list, row] }
  } else {
    categories = {
      ...categories,
      [group]: list.map((c) => (c.id === cat.id ? { ...c, ...cat } : c)),
    }
  }
  logAdminAction({
    admin: adminName(),
    action: 'cms.category_save',
    targetType: 'category',
    targetId: group,
  })
  bump()
}

export function setCategoryEnabled(group, id, enabled) {
  categories = {
    ...categories,
    [group]: (categories[group] || []).map((c) =>
      c.id === id ? { ...c, enabled: Boolean(enabled) } : c,
    ),
  }
  bump()
}

export function reorderCategories(group, orderedIds) {
  const orderMap = Object.fromEntries(orderedIds.map((id, i) => [id, i]))
  categories = {
    ...categories,
    [group]: (categories[group] || []).map((c) =>
      orderMap[c.id] != null ? { ...c, order: orderMap[c.id] } : c,
    ),
  }
  bump()
}

persist()
