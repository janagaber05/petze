/** Shared localStorage helpers for demo mock data (versioned, safe). */

/**
 * localStorage demo persistence.
 * Active while VITE_USE_MOCK=true (default). When Phase 4 wires live services,
 * data modules should call `useLiveBackend()` from `src/lib/env.js` and skip these helpers.
 */
export const DEMO_DATA_VERSION = '1'

export const DEMO_VERSION_KEY = 'petze.demo.version'

export const DEMO_STORAGE_KEYS = {
  vendorKennel: 'petze.demo.vendorKennel',
  orderIssues: 'petze.demo.orderIssues',
  chat: 'petze.demo.chat',
  vendor: 'petze.demo.vendor',
  myOrders: 'petze.demo.myOrders',
  marketplace: 'petze.demo.marketplace',
  vendorMenu: 'petze.demo.vendorMenu',
  vendorPharmacy: 'petze.demo.vendorPharmacy',
  providerPanel: 'petze.demo.providerPanel',
  providerProfiles: 'petze.demo.providerProfiles',
  adminReports: 'petze.demo.adminReports',
  /** Already used by myListings — included in reset */
  myListings: 'petze.myListings',
  reviews: 'petze.reviews',
  notifications: 'petze.demo.notifications',
  adminAuth: 'petze.demo.adminAuth',
  adminAudit: 'petze.demo.adminAudit',
  adminUsers: 'petze.demo.adminUsers',
  adminApprovals: 'petze.demo.adminApprovals',
  adminModeration: 'petze.demo.adminModeration',
  adminContent: 'petze.demo.adminContent',
  adminOrders: 'petze.demo.adminOrders',
  adminReviews: 'petze.demo.adminReviews',
  adminSos: 'petze.demo.adminSos',
  adminFinance: 'petze.demo.adminFinance',
  adminCms: 'petze.demo.adminCms',
  adminBroadcasts: 'petze.demo.adminBroadcasts',
  adminSettings: 'petze.demo.adminSettings',
  strayPartners: 'petze.demo.strayPartners',
}

const reloadHandlers = new Map()

export function cloneDemo(value) {
  return JSON.parse(JSON.stringify(value))
}

function clearDemoKeys() {
  Object.values(DEMO_STORAGE_KEYS).forEach((key) => {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
  })
}

/** If the stored version is missing or stale, wipe demo keys so seeds reload. */
export function ensureDemoVersion() {
  try {
    const current = localStorage.getItem(DEMO_VERSION_KEY)
    if (current === DEMO_DATA_VERSION) return
    clearDemoKeys()
    localStorage.setItem(DEMO_VERSION_KEY, DEMO_DATA_VERSION)
  } catch {
    /* ignore */
  }
}

export function loadDemo(key, seed) {
  ensureDemoVersion()
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return cloneDemo(seed)
    const parsed = JSON.parse(raw)
    if (parsed == null) return cloneDemo(seed)
    return parsed
  } catch {
    return cloneDemo(seed)
  }
}

export function saveDemo(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    localStorage.setItem(DEMO_VERSION_KEY, DEMO_DATA_VERSION)
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Register a handler that reloads in-memory state when another tab
 * writes the same demo storage key (window "storage" event).
 */
export function registerDemoReload(storageKey, handler) {
  if (!storageKey || typeof handler !== 'function') return () => {}
  if (!reloadHandlers.has(storageKey)) reloadHandlers.set(storageKey, new Set())
  reloadHandlers.get(storageKey).add(handler)
  return () => reloadHandlers.get(storageKey)?.delete(handler)
}

function dispatchDemoReload(storageKey, value) {
  const set = reloadHandlers.get(storageKey)
  if (!set?.size) return
  set.forEach((handler) => {
    try {
      handler(value)
    } catch {
      /* ignore handler errors */
    }
  })
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === DEMO_VERSION_KEY) return
    const known = Object.values(DEMO_STORAGE_KEYS).includes(event.key)
    if (!known) return
    let parsed = null
    if (event.newValue != null) {
      try {
        parsed = JSON.parse(event.newValue)
      } catch {
        return
      }
    }
    dispatchDemoReload(event.key, parsed)
  })
}

/** Clears persisted demo data and reloads so modules re-seed. */
export function resetDemoData() {
  try {
    clearDemoKeys()
    localStorage.setItem(DEMO_VERSION_KEY, DEMO_DATA_VERSION)
  } catch {
    /* ignore */
  }
  window.location.reload()
}
