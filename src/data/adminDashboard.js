import * as AdminService from '../services/admin.service.js'
import { hydrateOnce, useLiveBackend } from './adminLive.js'
import { getPendingListingCount } from './adminContent.js'
import { getNewReportsCount } from './adminReports.js'
import { getAdminUsers } from './adminUsers.js'
import {
  getApprovalCounts,
  getExpiringDocuments,
  notifyAdminApprovalsListeners,
} from './adminApprovals.js'
import {
  getCommerceOrders,
  getCommerceVendorBreakdown,
  isKennelStore,
  sumCommerceGmv,
  vendorKindOf,
} from './commerceOrders.js'
import { getOpenAdminIssueCount, getOpenIssueCount } from './orderIssues.js'
import { getVendorStores, vendorSettingsSeed } from './vendor.js'
import { storeDetails } from './stores.js'
import { isProviderSuspended, isVendorSuspended } from './adminModeration.js'
import { getSosOpenVets } from './providerPanel.js'
import { getProvider } from './providerProfiles.js'
import { formatWeekdayShort } from '../utils/localeFormat.js'

/** Same provider set as the Admin Providers page. */
export const ADMIN_PROVIDER_IDS = [
  'vet-paws',
  'vet-nile',
  'groom-fluff',
  'board-cozy',
  'shelter-hope',
  'shelter-street',
  'train-sit',
]

function adminProviderType(id) {
  if (id.startsWith('vet')) return 'vet'
  if (id.startsWith('groom')) return 'groomer'
  if (id.startsWith('board')) return 'boarding'
  if (id.startsWith('shelter')) return 'shelter'
  return 'trainer'
}

function dayLabel(offset, range, locale = 'en') {
  const d = new Date()
  d.setDate(d.getDate() - (range - 1 - offset))
  return formatWeekdayShort(d, locale)
}

function series(range, seedFn, locale = 'en') {
  return Array.from({ length: range }, (_, i) => ({
    label: dayLabel(i, range, locale),
    value: seedFn(i),
  }))
}

/** Every vendor store id from stores + vendor panel settings (no hardcoding). */
export function listAdminVendorStoreIds() {
  return [...new Set([...Object.keys(storeDetails), ...Object.keys(vendorSettingsSeed)])]
}

function vendorKind(store) {
  if (!store?.id) return 'store'
  return vendorKindOf(store.id)
}

let liveCounts = null

function applyLiveCounts(kpis) {
  const c = liveCounts
  if (!c) return kpis
  return {
    ...kpis,
    users: c.users ?? kpis.users,
    ordersToday: c.orders_today ?? kpis.ordersToday,
    gmvToday:
      c.gmv_delivered_today != null ? Math.round(c.gmv_delivered_today / 100) : kpis.gmvToday,
    pendingApprovals: c.pending_approvals ?? kpis.pendingApprovals,
    openReports: c.open_reports ?? kpis.openReports,
    sosReportsNew: c.sos_reports_new ?? kpis.sosReportsNew,
  }
}

async function loadLiveCounts() {
  liveCounts = await AdminService.getDashboardCounts()
  // Dashboard re-renders on approvals revision — nudge it.
  notifyAdminApprovalsListeners()
}

export function refreshAdminDashboardCounts(force = true) {
  return hydrateOnce('dashboard-counts', loadLiveCounts, { force })
}

export function getAdminDashboardKpis() {
  if (!useLiveBackend()) return computeAdminDashboardKpis()
  refreshAdminDashboardCounts(false)
  return applyLiveCounts(computeAdminDashboardKpis())
}

function computeAdminDashboardKpis() {
  const users = getAdminUsers({ pageSize: 1000 }).total
  const ids = listAdminVendorStoreIds()
  const stores = getVendorStores(ids)
  const activeVendors = { kitchen: 0, store: 0, pharmacy: 0, kennel: 0 }
  stores.forEach((s) => {
    if (isVendorSuspended(s.id)) return
    const kind = vendorKind(s)
    if (activeVendors[kind] != null) activeVendors[kind] += 1
    else activeVendors.store += 1
  })
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const todayOrders = getCommerceOrders({ from: start.getTime(), includeKennels: false })
  const gmvToday = sumCommerceGmv(todayOrders)
  const approvals = getApprovalCounts()
  const pendingApprovals =
    approvals.vendors + approvals.providers + approvals.kennels + approvals.pharmacists
  const openIssues = ids.reduce((sum, id) => sum + getOpenIssueCount(id), 0)
  const activeProviders = { vet: 0, groomer: 0, boarding: 0, shelter: 0, trainer: 0 }
  ADMIN_PROVIDER_IDS.forEach((id) => {
    if (!getProvider(id) || isProviderSuspended(id)) return
    const type = adminProviderType(id)
    if (activeProviders[type] != null) activeProviders[type] += 1
  })

  return {
    users,
    activeVendors,
    activeProviders,
    ordersToday: todayOrders.length,
    gmvToday: Math.round(gmvToday),
    pendingApprovals,
    openIssues,
    sosVetsAvailable: getSosOpenVets().length,
    expiringDocs: getExpiringDocuments(30).length,
  }
}

/** Same KPIs as a promise (forces a fresh RPC when live). */
export async function fetchAdminDashboardKpis() {
  if (useLiveBackend()) await refreshAdminDashboardCounts(true)
  return getAdminDashboardKpis()
}

export function getAdminDashboardCharts(range = 7, locale = 'en') {
  const orders = series(range, (i) => 18 + ((i * 7) % 11) + (i % 3), locale)
  const gmv = series(range, (i) => 8200 + i * 650 + (i % 4) * 400, locale)
  const signups = series(range, (i) => 4 + ((i * 3) % 6), locale)
  return { orders, gmv, signups }
}

export function getAdminTopStores() {
  return getAdminVendorRows()
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      gmv: r.gmv30,
    }))
    .sort((a, b) => b.gmv - a.gmv)
    .slice(0, 5)
}

export function getAdminTopCategories() {
  return [
    { id: 'food', label: 'Pet food', share: 34 },
    { id: 'pharmacy', label: 'Pharmacy', share: 22 },
    { id: 'kitchen', label: 'Fresh kitchen', share: 18 },
    { id: 'toys', label: 'Toys', share: 14 },
    { id: 'services', label: 'Services', share: 12 },
  ]
}

export function getAdminAttentionQueues() {
  const approvals = getApprovalCounts()
  return [
    {
      id: 'approvals',
      to: '/admin/approvals',
      count:
        approvals.vendors + approvals.providers + approvals.kennels + approvals.pharmacists,
      labelKey: 'admin.dash.attn.approvals',
    },
    {
      id: 'issues',
      to: '/admin/issues',
      count: getOpenAdminIssueCount(),
      labelKey: 'admin.dash.attn.issues',
    },
    {
      id: 'docs',
      to: '/admin/approvals?tab=documents',
      count: getExpiringDocuments(30).length,
      labelKey: 'admin.dash.attn.docs',
    },
    {
      id: 'reports',
      to: '/admin/reports',
      count: getNewReportsCount(),
      labelKey: 'admin.dash.attn.reports',
    },
    {
      id: 'listings',
      to: '/admin/marketplace?status=pending',
      count: getPendingListingCount(),
      labelKey: 'admin.dash.attn.listings',
    },
  ]
}

export function getAdminVendorRows() {
  const monthAgo = Date.now() - 30 * 86400000
  const commerce = getCommerceOrders({ from: monthAgo, includeKennels: false })
  const breakdown = getCommerceVendorBreakdown(commerce)
  const byStore = new Map(breakdown.map((r) => [r.storeId, r]))
  // Include every store that has Order Now GMV so table totals match the GMV card
  const ids = [
    ...new Set([...listAdminVendorStoreIds(), ...breakdown.map((r) => r.storeId)]),
  ]
  return ids.map((id) => {
    const seed = storeDetails[id] || null
    const live = getVendorStores([id])[0] || null
    const store = seed || live
    const kind = vendorKind(store || { id })
    const stats = byStore.get(id)
    // Kennels: Order Now GMV is always 0 (marketplace listing fees separate)
    const orders30 = isKennelStore(id) || kind === 'kennel' ? 0 : stats?.orders || 0
    const gmv30 = isKennelStore(id) || kind === 'kennel' ? 0 : Math.round(stats?.gmv || 0)
    return {
      id,
      name: seed?.name || live?.name || stats?.name || id,
      type: kind,
      logo: seed?.logo || live?.logo || '',
      area: seed?.area || live?.area || seed?.address || live?.address || '',
      orders30,
      gmv30,
      openIssues: getOpenIssueCount(id),
    }
  })
}
