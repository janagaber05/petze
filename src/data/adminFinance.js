/**
 * Admin Part 3 — fees, commissions, KPIs, payouts.
 */
import * as AdminService from '../services/admin.service.js'
import { egp, formatDay, hydrateOnce, liveResult, toMs, toPiastres, useLiveBackend } from './adminLive.js'
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { getCommissionOverride, setCommissionOverride } from './adminModeration.js'
import {
  getCommerceOrders,
  getCommerceVendorBreakdown,
  rangeBounds,
  sumCommerceGmv,
  vendorKindOf,
} from './commerceOrders.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import {
  getVendorPayouts,
  getVendorPayoutSummary,
  getVendorSettings,
  notifyVendor,
  pushVendorNotification,
  vendorPayouts as seedPayoutsByStore,
} from './vendor.js'
import { storeDetails } from './stores.js'

const listeners = new Set()
let revision = 0
const now = Date.now()
const DAY = 86400000

const defaultFees = {
  serviceFeeEgp: 5,
  deliveryFeeDefault: 15,
  commissionByType: {
    store: 12,
    kitchen: 12,
    pharmacy: 10,
    kennel: 8,
  },
}

const seedPayoutExtra = [
  {
    id: 'pay-req-1',
    storeId: 'paws-kitchen',
    date: '17 Nov 2026',
    period: '11–16 Nov',
    orders: 48,
    gross: 11200,
    commission: 1344,
    refunds: 200,
    net: 9656,
    status: 'requested',
    bankLast4: '4821',
    reference: '',
    holdReason: '',
  },
  {
    id: 'pay-hold-1',
    storeId: 'pet-mart',
    date: '15 Nov 2026',
    period: 'Express · 14 Nov',
    orders: 18,
    gross: 6400,
    commission: 768,
    refunds: 400,
    net: 5232,
    status: 'on_hold',
    bankLast4: '7193',
    reference: '',
    holdReason: 'Open dispute on #PZ-20455',
  },
  {
    id: 'pay-ok-1',
    storeId: 'paws-kitchen',
    date: '10 Nov 2026',
    period: '4–9 Nov',
    orders: 110,
    gross: 24600,
    commission: 2952,
    refunds: 320,
    net: 21328,
    status: 'approved',
    bankLast4: '4821',
    reference: '',
    holdReason: '',
  },
  {
    id: 'pay-paid-x',
    storeId: 'nilegold-kennel',
    date: '8 Nov 2026',
    period: '1–7 Nov',
    orders: 6,
    gross: 54000,
    commission: 4320,
    refunds: 0,
    net: 49680,
    status: 'paid',
    bankLast4: '9001',
    reference: 'TRX-99102',
    holdReason: '',
  },
]

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminFinance, null)
let fees = stored?.fees ? { ...defaultFees, ...stored.fees } : cloneDemo(defaultFees)
let payoutRows = Array.isArray(stored?.payoutRows) ? stored.payoutRows : []

function ensurePayoutSeeds() {
  const have = new Set(payoutRows.map((p) => p.id))
  // Flatten vendor seed payouts into admin rows once
  Object.entries(seedPayoutsByStore).forEach(([storeId, list]) => {
    list.forEach((p) => {
      if (have.has(p.id)) return
      const status =
        p.status === 'paid'
          ? 'paid'
          : p.status === 'processing'
            ? 'approved'
            : p.status === 'scheduled'
              ? 'requested'
              : p.status
      payoutRows.push({
        id: p.id,
        storeId,
        date: p.date,
        period: p.period,
        orders: p.orders,
        gross: p.gross,
        commission: p.commission,
        refunds: p.breakdown?.refunds || 0,
        net: p.net,
        status,
        bankLast4: String(getVendorPayoutSummary(storeId)?.bankMasked || '•••• 0000').slice(-4),
        reference: status === 'paid' ? `TRX-${p.id}` : '',
        holdReason: '',
      })
      have.add(p.id)
    })
  })
  seedPayoutExtra.forEach((s) => {
    if (!have.has(s.id)) payoutRows.push(cloneDemo(s))
  })
}
if (!useLiveBackend()) ensurePayoutSeeds()

function adminName() {
  return getAdminSession()?.name || 'admin'
}

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminFinance, { fees, payoutRows })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
  notifyVendor()
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

// DB commission keys ↔ UI vendor kinds
const DB_TO_UI_KIND = { pet_store: 'store', pet_kitchen: 'kitchen', pharmacy: 'pharmacy', kennel: 'kennel' }
const UI_TO_DB_KIND = { store: 'pet_store', kitchen: 'pet_kitchen', pharmacy: 'pharmacy', kennel: 'kennel' }

function mapLiveFees(row) {
  const commissionByType = { ...defaultFees.commissionByType }
  Object.entries(row.commission_by_type || {}).forEach(([k, v]) => {
    commissionByType[DB_TO_UI_KIND[k] || k] = Number(v)
  })
  return {
    serviceFeeEgp: egp(row.service_fee_amount),
    deliveryFeeDefault: egp(row.delivery_fee_default_amount),
    commissionByType,
  }
}

function feesToDb(f) {
  const commissionByType = {}
  Object.entries(f.commissionByType || {}).forEach(([k, v]) => {
    commissionByType[UI_TO_DB_KIND[k] || k] = Number(v)
  })
  return {
    serviceFee: toPiastres(f.serviceFeeEgp),
    deliveryFeeDefault: toPiastres(f.deliveryFeeDefault),
    commissionByType,
  }
}

function mapLivePayout(row) {
  return {
    id: row.id,
    storeId: row.stores?.slug || row.store_id,
    storeName: row.stores?.name_en || row.stores?.name_ar || '',
    date: formatDay(row.created_at),
    createdAt: toMs(row.created_at),
    period: row.period_label || '',
    orders: row.orders_count || 0,
    gross: egp(row.gross_amount),
    commission: egp(row.commission_amount),
    refunds: egp(row.refunds_amount),
    net: egp(row.net_amount),
    status: row.status,
    bankLast4: row.bank_last4 || '',
    reference: row.reference || '',
    holdReason: row.hold_reason || '',
    live: true,
  }
}

async function loadLiveFinance() {
  const [feeRow, payouts, overrides] = await Promise.all([
    AdminService.getPlatformFees(),
    AdminService.listPayouts(),
    AdminService.listStoreCommissionOverrides().catch(() => []),
  ])
  if (feeRow) fees = mapLiveFees(feeRow)
  payoutRows = payouts.map(mapLivePayout)
  overrides.forEach((o) => {
    setCommissionOverrideQuiet(o.stores?.slug || o.store_id, Number(o.commission_percent))
  })
  bump()
}

function setCommissionOverrideQuiet(storeId, pct) {
  try {
    setCommissionOverride(storeId, pct, { silent: true })
  } catch {
    /* ignore */
  }
}

export function refreshAdminFinance(force = true) {
  return hydrateOnce('finance', loadLiveFinance, { force })
}

let feesTimer = null
function scheduleFeesSync() {
  clearTimeout(feesTimer)
  feesTimer = setTimeout(() => {
    AdminService.updatePlatformFees(feesToDb(fees)).catch((err) => {
      console.warn('[petze admin] update_platform_fees:', err?.message || err)
      refreshAdminFinance(true)
    })
  }, 300)
}

function livePayoutResult(id, patch, status, opts = {}) {
  patchPayout(id, patch)
  bump()
  const row = getAdminPayout(id) || { id, ...patch }
  return liveResult(row, () => AdminService.decidePayout(id, status, opts), {
    onError: () => refreshAdminFinance(true),
  })
}

export function subscribeAdminFinance(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminFinance(false)
  return () => listeners.delete(listener)
}

export function getAdminFinanceRevision() {
  return revision
}

export function getFeeSettings() {
  return { ...fees, commissionByType: { ...fees.commissionByType } }
}

export function getServiceFeeEgp() {
  return Number(fees.serviceFeeEgp) || 5
}

export function getDefaultDeliveryFeeEgp() {
  return Number(fees.deliveryFeeDefault) || 15
}

export { vendorKindOf }

export function getEffectiveCommissionPct(storeId) {
  const override = getCommissionOverride(storeId)
  if (override != null && Number.isFinite(Number(override))) return Number(override)
  const kind = vendorKindOf(storeId)
  return Number(fees.commissionByType[kind]) || 12
}

/** Marketplace listing fees (kennels) — reserved; 0 for now. */
export function getMarketplaceListingFees() {
  return 0
}

export function saveFeeSettings(patch) {
  fees = {
    ...fees,
    ...patch,
    commissionByType: {
      ...fees.commissionByType,
      ...(patch.commissionByType || {}),
    },
  }
  if (useLiveBackend()) {
    clearTimeout(feesTimer)
    bump()
    return liveResult(getFeeSettings(), () => AdminService.updatePlatformFees(feesToDb(fees)), {
      onError: () => refreshAdminFinance(true),
    })
  }
  logAdminAction({
    admin: adminName(),
    action: 'finance.fees_save',
    targetType: 'settings',
    targetId: 'fees',
    note: JSON.stringify({
      service: fees.serviceFeeEgp,
      delivery: fees.deliveryFeeDefault,
    }),
  })
  bump()
  return getFeeSettings()
}

export function setTypeCommission(type, pct) {
  const value = Math.min(100, Math.max(0, Number(pct)))
  fees.commissionByType = { ...fees.commissionByType, [type]: value }
  if (useLiveBackend()) {
    scheduleFeesSync()
    bump()
    return
  }
  logAdminAction({
    admin: adminName(),
    action: 'finance.commission_type',
    targetType: 'vendorType',
    targetId: type,
    note: String(value),
  })
  bump()
}

export function setVendorCommission(storeId, pct) {
  if (useLiveBackend()) {
    const clear = pct === '' || pct == null
    const value = clear ? null : Math.min(100, Math.max(0, Number(pct)))
    setCommissionOverride(storeId, clear ? NaN : value)
    bump()
    // set_store_commission has no "clear" form — only push real overrides.
    if (clear) return { ok: true }
    return liveResult({ ok: true, storeId, value }, () => AdminService.setStoreCommission(storeId, value), {
      onError: () => refreshAdminFinance(true),
    })
  }
  setCommissionOverride(storeId, pct === '' || pct == null ? null : Number(pct))
  bump()
}

export function getFinanceKpis({ days = 30, from = null, to = null } = {}) {
  const { start, end } = rangeBounds({ days, from, to })
  const orders = getCommerceOrders({ from: start, to: end, includeKennels: false })
  const gmv = sumCommerceGmv(orders)
  const defaultFee = getServiceFeeEgp()
  let serviceFees = 0
  let commissions = 0
  let refundTotal = 0
  orders.forEach((o) => {
    const fee = o.serviceFee != null ? o.serviceFee : defaultFee
    serviceFees += fee
    commissions += ((o.subtotal || o.total || 0) * getEffectiveCommissionPct(o.storeId)) / 100
    refundTotal += o.refundAmount || 0
  })
  const revenue = commissions + serviceFees
  const net = revenue - refundTotal
  return {
    gmv: Math.round(gmv),
    revenue: Math.round(revenue),
    commissions: Math.round(commissions),
    serviceFees: Math.round(serviceFees),
    refunds: Math.round(refundTotal),
    net: Math.round(net),
    orders: orders.length,
    marketplaceListingFees: getMarketplaceListingFees(),
    from: start,
    to: end,
  }
}

export function getRevenueByVendor({ days = 30, from = null, to = null } = {}) {
  const { start, end } = rangeBounds({ days, from, to })
  const orders = getCommerceOrders({ from: start, to: end, includeKennels: false })
  return getCommerceVendorBreakdown(orders)
    .map((r) => {
      const rate = getEffectiveCommissionPct(r.storeId)
      return {
        storeId: r.storeId,
        name: r.name,
        gmv: Math.round(r.gmv),
        orders: r.orders,
        commission: Math.round((r.subtotal * rate) / 100),
        type: vendorKindOf(r.storeId),
        rate,
      }
    })
    .sort((a, b) => b.gmv - a.gmv)
}

export function getRevenueByCategory({ days = 30, from = null, to = null } = {}) {
  const byVendor = getRevenueByVendor({ days, from, to })
  const buckets = { kitchen: 0, store: 0, pharmacy: 0 }
  byVendor.forEach((r) => {
    if (r.type === 'kennel') return
    buckets[r.type] = (buckets[r.type] || 0) + r.gmv
  })
  const total = Object.values(buckets).reduce((s, n) => s + n, 0) || 1
  const rows = Object.entries(buckets).map(([id, gmv]) => ({
    id,
    label: id[0].toUpperCase() + id.slice(1),
    gmv: Math.round(gmv),
    share: Math.round((gmv / total) * 100),
  }))
  rows.push({
    id: 'marketplace_fees',
    label: 'Marketplace listing fees',
    gmv: getMarketplaceListingFees(),
    share: 0,
  })
  return rows
}

export function exportFinanceCsv({ days = 30, from = null, to = null } = {}) {
  const rows = getRevenueByVendor({ days, from, to })
  const lines = ['storeId,name,type,orders,gmv,commission,rate']
  rows.forEach((r) => {
    lines.push([r.storeId, r.name, r.type, r.orders, r.gmv, r.commission, r.rate].join(','))
  })
  return lines.join('\n')
}

export function getAdminPayouts({ status = 'all', store = 'all' } = {}) {
  return payoutRows
    .filter((p) => (status === 'all' || p.status === status) && (store === 'all' || p.storeId === store))
    .map((p) => ({
      ...p,
      storeName:
        p.storeName || storeDetails[p.storeId]?.name || getVendorSettings(p.storeId)?.name || p.storeId,
      bankMasked: `•••• ${p.bankLast4 || '0000'}`,
    }))
    .sort((a, b) =>
      a.createdAt && b.createdAt ? b.createdAt - a.createdAt : String(b.date).localeCompare(String(a.date)),
    )
}

export function getAdminPayout(id) {
  return getAdminPayouts().find((p) => p.id === id) || null
}

function patchPayout(id, patch) {
  payoutRows = payoutRows.map((p) => (p.id === id ? { ...p, ...patch } : p))
}

export function approvePayout(id) {
  const row = getAdminPayout(id)
  if (!row) return null
  if (useLiveBackend()) {
    return livePayoutResult(id, { status: 'approved', holdReason: '' }, 'approved')
  }
  patchPayout(id, { status: 'approved', holdReason: '' })
  pushVendorNotification({
    storeId: row.storeId,
    type: 'payout',
    title: 'Payout approved',
    titleAr: 'تمت الموافقة على الدفعة',
    body: `${row.period} · ${row.net} EGP`,
    to: '/vendor/payouts',
  })
  logAdminAction({
    admin: adminName(),
    action: 'payout.approve',
    targetType: 'payout',
    targetId: id,
  })
  bump()
  return getAdminPayout(id)
}

export function holdPayout(id, reason) {
  if (!reason?.trim()) return null
  const row = getAdminPayout(id)
  if (!row) return null
  if (useLiveBackend()) {
    return livePayoutResult(id, { status: 'on_hold', holdReason: reason.trim() }, 'on_hold', {
      reason: reason.trim(),
    })
  }
  patchPayout(id, { status: 'on_hold', holdReason: reason.trim() })
  pushVendorNotification({
    storeId: row.storeId,
    type: 'payout',
    title: 'Payout on hold',
    titleAr: 'الدفعة معلّقة',
    body: reason.trim(),
    to: '/vendor/payouts',
  })
  logAdminAction({
    admin: adminName(),
    action: 'payout.hold',
    targetType: 'payout',
    targetId: id,
    note: reason.trim(),
  })
  bump()
  return getAdminPayout(id)
}

export function markPayoutPaid(id, reference) {
  if (!reference?.trim()) return null
  const row = getAdminPayout(id)
  if (!row) return null
  if (useLiveBackend()) {
    return livePayoutResult(
      id,
      { status: 'paid', reference: reference.trim(), holdReason: '' },
      'paid',
      { reference: reference.trim() },
    )
  }
  patchPayout(id, { status: 'paid', reference: reference.trim(), holdReason: '' })
  pushVendorNotification({
    storeId: row.storeId,
    type: 'payout',
    title: 'Payout paid',
    titleAr: 'تم دفع المستحقات',
    body: `Ref ${reference.trim()} · ${row.net} EGP`,
    to: '/vendor/payouts',
  })
  logAdminAction({
    admin: adminName(),
    action: 'payout.paid',
    targetType: 'payout',
    targetId: id,
    note: reference.trim(),
  })
  bump()
  return getAdminPayout(id)
}

/** Live vendor panel: merge admin statuses onto seed payouts. */
export function getLiveVendorPayouts(storeId) {
  const admin = payoutRows.filter((p) => p.storeId === storeId)
  if (admin.length) {
    return admin.map((p) => ({
      id: p.id,
      date: p.date,
      period: p.period,
      orders: p.orders,
      gross: p.gross,
      commission: p.commission,
      net: p.net,
      status:
        p.status === 'requested'
          ? 'scheduled'
          : p.status === 'approved'
            ? 'processing'
            : p.status === 'on_hold'
              ? 'processing'
              : 'paid',
      adminStatus: p.status,
      holdReason: p.holdReason,
      reference: p.reference,
      breakdown: {
        subtotal: p.gross - (p.refunds || 0),
        deliveryFees: 0,
        commissionPct: getEffectiveCommissionPct(storeId),
        refunds: p.refunds || 0,
        net: p.net,
      },
    }))
  }
  return getVendorPayouts(storeId)
}

persist()
