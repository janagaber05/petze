/** Order Now browse cards built from vendor-backed getStore(). */
import { getFeaturedStoreIds, isVendorBadgeVerified, isVendorSuspended } from './adminModeration.js'
import { fetchStores, getStore, storesQueryKey } from './stores.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'

export async function fetchOrderNowStores({ area, locale = 'en' } = {}) {
  if (!useLiveBackend()) return getOrderNowStores({ area })
  const list = await StoresList(locale)
  return list
    .filter((s) => s.kind !== 'kennel')
    .map((store) => ({
      id: store.id,
      name: store.name,
      verified: store.verified,
      categoryId: store.categoryId,
      category: store.category,
      specialty: store.specialty,
      rating: store.rating,
      reviews: store.reviews,
      eta: store.eta,
      deliveryFee: store.deliveryFee,
      tag: store.open ? store.tag : null,
      tagTone: store.tagTone,
      cover: store.cover,
      logo: store.logo,
      open: store.open,
      opensAt: store.closedBanner || store.opensAt,
      busy: store.busy,
      tempClosed: store.tempClosed,
      featured: false,
    }))
}

async function StoresList(locale) {
  const cached = queryClient.getQueryData(storesQueryKey({ locale }))
  if (cached) return cached
  const list = await fetchStores(locale)
  queryClient.setQueryData(storesQueryKey({ locale }), list)
  return list
}

const BROWSE_IDS = [
  'paws-kitchen',
  'pet-mart',
  'nile-pharmacy',
  'royal-kennels',
  'happy-tails',
  'bark-bites',
]

const CATEGORY_BY_ID = {
  'paws-kitchen': { categoryId: 'kitchens', category: 'Pet Kitchen' },
  'pet-mart': { categoryId: 'stores', category: 'Pet Store' },
  'nile-pharmacy': { categoryId: 'pharmacy', category: 'Pharmacy' },
  'royal-kennels': { categoryId: 'stores', category: 'Pet Store' },
  'happy-tails': { categoryId: 'toys', category: 'Pet Store' },
  'bark-bites': { categoryId: 'kitchens', category: 'Pet Kitchen' },
}

/** Order Now category → finance/vendor kind (kitchen | store | pharmacy | kennel). */
export function orderNowVendorKind(storeId) {
  if (!storeId) return null
  if (/kennel/i.test(storeId)) return 'kennel'
  const cat = CATEGORY_BY_ID[storeId]?.categoryId
  if (cat === 'kitchens') return 'kitchen'
  if (cat === 'pharmacy') return 'pharmacy'
  if (cat === 'stores' || cat === 'toys') return 'store'
  return null
}

export function getOrderNowStores({ area } = {}) {
  if (useLiveBackend()) {
    const cached =
      queryClient.getQueryData(storesQueryKey({})) ||
      queryClient.getQueryData(storesQueryKey({ locale: 'en' })) ||
      []
    return cached
      .filter((s) => s.kind !== 'kennel')
      .map((store) => ({
        id: store.id,
        name: store.name,
        verified: store.verified,
        categoryId: store.categoryId,
        category: store.category,
        specialty: store.specialty,
        rating: store.rating,
        reviews: store.reviews,
        eta: store.eta,
        deliveryFee: store.deliveryFee,
        tag: store.open ? store.tag : null,
        tagTone: store.tagTone,
        cover: store.cover,
        logo: store.logo,
        open: store.open,
        opensAt: store.closedBanner || store.opensAt,
        busy: store.busy,
        tempClosed: store.tempClosed,
        featured: false,
      }))
  }
  const featured = new Set(getFeaturedStoreIds())
  return BROWSE_IDS.map((id) => {
    const store = getStore(id)
    if (!store) return null
    if (isVendorSuspended(id)) return null
    if (area && store.deliveryAreas?.length) {
      const hay = String(area).toLowerCase()
      const ok = store.deliveryAreas.some((a) => hay.includes(String(a).toLowerCase()) || String(a).toLowerCase().includes(hay))
      if (!ok) return null
    }
    const meta = CATEGORY_BY_ID[id] || { categoryId: 'stores', category: store.category }
    return {
      id: store.id,
      name: store.name,
      verified: isVendorBadgeVerified(id, Boolean(store.verified)),
      categoryId: meta.categoryId,
      category: meta.category || store.category,
      specialty: store.specialty,
      rating: store.rating,
      reviews: store.reviews,
      eta: store.eta,
      deliveryFee: store.deliveryFee,
      tag: store.open ? store.tag : null,
      tagTone: store.tagTone,
      cover: store.cover,
      logo: store.logo,
      open: store.open,
      opensAt: store.closedBanner || store.opensAt,
      busy: store.busy,
      tempClosed: store.tempClosed,
      featured: featured.has(id),
    }
  })
    .filter(Boolean)
    .sort((a, b) => Number(b.featured) - Number(a.featured))
}
