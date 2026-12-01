/**
 * Admin Part 2 — marketplace + Lost & Found moderation overlays.
 * Mutates existing marketplace / myListings / kennel / shelter / lostFound data.
 */
import * as AdminService from '../services/admin.service.js'
import { hydrateOnce, isUuid, liveResult, toMs, useLiveBackend } from './adminLive.js'
import { logAdminAction } from './adminAudit.js'
import { getReports } from './adminReports.js'
import { warnAdminUser } from './adminUsers.js'
import { conversations } from './chat.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import {
  getLostFoundPost,
  getLostFoundPosts,
  subscribeLostFound,
  updateLostFoundPost,
} from './lostFound.js'
import {
  getListing,
  marketplaceListings,
  persistMarketplaceListings,
} from './marketplace.js'
import { getMyListing, getMyListings, updateMyListing } from './myListings.js'
import { pushCustomerNotification } from './notifications.js'
import {
  getAdoptionPets,
  getAllShelterAdoptionCards,
  patchAdoptionPet,
} from './providerPanel.js'
import { getVendorListings, setListingStatus, vendorListings } from './vendorKennel.js'

const listeners = new Set()
let revision = 0

const seedListingMods = {
  // Demo scam listing (also ensured in marketplace below)
  'scam-persian': {
    status: 'pending',
    reason: '',
    scam: false,
    postedAt: Date.now() - 2 * 86400000,
  },
}

const seedLfMods = {
  'lost-rocky': { verified: true, hidden: false, removed: false, reason: '', expiresAt: null },
}

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminContent, null)
let listingMods = stored?.listingMods ? { ...seedListingMods, ...stored.listingMods } : cloneDemo(seedListingMods)
let lfMods = stored?.lfMods ? { ...seedLfMods, ...stored.lfMods } : cloneDemo(seedLfMods)

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminContent, { listingMods, lfMods })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

let livePendingListings = []

function mapLiveListing(row) {
  const type = row.listing_type === 'adoption' ? 'adopt' : row.listing_type
  const price = Number(row.price_amount || 0) / 100
  return {
    id: row.id,
    photo: '/photos/buddy.jpg',
    photos: [],
    title: row.title_en || row.title_ar || 'Listing',
    type: normalizeType(type),
    typeLabel: typeLabel(type),
    sellerName: row.seller_kind === 'kennel' ? 'Kennel' : 'Seller',
    sellerId: row.seller_profile_id || '',
    sellerType: row.seller_kind === 'kennel' ? 'kennel' : 'user',
    sellerLink: row.seller_profile_id ? `/admin/users?id=${row.seller_profile_id}` : null,
    price: price ? `${price.toLocaleString('en-EG')} EGP` : 'Free',
    area: '',
    status: 'pending',
    reports: 0,
    postedAt: toMs(row.created_at),
    postedLabel: '—',
    source: row.seller_kind === 'kennel' ? 'kennel' : 'user',
    about: row.description_en || '',
    chats: 0,
    live: true,
  }
}

async function loadLivePending() {
  const rows = await AdminService.listPendingListings()
  const fresh = rows.map(mapLiveListing)
  const have = new Set(fresh.map((r) => r.id))
  // Keep just-moderated rows visible until the next full reload.
  const kept = livePendingListings.filter((r) => !have.has(r.id) && listingMods[r.id])
  livePendingListings = [...fresh, ...kept]
  bump()
}

export function refreshAdminContent(force = true) {
  return hydrateOnce('content', loadLivePending, { force })
}

function liveListingResult(id, status, reason) {
  const row = getAdminListing(id)
  if (!useLiveBackend() || !row) return row
  return liveResult(row, () => AdminService.moderateListing(id, status, reason || null), {
    onError: () => refreshAdminContent(true),
  })
}

function liveLostFoundResult(id, hidden, reason) {
  const row = getAdminLostFoundPost(id)
  if (!useLiveBackend() || !row || !isUuid(id)) return row
  return liveResult(row, () => AdminService.setLostFoundHidden(id, hidden, reason || null), {
    onError: () => refreshAdminContent(true),
  })
}

export function subscribeAdminContent(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminContent(false)
  return () => listeners.delete(listener)
}

export function getAdminContentRevision() {
  return revision
}

/** Ensure scam demo listing exists in marketplace. */
function ensureScamListing() {
  if (marketplaceListings.some((l) => l.id === 'scam-persian')) return
  marketplaceListings.unshift({
    id: 'scam-persian',
    title: 'Rare Persian · “free shipping”',
    type: 'sale',
    badge: 'For sale',
    tone: 'sale',
    status: 'available',
    isOwn: false,
    price: '800 EGP',
    age: '4 months',
    gender: 'Female',
    place: 'Downtown',
    city: 'Cairo',
    distance: '8 km away',
    ago: '3h ago',
    vaccinated: false,
    microchip: false,
    photos: ['/photos/cat.jpg', '/photos/kitten.jpg'],
    seller: {
      id: 'scam-seller',
      name: 'Quick Pets EG',
      avatar: '/photos/seller3.jpg',
      verified: false,
      rating: '3.1',
      reviews: 2,
      memberSince: '2026',
      replyTime: 'Usually replies in 1 day',
      phone: '+20 100 000 0099',
    },
    about:
      'Pay deposit via WhatsApp first. Too-good-to-be-true Persian kitten. Photos look stock.',
    traits: ['Suspiciously cheap'],
    documents: [],
    vetChecked: false,
    adoptionRequirements: null,
    lookingFor: null,
  })
  persistMarketplaceListings()
}
ensureScamListing()

function typeLabel(type) {
  if (type === 'adopt' || type === 'adoption') return 'Adoption'
  if (type === 'swap') return 'Swap'
  return 'Sale'
}

function normalizeType(type) {
  if (type === 'adoption' || type === 'adopt') return 'adopt'
  if (type === 'swap') return 'swap'
  return 'sale'
}

function reportCountFor(targetId) {
  return getReports({ targetType: 'listing' }).filter(
    (r) => r.targetId === targetId && r.status !== 'dismissed',
  ).length
}

function chatCountFor(listingId) {
  return conversations.filter((c) => c.listingId === listingId && !c.archived).length
}

function resolveAdminStatus(id, baseStatus) {
  const mod = listingMods[id]
  if (mod?.scam || mod?.status === 'removed') return 'removed'
  if (mod?.status === 'hidden') return 'hidden'
  if (mod?.status === 'pending') return 'pending'
  if (baseStatus === 'sold' || baseStatus === 'adopted') return baseStatus
  if (baseStatus === 'pending' || baseStatus === 'pending_review') return 'pending'
  if (baseStatus === 'live' || baseStatus === 'available') return 'live'
  if (baseStatus === 'rejected' || baseStatus === 'removed') return 'removed'
  if (baseStatus === 'hidden') return 'hidden'
  return baseStatus || 'live'
}

export function isListingVisibleInApp(id) {
  const mod = listingMods[id]
  if (!mod) return true
  if (mod.scam || mod.status === 'removed' || mod.status === 'hidden' || mod.status === 'pending') {
    return false
  }
  return true
}

export function getListingModeration(id) {
  return listingMods[id] ? { ...listingMods[id] } : null
}

function collectAdminListings() {
  const rows = []
  const seen = new Set()

  marketplaceListings.forEach((l) => {
    if (seen.has(l.id)) return
    seen.add(l.id)
    const mine = getMyListing(l.id)
    const kennel = vendorListings.find((v) => v.publicListingId === l.id)
    let source = 'user'
    let sellerType = 'user'
    let sellerName = l.seller?.name || 'Seller'
    let sellerId = l.seller?.id || ''
    let sellerLink = sellerId ? `/admin/users?id=${sellerId}` : null
    if (kennel) {
      source = 'kennel'
      sellerType = 'kennel'
      sellerId = kennel.storeId
      sellerName = kennel.storeId
      sellerLink = `/admin/vendors?id=${kennel.storeId}`
    } else if (l.shelterId || l.seller?.id?.startsWith('shelter')) {
      source = 'shelter'
      sellerType = 'shelter'
      sellerId = l.shelterId || l.seller?.id
      sellerName = l.seller?.name || sellerId
      sellerLink = `/admin/providers?id=${sellerId}`
    } else if (mine) {
      source = 'user'
      sellerType = 'user'
      sellerId = 'jana'
      sellerName = 'Jana Gaber'
      sellerLink = '/admin/users?id=jana'
    }
    const base =
      mine?.listStatus ||
      (l.status === 'available' ? 'live' : l.status) ||
      'live'
    rows.push({
      id: l.id,
      photo: l.photos?.[0] || '/photos/buddy.jpg',
      photos: l.photos || [],
      title: l.title,
      type: normalizeType(l.type),
      typeLabel: typeLabel(l.type),
      sellerName,
      sellerId,
      sellerType,
      sellerLink,
      price: l.price,
      area: l.place || mine?.area || '',
      status: resolveAdminStatus(l.id, base),
      reports: reportCountFor(l.id),
      postedAt: listingMods[l.id]?.postedAt || Date.now() - 86400000,
      postedLabel: l.ago || '—',
      source,
      about: l.about || mine?.description || '',
      chats: chatCountFor(l.id) || mine?.chats || kennel?.chats || 0,
      moderation: getListingModeration(l.id),
      listing: l,
    })
  })

  getMyListings().forEach((m) => {
    if (seen.has(m.id)) return
    seen.add(m.id)
    rows.push({
      id: m.id,
      photo: m.photo || m.photos?.[0],
      photos: m.photos || [m.photo].filter(Boolean),
      title: m.title,
      type: normalizeType(m.type),
      typeLabel: typeLabel(m.type),
      sellerName: 'Jana Gaber',
      sellerId: 'jana',
      sellerType: 'user',
      sellerLink: '/admin/users?id=jana',
      price: m.price,
      area: m.area || '',
      status: resolveAdminStatus(m.id, m.listStatus),
      reports: reportCountFor(m.id),
      postedAt: listingMods[m.id]?.postedAt || Date.now() - 3 * 86400000,
      postedLabel: '—',
      source: 'user',
      about: m.description || '',
      chats: chatCountFor(m.id) || m.chats || 0,
      moderation: getListingModeration(m.id),
      listing: m,
    })
  })

  ;['nilegold-kennel'].forEach((storeId) => {
    getVendorListings(storeId).forEach((v) => {
      const pubId = v.publicListingId || v.id
      if (seen.has(pubId) || seen.has(v.id)) return
      seen.add(pubId)
      seen.add(v.id)
      rows.push({
        id: pubId,
        vendorListingId: v.id,
        photo: v.photo,
        photos: [v.photo].filter(Boolean),
        title: v.title,
        type: normalizeType(v.listingType),
        typeLabel: typeLabel(v.listingType),
        sellerName: storeId,
        sellerId: storeId,
        sellerType: 'kennel',
        sellerLink: `/admin/vendors?id=${storeId}`,
        price: v.price ? `${Number(v.price).toLocaleString('en-EG')} EGP` : 'Free',
        area: 'Maadi',
        status: resolveAdminStatus(pubId, v.status),
        reports: reportCountFor(pubId),
        postedAt: listingMods[pubId]?.postedAt || Date.now() - 5 * 86400000,
        postedLabel: '—',
        source: 'kennel',
        about: '',
        chats: v.chats || 0,
        moderation: getListingModeration(pubId),
        listing: v,
      })
    })
  })

  getAllShelterAdoptionCards().forEach((c) => {
    if (seen.has(c.id)) return
    seen.add(c.id)
    rows.push({
      id: c.id,
      photo: c.photo,
      photos: [c.photo].filter(Boolean),
      title: c.name,
      type: 'adopt',
      typeLabel: 'Adoption',
      sellerName: c.seller,
      sellerId: c.shelterId || c.sellerId,
      sellerType: 'shelter',
      sellerLink: `/admin/providers?id=${c.shelterId || c.sellerId}`,
      price: c.price || 'Free',
      area: c.place || '',
      status: resolveAdminStatus(c.id, 'live'),
      reports: reportCountFor(c.id),
      postedAt: listingMods[c.id]?.postedAt || Date.now() - 4 * 86400000,
      postedLabel: c.ago || '—',
      source: 'shelter',
      about: '',
      chats: chatCountFor(c.id),
      moderation: getListingModeration(c.id),
      listing: c,
    })
  })

  if (useLiveBackend()) {
    livePendingListings.forEach((l) => {
      if (seen.has(l.id)) return
      seen.add(l.id)
      rows.push({
        ...l,
        status: resolveAdminStatus(l.id, l.status),
        reports: reportCountFor(l.id),
        moderation: getListingModeration(l.id),
      })
    })
  }

  return rows
}

export function getAdminListings({
  type = 'all',
  sellerType = 'all',
  status = 'all',
  hasReports = 'all',
  query = '',
} = {}) {
  const q = query.trim().toLowerCase()
  return collectAdminListings()
    .filter((r) => {
      if (type !== 'all' && r.type !== type) return false
      if (sellerType !== 'all' && r.sellerType !== sellerType) return false
      if (status !== 'all' && r.status !== status) return false
      if (hasReports === 'yes' && !(r.reports > 0)) return false
      if (hasReports === 'no' && r.reports > 0) return false
      if (q) {
        const hay = `${r.title} ${r.sellerName} ${r.area} ${r.id}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    .sort((a, b) => b.postedAt - a.postedAt)
}

export function getAdminListing(id) {
  return collectAdminListings().find((r) => r.id === id) || null
}

function setListingMod(id, patch) {
  listingMods[id] = { ...(listingMods[id] || {}), ...patch, updatedAt: Date.now() }
}

function applySellerRemovedMessage(id, reason, status) {
  const msg = `Removed by Petze · ${reason || 'Policy violation'}`
  const mine = getMyListing(id)
  if (mine) {
    updateMyListing(id, {
      listStatus: status === 'hidden' ? 'rejected' : 'rejected',
      rejectReason: msg,
    })
  }
  const vendor = vendorListings.find((v) => v.publicListingId === id || v.id === id)
  if (vendor) {
    vendor.status = status === 'hidden' ? 'hidden' : 'removed'
    vendor.adminReason = msg
    setListingStatus(vendor.id, vendor.status)
  }
  // Shelter pets: take off available feed
  {
    const cards = getAllShelterAdoptionCards()
    const card = cards.find((c) => c.id === id)
    if (card?.shelterId) {
      const pets = getAdoptionPets(card.shelterId)
      const pet = pets.find((p) => id.includes(p.id) || id.endsWith(p.id))
      if (pet) patchAdoptionPet(card.shelterId, pet.id, { status: 'hidden', adminReason: msg })
    }
  }
  const market = marketplaceListings.find((l) => l.id === id)
  if (market) {
    market.status = status === 'hidden' ? 'hidden' : 'removed'
    market.adminReason = msg
    persistMarketplaceListings()
  }
}

function restoreSellerListing(id) {
  const mine = getMyListing(id)
  if (mine) updateMyListing(id, { listStatus: 'live', rejectReason: null })
  const vendor = vendorListings.find((v) => v.publicListingId === id || v.id === id)
  if (vendor) setListingStatus(vendor.id, 'live')
  const market = marketplaceListings.find((l) => l.id === id)
  if (market) {
    market.status = 'available'
    delete market.adminReason
    persistMarketplaceListings()
  }
}

export function approveAdminListing(id) {
  setListingMod(id, { status: 'live', reason: '', scam: false })
  restoreSellerListing(id)
  const mine = getMyListing(id)
  if (mine) updateMyListing(id, { listStatus: 'live', rejectReason: null })
  const vendor = vendorListings.find((v) => v.publicListingId === id || v.id === id)
  if (vendor) setListingStatus(vendor.id, 'live')
  const market = marketplaceListings.find((l) => l.id === id)
  if (market) {
    market.status = 'available'
    persistMarketplaceListings()
  }
  logAdminAction({ action: 'listing.approve', targetType: 'listing', targetId: id })
  bump()
  return liveListingResult(id, 'available')
}

export function hideAdminListing(id, reason = 'Hidden by Petze') {
  setListingMod(id, { status: 'hidden', reason })
  applySellerRemovedMessage(id, reason, 'hidden')
  logAdminAction({ action: 'listing.hide', targetType: 'listing', targetId: id, note: reason })
  bump()
  return liveListingResult(id, 'hidden', reason)
}

export function restoreAdminListing(id) {
  setListingMod(id, { status: 'live', reason: '', scam: false })
  restoreSellerListing(id)
  logAdminAction({ action: 'listing.restore', targetType: 'listing', targetId: id })
  bump()
  return liveListingResult(id, 'available')
}

export function removeAdminListing(id, reason) {
  if (!reason?.trim()) return null
  setListingMod(id, { status: 'removed', reason: reason.trim() })
  applySellerRemovedMessage(id, reason.trim(), 'removed')
  logAdminAction({
    action: 'listing.remove',
    targetType: 'listing',
    targetId: id,
    note: reason.trim(),
  })
  bump()
  return liveListingResult(id, 'hidden', reason.trim())
}

export function markListingScam(id, reason = 'Scam / fraudulent listing') {
  const row = getAdminListing(id)
  setListingMod(id, { status: 'removed', scam: true, reason })
  applySellerRemovedMessage(id, reason, 'removed')
  if (row?.sellerType === 'user' && row.sellerId) {
    warnAdminUser(row.sellerId, reason)
  }
  pushCustomerNotification({
    type: 'account',
    title: 'Listing removed · scam',
    titleAr: 'تمت إزالة الإعلان · احتيال',
    body: `Your listing was removed: ${reason}`,
    bodyAr: `تمت إزالة إعلانك: ${reason}`,
    to: '/profile/listings',
  })
  logAdminAction({
    action: 'listing.scam',
    targetType: 'listing',
    targetId: id,
    note: reason,
  })
  bump()
  return liveListingResult(id, 'hidden', reason)
}

export function getListingReports(id) {
  return getReports({ targetType: 'listing' }).filter((r) => r.targetId === id)
}

/* ─── Lost & Found ─────────────────────────────────────────── */

export function isLostFoundVisibleInApp(id) {
  const mod = lfMods[id]
  if (!mod) return true
  if (mod.hidden || mod.removed) return false
  return true
}

export function getLostFoundModeration(id) {
  return lfMods[id] ? { ...lfMods[id] } : null
}

export function getAdminLostFoundPosts({ type = 'all', hasReports = 'all', query = '' } = {}) {
  const q = query.trim().toLowerCase()
  const now = Date.now()
  return getLostFoundPosts()
    .map((p) => {
      const mod = lfMods[p.id] || {}
      let typeKey = p.mode
      if (mod.removed) typeKey = 'removed'
      else if (mod.expiresAt && mod.expiresAt < now) typeKey = 'expired'
      else if (p.mode === 'reunited') typeKey = 'reunited'
      const reports = getReports({ targetType: 'lostFound' }).filter(
        (r) => r.targetId === p.id && r.status !== 'dismissed',
      ).length
      return {
        id: p.id,
        photo: p.photo,
        pet: p.name,
        type: typeKey,
        mode: p.mode,
        area: p.area,
        posted: p.ago,
        postedAt: now - (p.agoHours || 24) * 3600000,
        sightings: p.sightings || 0,
        reports,
        verified: Boolean(mod.verified || p.verifiedByPetze),
        moderation: mod,
        post: p,
      }
    })
    .filter((r) => {
      if (type !== 'all' && r.type !== type) return false
      if (hasReports === 'yes' && !r.reports) return false
      if (hasReports === 'no' && r.reports) return false
      if (q) {
        const hay = `${r.pet} ${r.area} ${r.id}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    .sort((a, b) => b.postedAt - a.postedAt)
}

export function getAdminLostFoundPost(id) {
  return getAdminLostFoundPosts().find((p) => p.id === id) || null
}

export function verifyLostFoundPost(id) {
  lfMods[id] = { ...(lfMods[id] || {}), verified: true }
  updateLostFoundPost(id, { verifiedByPetze: true })
  logAdminAction({ action: 'lostFound.verify', targetType: 'lostFound', targetId: id })
  bump()
  return getAdminLostFoundPost(id)
}

export function hideLostFoundPost(id, reason = 'Hidden by Petze') {
  lfMods[id] = { ...(lfMods[id] || {}), hidden: true, reason }
  updateLostFoundPost(id, { adminHidden: true, adminReason: reason })
  logAdminAction({ action: 'lostFound.hide', targetType: 'lostFound', targetId: id, note: reason })
  bump()
  return liveLostFoundResult(id, true, reason)
}

export function removeLostFoundPost(id, reason) {
  if (!reason?.trim()) return null
  lfMods[id] = {
    ...(lfMods[id] || {}),
    removed: true,
    hidden: true,
    reason: reason.trim(),
  }
  updateLostFoundPost(id, {
    adminHidden: true,
    adminRemoved: true,
    adminReason: `Removed by Petze · ${reason.trim()}`,
  })
  logAdminAction({
    action: 'lostFound.remove',
    targetType: 'lostFound',
    targetId: id,
    note: reason.trim(),
  })
  bump()
  return liveLostFoundResult(id, true, reason.trim())
}

export function extendLostFoundExpiry(id, days = 7) {
  const current = lfMods[id]?.expiresAt || Date.now()
  const base = Math.max(current, Date.now())
  const expiresAt = base + days * 86400000
  lfMods[id] = { ...(lfMods[id] || {}), expiresAt, hidden: false }
  updateLostFoundPost(id, {
    expiresAt,
    agoHours: Math.max(0, (getLostFoundPost(id)?.agoHours || 0) - days * 24),
  })
  logAdminAction({
    action: 'lostFound.extend',
    targetType: 'lostFound',
    targetId: id,
    note: `+${days}d`,
  })
  bump()
  return getAdminLostFoundPost(id)
}

export function sendLostFoundAreaAlert(id, radiusKm = 3) {
  const post = getLostFoundPost(id)
  if (!post) return null
  const km = Math.min(10, Math.max(1, Number(radiusKm) || 3))
  pushCustomerNotification({
    type: 'lost_found',
    title: `Area alert · ${post.name}`,
    titleAr: `تنبيه للمنطقة · ${post.name}`,
    body: `${post.mode === 'lost' ? 'Lost' : 'Found'} near ${post.area} · ${km} km radius`,
    bodyAr: `${post.mode === 'lost' ? 'مفقود' : 'موجود'} قرب ${post.area} · نصف قطر ${km} كم`,
    to: `/lost-found/${id}`,
    urgent: true,
  })
  logAdminAction({
    action: 'lostFound.areaAlert',
    targetType: 'lostFound',
    targetId: id,
    note: `${km}km`,
  })
  bump()
  return { ok: true, radiusKm: km }
}

export function getPendingListingCount() {
  return getAdminListings({ status: 'pending' }).length
}

export function getNewReportCount() {
  return getReports({ status: 'new' }).length
}

// Keep LF subscribe wired so admin panels refresh when posts change
subscribeLostFound(() => bump())

