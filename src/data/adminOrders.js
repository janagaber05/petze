/**
 * Admin Part 2 — orders across stores: list, cancel, refund.
 */
import * as AdminService from '../services/admin.service.js'
import { egp, formatDay, hydrateOnce, isUuid, liveResult, toMs, toPiastres, useLiveBackend } from './adminLive.js'
import { logAdminAction } from './adminAudit.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'
import { getMyOrder, getMyOrders, patchMyOrder } from './myOrders.js'
import { pushCustomerNotification } from './notifications.js'
import {
  bridgeRejectVendorOrder,
  cancelCustomerOrder,
} from './orderBridge.js'
import { getOrderIssue, getOrderIssues } from './orderIssues.js'
import { listAdminVendorStoreIds } from './adminDashboard.js'
import { storeDetails } from './stores.js'
import { getVendorOrders, getVendorSettings, notifyVendor, pushVendorNotification } from './vendor.js'

function displayStoreName(order) {
  const id = order.storeId || ''
  const named = order.storeName && order.storeName !== id ? order.storeName : ''
  if (named && !/^[a-z0-9-]+$/i.test(named)) return named
  return (
    storeDetails[id]?.name ||
    getVendorSettings(id)?.name ||
    named ||
    id ||
    'Store'
  )
}

function normalizePayment(raw) {
  const p = String(raw || '').toLowerCase()
  if (p.includes('wallet') || p.includes('محفظ')) return 'wallet'
  if (p.includes('card') || p.includes('visa') || p.includes('بطاقة')) return 'card'
  if (p.includes('cash') || p.includes('نقد')) return 'cash'
  if (p === '—' || !p) return ''
  return p.split(/[\s_/]+/)[0] || p
}

function normalizeStatusKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/-/g, '_')
}

const listeners = new Set()
let revision = 0

const stored = useLiveBackend() ? null : loadDemo(DEMO_STORAGE_KEYS.adminOrders, null)
let refunds = Array.isArray(stored?.refunds) ? stored.refunds : []
let cancelNotes = stored?.cancelNotes ? cloneDemo(stored.cancelNotes) : {}

function persist() {
  if (useLiveBackend()) return
  saveDemo(DEMO_STORAGE_KEYS.adminOrders, { refunds, cancelNotes })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

/* ─── Live (Supabase) ─────────────────────────────────────── */

let liveOrders = []

function mapLiveOrder(row) {
  const payment = String(row.payment_method || '')
  const statusKey = normalizeStatusKey(row.status)
  const placedAtMs = toMs(row.placed_at || row.created_at)
  return {
    id: row.id,
    number: row.number || row.id,
    storeId: row.stores?.slug || row.store_id,
    storeName: row.stores?.name_en || row.stores?.name_ar || 'Store',
    storeLogo: '',
    customer: 'Customer',
    items: [],
    itemCount: 0,
    total: egp(row.total_amount),
    payment,
    paymentKey: payment,
    status: row.status,
    statusKey,
    statusLabel: statusKey.replace(/_/g, ' '),
    placedAt: formatDay(row.placed_at || row.created_at),
    placedAtMs,
    address: row.delivery_address || null,
    rider: null,
    prescription: null,
    timeline: [],
    issues: [],
    refunds: [],
    cancelReason: row.reject_reason || '',
    source: 'live',
    raw: row,
    live: true,
  }
}

async function loadLiveOrders() {
  const rows = await AdminService.listOrders({ limit: 300 })
  liveOrders = rows.map(mapLiveOrder)
  bump()
}

export function refreshAdminOrders(force = true) {
  return hydrateOnce('orders', loadLiveOrders, { force })
}

export function subscribeAdminOrders(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminOrders(false)
  return () => listeners.delete(listener)
}

export function getAdminOrdersRevision() {
  return revision
}

function storeIds() {
  return listAdminVendorStoreIds()
}

function normalizeOrder(order, source) {
  if (!order) return null
  const id = order.id
  const refund = refunds.filter((r) => r.orderId === id)
  const issues = []
  storeIds().forEach((sid) => {
    getOrderIssues(sid).forEach((iss) => {
      if (iss.orderId === id) issues.push(iss)
    })
  })
  const paymentKey = normalizePayment(order.paymentMethod || order.payment)
  const statusKey = normalizeStatusKey(order.status || order.statusLabel)
  return {
    id,
    number: order.number || order.orderNumber || id,
    storeId: order.storeId || '',
    storeName: displayStoreName(order),
    storeLogo: order.storeLogo || storeDetails[order.storeId]?.logo || '',
    customer: order.customer || order.customerName || 'Customer',
    items: order.items || [],
    itemCount: order.itemCount || order.items?.length || 0,
    total: order.totalEgp || order.totals?.total || order.total || 0,
    payment: paymentKey || order.paymentMethod || order.payment || '—',
    paymentKey,
    status: order.status || order.statusLabel || 'unknown',
    statusKey,
    statusLabel: order.statusLabel || order.status || '—',
    placedAt: order.placedAt || order.createdAt || '—',
    placedAtMs: order.placedAtMs || 0,
    address: order.address || null,
    rider: order.rider || null,
    prescription: order.prescription || order.rx || null,
    timeline: order.timeline || order.events || [],
    issues,
    refunds: refund,
    cancelReason: cancelNotes[id] || order.cancelReason || '',
    source,
    raw: order,
  }
}

export function getAdminOrders({
  store = 'all',
  status = 'all',
  payment = 'all',
  from = null,
  to = null,
  query = '',
} = {}) {
  const byId = new Map()
  if (useLiveBackend()) {
    liveOrders.forEach((o) => {
      byId.set(o.id, { ...o, refunds: refunds.filter((r) => r.orderId === o.id) })
    })
  } else {
    getMyOrders().forEach((o) => {
      byId.set(o.id, normalizeOrder(o, 'customer'))
    })
  }
  if (!useLiveBackend()) storeIds().forEach((sid) => {
    ;(getVendorOrders(sid, { limit: 200 }) || []).forEach((o) => {
      if (!byId.has(o.id)) byId.set(o.id, normalizeOrder({ ...o, storeId: sid }, 'vendor'))
      else {
        const cur = byId.get(o.id)
        byId.set(o.id, {
          ...cur,
          storeId: cur.storeId || sid,
          customer: cur.customer !== 'Customer' ? cur.customer : o.customer || cur.customer,
          timeline: cur.timeline?.length ? cur.timeline : o.timeline || [],
        })
      }
    })
  })

  const q = query.trim().toLowerCase()
  const fromMs = from ? new Date(from).getTime() : null
  const toMs = to ? new Date(to).getTime() + 86400000 - 1 : null

  return [...byId.values()]
    .filter((o) => {
      if (store !== 'all' && o.storeId !== store) return false
      if (status !== 'all') {
        const s = String(o.status).toLowerCase()
        if (!s.includes(String(status).toLowerCase()) && o.statusLabel !== status) return false
      }
      if (payment !== 'all') {
        const p = String(o.payment).toLowerCase()
        if (!p.includes(String(payment).toLowerCase())) return false
      }
      if (fromMs != null && o.placedAtMs && o.placedAtMs < fromMs) return false
      if (toMs != null && o.placedAtMs && o.placedAtMs > toMs) return false
      if (q) {
        const hay = `${o.number} ${o.storeName} ${o.customer} ${o.id}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    .sort((a, b) => (b.placedAtMs || 0) - (a.placedAtMs || 0))
}

export function getAdminOrder(id) {
  return getAdminOrders().find((o) => o.id === id) || null
}

function adminCancelOrderLive(orderId, reason) {
  const idx = liveOrders.findIndex((o) => o.id === orderId)
  if (idx < 0) return null
  const prev = liveOrders[idx]
  liveOrders[idx] = {
    ...prev,
    status: 'cancelled',
    statusKey: 'cancelled',
    statusLabel: 'cancelled',
    cancelReason: reason,
  }
  cancelNotes[orderId] = reason
  bump()
  return liveResult(getAdminOrder(orderId), () => AdminService.transitionOrderStatus(orderId, 'cancelled', reason), {
    onError: () => refreshAdminOrders(true),
    onDone: () => refreshAdminOrders(true),
  })
}

export function adminCancelOrder(orderId, reason) {
  if (!reason?.trim()) return null
  if (useLiveBackend()) return adminCancelOrderLive(orderId, reason.trim())
  const order = getMyOrder(orderId) || getAdminOrder(orderId)
  if (!order && !getMyOrder(orderId)) {
    // try vendor reject path
    bridgeRejectVendorOrder(orderId, reason.trim())
  } else {
    const mine = getMyOrder(orderId)
    if (mine) {
      const early = ['placed', 'scheduled'].includes(mine.status) || mine.vendorStatus === 'new'
      if (early) cancelCustomerOrder(orderId, reason.trim())
      else {
        bridgeRejectVendorOrder(orderId, reason.trim())
        patchMyOrder(orderId, {
          status: 'cancelled',
          statusLabel: 'Cancelled by Petze',
          tab: 'past',
          cancelReason: reason.trim(),
          progress: 0,
        })
      }
    } else {
      bridgeRejectVendorOrder(orderId, reason.trim())
    }
  }
  cancelNotes[orderId] = reason.trim()
  const row = getAdminOrder(orderId) || order
  pushCustomerNotification({
    type: 'orders',
    filter: 'orders',
    title: 'Order cancelled',
    titleAr: 'تم إلغاء الطلب',
    body: `${row?.number || orderId} cancelled: ${reason.trim()}`,
    bodyAr: `تم إلغاء ${row?.number || orderId}: ${reason.trim()}`,
    to: `/orders/${orderId}`,
  })
  try {
    pushVendorNotification({
      storeId: row?.storeId,
      title: 'Order cancelled by Petze',
      body: `${row?.number || orderId} · ${reason.trim()}`,
      to: '/vendor/orders',
    })
  } catch {
    notifyVendor()
  }
  logAdminAction({
    action: 'order.cancel',
    targetType: 'order',
    targetId: orderId,
    note: reason.trim(),
  })
  bump()
  return getAdminOrder(orderId)
}

export function adminRefundOrder(orderId, { amount, reason, partial = false } = {}) {
  if (!reason?.trim()) return null
  const order = getAdminOrder(orderId) || getMyOrder(orderId)
  const total = order?.total || order?.totalEgp || 0
  const amt = partial ? Number(amount) || 0 : total
  if (partial && !(amt > 0)) return null

  if (useLiveBackend()) {
    if (!isUuid(orderId) || !(amt > 0)) return null
    const entry = {
      id: `rf-${Date.now()}`,
      orderId,
      amount: amt,
      partial: Boolean(partial),
      reason: reason.trim(),
      at: Date.now(),
      label: partial ? `Partial refund · ${amt} EGP` : `Full refund · ${amt} EGP`,
    }
    refunds = [entry, ...refunds]
    bump()
    const task = async () => {
      const refund = await AdminService.requestRefund(orderId, toPiastres(amt), reason.trim())
      return AdminService.processRefund(refund.id, true, null)
    }
    return liveResult({ order: getAdminOrder(orderId), refund: entry }, task, {
      onError: () => {
        refunds = refunds.filter((r) => r.id !== entry.id)
        bump()
      },
    })
  }

  const entry = {
    id: `rf-${Date.now()}`,
    orderId,
    amount: amt,
    partial: Boolean(partial),
    reason: reason.trim(),
    at: Date.now(),
    label: partial ? `Partial refund · ${amt} EGP` : `Full refund · ${amt} EGP`,
  }
  refunds = [entry, ...refunds]
  patchMyOrder(orderId, {
    refundAmount: amt,
    refundNote: reason.trim(),
    refundPartial: Boolean(partial),
    statusLabel: partial ? 'Partially refunded' : 'Refunded',
    helpStatus: 'refunded',
  })
  pushCustomerNotification({
    type: 'orders',
    filter: 'orders',
    title: partial ? 'Partial refund issued' : 'Refund issued',
    titleAr: partial ? 'استرداد جزئي' : 'تم الاسترداد',
    body: `${amt} EGP · ${reason.trim()}`,
    bodyAr: `${amt} ج.م · ${reason.trim()}`,
    to: `/orders/${orderId}`,
  })
  try {
    pushVendorNotification({
      storeId: order?.storeId,
      title: 'Refund on order',
      body: `${order?.number || orderId} · ${amt} EGP`,
      to: '/vendor/payouts',
    })
  } catch {
    notifyVendor()
  }
  logAdminAction({
    action: partial ? 'order.refundPartial' : 'order.refundFull',
    targetType: 'order',
    targetId: orderId,
    note: `${amt} · ${reason.trim()}`,
  })
  bump()
  return { order: getAdminOrder(orderId), refund: entry }
}

export function getOrderRefunds(orderId) {
  return refunds.filter((r) => r.orderId === orderId)
}
