/**
 * Single Order Now commerce source for Finance, Dashboard, and Vendors GMV.
 * Merges vendor live/history orders with customer myOrders. Excludes kennels by default.
 */
import { getMyOrders } from './myOrders.js'
import { orderNowVendorKind } from './orderNowStores.js'
import { storeDetails } from './stores.js'
import { getVendorOrders, vendorSettingsSeed } from './vendor.js'

const DAY = 86400000

export function listCommerceStoreIds() {
  return [...new Set([...Object.keys(storeDetails), ...Object.keys(vendorSettingsSeed)])]
}

export function vendorKindOf(storeId) {
  const hinted = orderNowVendorKind(storeId)
  if (hinted) return hinted
  const s = storeDetails[storeId] || vendorSettingsSeed[storeId] || { id: storeId }
  if (s.kind === 'kitchen' || s.vendorType === 'kitchen' || /kitchen/i.test(storeId || '')) {
    return 'kitchen'
  }
  if (s.kind === 'pharmacy' || s.vendorType === 'pharmacy' || /pharmacy/i.test(storeId || '')) {
    return 'pharmacy'
  }
  if (s.kind === 'kennel' || s.vendorType === 'kennel' || /kennel/i.test(storeId || '')) {
    return 'kennel'
  }
  return 'store'
}

export function isKennelStore(storeId) {
  return vendorKindOf(storeId) === 'kennel'
}

function applyClock(date, raw) {
  const m = String(raw).match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
  if (!m) return date
  let h = Number(m[1])
  const min = Number(m[2])
  const ap = (m[3] || '').toUpperCase()
  if (ap === 'PM' && h < 12) h += 12
  if (ap === 'AM' && h === 12) h = 0
  date.setHours(h, min, 0, 0)
  return date
}

/** Infer ms from demo placedAt strings when placedAtMs is missing. */
export function resolvePlacedAtMs(order, fallbackIndex = 0) {
  if (order?.placedAtMs && Number(order.placedAtMs) > 0) return Number(order.placedAtMs)
  const raw = String(order?.placedAt || order?.createdAt || '')
  const now = Date.now()
  if (/^today/i.test(raw)) {
    return applyClock(new Date(), raw).getTime()
  }
  if (/^yesterday/i.test(raw)) {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return applyClock(d, raw).getTime()
  }
  // "2 Nov, 9:20 PM" / "2 Nov 2026"
  const mdy = raw.match(/(\d{1,2})\s+([A-Za-z]{3,})(?:,?\s*(\d{4}))?/)
  if (mdy) {
    const year = mdy[3] ? Number(mdy[3]) : new Date().getFullYear()
    const d = new Date(`${mdy[1]} ${mdy[2]} ${year}`)
    if (Number.isFinite(d.getTime())) return applyClock(d, raw).getTime()
  }
  const parsed = Date.parse(raw)
  if (Number.isFinite(parsed)) return parsed
  // Spread unmatched seeds over recent weeks (not all "today")
  return now - (fallbackIndex + 1) * 2 * DAY
}

function orderTotal(order) {
  return Number(order.totalEgp ?? order.totals?.total ?? order.total ?? 0) || 0
}

function orderSubtotal(order) {
  return Number(order.totals?.subtotal ?? order.subtotal ?? orderTotal(order)) || 0
}

function orderServiceFee(order, defaultFee) {
  if (order.totals?.serviceFee != null) return Number(order.totals.serviceFee) || 0
  return Number(defaultFee) || 0
}

function isCancelled(order) {
  const s = String(order.status || order.statusLabel || '').toLowerCase()
  return s.includes('cancel')
}

function isRefunded(order) {
  if (order.refundAmount) return true
  const s = String(order.status || order.statusLabel || order.helpStatus || '').toLowerCase()
  return s.includes('refund')
}

function refundAmount(order) {
  if (order.refundAmount != null) return Number(order.refundAmount) || 0
  if (isRefunded(order)) return orderTotal(order)
  return 0
}

/**
 * Unified commerce orders (Order Now only — kennels excluded unless includeKennels).
 */
export function getCommerceOrders({
  from = null,
  to = null,
  includeKennels = false,
  includeCancelled = false,
} = {}) {
  const byId = new Map()
  let idx = 0

  getMyOrders().forEach((o) => {
    if (!o?.id) return
    byId.set(o.id, {
      id: o.id,
      storeId: o.storeId || '',
      storeName: o.storeName || o.storeId || '',
      status: o.status,
      statusLabel: o.statusLabel,
      total: orderTotal(o),
      subtotal: orderSubtotal(o),
      serviceFee: orderServiceFee(o, 5),
      refundAmount: refundAmount(o),
      placedAtMs: resolvePlacedAtMs(o, idx++),
      cancelled: isCancelled(o),
      source: 'customer',
      raw: o,
    })
  })

  listCommerceStoreIds().forEach((sid) => {
    ;(getVendorOrders(sid, { limit: 300 }) || []).forEach((o) => {
      if (!o?.id) return
      const placedAtMs = resolvePlacedAtMs(o, idx++)
      const total = orderTotal(o)
      const existing = byId.get(o.id)
      if (!existing) {
        byId.set(o.id, {
          id: o.id,
          storeId: o.storeId || sid,
          storeName: o.storeName || storeDetails[sid]?.name || sid,
          status: o.status,
          statusLabel: o.statusLabel || o.status,
          total,
          subtotal: orderSubtotal(o),
          serviceFee: orderServiceFee(o, 5),
          refundAmount: refundAmount(o),
          placedAtMs,
          cancelled: isCancelled(o),
          source: 'vendor',
          raw: o,
        })
        return
      }
      byId.set(o.id, {
        ...existing,
        storeId: existing.storeId || sid,
        storeName: existing.storeName || storeDetails[sid]?.name || sid,
        placedAtMs: existing.placedAtMs || placedAtMs,
        total: existing.total || total,
        subtotal: existing.subtotal || orderSubtotal(o),
        serviceFee: existing.serviceFee || orderServiceFee(o, 5),
        source: 'merged',
      })
    })
  })

  return [...byId.values()]
    .filter((o) => {
      if (!includeCancelled && o.cancelled) return false
      if (!includeKennels && isKennelStore(o.storeId)) return false
      if (from != null && o.placedAtMs < from) return false
      if (to != null && o.placedAtMs > to) return false
      return Boolean(o.storeId)
    })
    .sort((a, b) => b.placedAtMs - a.placedAtMs)
}

export function sumCommerceGmv(orders) {
  return orders.reduce((s, o) => s + (o.total || 0), 0)
}

export function getCommerceVendorBreakdown(orders) {
  const map = new Map()
  orders.forEach((o) => {
    const id = o.storeId
    const cur = map.get(id) || {
      storeId: id,
      name: o.storeName || storeDetails[id]?.name || id,
      gmv: 0,
      orders: 0,
      subtotal: 0,
      serviceFees: 0,
      refunds: 0,
    }
    cur.gmv += o.total || 0
    cur.orders += 1
    cur.subtotal += o.subtotal || 0
    cur.serviceFees += o.serviceFee || 0
    cur.refunds += o.refundAmount || 0
    map.set(id, cur)
  })
  return [...map.values()]
}

export function rangeBounds({ days = 30, from = null, to = null } = {}) {
  const end = to != null ? to : Date.now()
  const start = from != null ? from : end - days * DAY
  return { start, end, days: Math.max(1, Math.round((end - start) / DAY)) }
}
