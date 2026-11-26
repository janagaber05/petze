import { logAdminAction } from './adminAudit.js'
import { DEMO_STORAGE_KEYS, loadDemo, saveDemo } from './demoPersist.js'
import { getMyOrder, patchMyOrder } from './myOrders.js'
import { pushCustomerNotification } from './notifications.js'
import { notifyVendor, pushVendorNotification } from './vendor.js'

const listeners = new Set()
let revision = 0

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.orderIssues, orderIssues)
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
  notifyVendor()
}

export function subscribeOrderIssues(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getOrderIssuesRevision() {
  return revision
}

/** Map report reason labels → issue type ids */
export const ISSUE_TYPE_FROM_REASON = {
  'Missing items': 'missing',
  'Wrong items': 'wrong',
  'Damaged/expired': 'damaged',
  'Late delivery': 'late',
  'Overcharged': 'refund',
  Other: 'refund',
  Refund: 'refund',
  Replacement: 'wrong',
}

export const ISSUE_STATUSES = ['new', 'in_review', 'resolved', 'refunded']

const seedOrderIssues = [
  {
    id: 'iss-1',
    storeId: 'paws-kitchen',
    orderId: 'ord-204',
    orderNumber: '#PZ-20418',
    customer: 'Nour A.',
    type: 'missing',
    photos: ['/photos/food.jpg'],
    note: 'Chicken bowl was missing from the bag.',
    status: 'new',
    want: 'Refund',
    createdAt: '14 Nov 2026 · 9:40 PM',
    reference: '#PZ-4102',
  },
  {
    id: 'iss-2',
    storeId: 'paws-kitchen',
    orderId: 'ord-delivered',
    orderNumber: '#PZ-20390',
    customer: 'Hassan R.',
    type: 'damaged',
    photos: ['/photos/food-b.jpg', '/photos/food-c.jpg'],
    note: 'Packaging leaked — bowl arrived cold and crushed.',
    status: 'in_review',
    want: 'Replacement',
    createdAt: '12 Nov 2026 · 6:15 PM',
    reference: '#PZ-4088',
  },
  {
    id: 'iss-3',
    storeId: 'pet-mart',
    orderId: 'ord-preparing',
    orderNumber: '#PZ-20455',
    customer: 'Youssef B.',
    type: 'wrong',
    photos: [],
    note: 'Received cat litter instead of KONG toy.',
    status: 'new',
    want: 'Replacement',
    createdAt: '14 Nov 2026 · 3:45 PM',
    reference: '#PZ-4110',
  },
  {
    id: 'iss-4',
    storeId: 'paws-kitchen',
    orderId: 'ord-rated',
    orderNumber: '#PZ-20388',
    customer: 'Reem H.',
    type: 'late',
    photos: [],
    note: 'Arrived 45 minutes after ETA.',
    status: 'resolved',
    want: 'Just letting you know',
    createdAt: '10 Nov 2026 · 8:00 PM',
    reference: '#PZ-4051',
  },
  {
    id: 'iss-5',
    storeId: 'pet-mart',
    orderId: 'ord-refunded',
    orderNumber: '#PZ-30100',
    customer: 'Layla M.',
    type: 'refund',
    photos: ['/photos/food-d.jpg'],
    note: 'Item damaged on arrival — requesting refund.',
    status: 'refunded',
    want: 'Refund',
    createdAt: '8 Nov 2026 · 2:20 PM',
    reference: '#PZ-4020',
  },
  {
    id: 'iss-6',
    storeId: 'paws-kitchen',
    orderId: 'ord-204',
    orderNumber: '#PZ-20418',
    customer: 'Nour A.',
    type: 'late',
    photos: [],
    note: 'Rider never arrived — waiting over 24h with no vendor reply.',
    status: 'in_review',
    want: 'Refund',
    createdAt: '12 Nov 2026 · 8:00 AM',
    createdAtMs: Date.now() - 36 * 3600000,
    vendorResponded: false,
    escalated: true,
    reference: '#PZ-4120',
    messages: [
      { from: 'customer', text: 'Still waiting on the bowl.', at: '12 Nov · 8:05 AM' },
    ],
  },
  {
    id: 'iss-7',
    storeId: 'pet-mart',
    orderId: 'ord-preparing',
    orderNumber: '#PZ-20455',
    customer: 'Youssef B.',
    type: 'wrong',
    photos: ['/photos/food-c.jpg'],
    note: 'Wrong item again after replacement — escalate please.',
    status: 'in_review',
    want: 'Refund',
    createdAt: '11 Nov 2026 · 1:00 PM',
    createdAtMs: Date.now() - 40 * 3600000,
    vendorResponded: false,
    escalated: true,
    reference: '#PZ-4128',
    messages: [
      { from: 'customer', text: 'This is the second wrong item.', at: '11 Nov · 1:10 PM' },
      { from: 'vendor', text: 'Looking into it.', at: '11 Nov · 1:40 PM' },
    ],
  },
]

export let orderIssues = loadDemo(DEMO_STORAGE_KEYS.orderIssues, seedOrderIssues)
{
  const have = new Set(orderIssues.map((i) => i.id))
  seedOrderIssues.forEach((s) => {
    if (!have.has(s.id)) orderIssues = [...orderIssues, { ...s }]
  })
}

function syncMyOrderIssue(issue) {
  if (!issue?.orderId) return
  const order = getMyOrder(issue.orderId)
  if (!order) return
  const statusLabel =
    issue.status === 'new'
      ? 'Issue reported'
      : issue.status === 'in_review'
        ? 'Issue in review'
        : issue.status === 'refunded'
          ? 'Refunded'
          : 'Issue resolved'
  patchMyOrder(issue.orderId, {
    issueId: issue.id,
    issueStatus: issue.status,
    issueType: issue.type,
    issueLabel: statusLabel,
    helpStatus: issue.status,
  })
}

// Seed sync for demo orders that exist
orderIssues.forEach((issue) => {
  if (getMyOrder(issue.orderId)) syncMyOrderIssue(issue)
})

export function getOrderIssues(storeId, { status } = {}) {
  let list = orderIssues.filter((i) => i.storeId === storeId)
  if (status === 'open') {
    list = list.filter((i) => i.status === 'new' || i.status === 'in_review')
  } else if (status) {
    list = list.filter((i) => i.status === status)
  }
  return list
}

export function getOrderIssue(id) {
  return orderIssues.find((i) => i.id === id) || null
}

export function getOpenIssueCount(storeId) {
  return getOrderIssues(storeId, { status: 'open' }).length
}

export function submitOrderIssue({
  orderId,
  storeId,
  orderNumber,
  customer,
  reason,
  want,
  note,
  photos,
  reference,
}) {
  const order = orderId ? getMyOrder(orderId) : null
  const type = ISSUE_TYPE_FROM_REASON[reason] || ISSUE_TYPE_FROM_REASON[want] || 'refund'
  const row = {
    id: `iss-${Date.now()}`,
    storeId: storeId || order?.storeId || 'paws-kitchen',
    orderId: orderId || order?.id || null,
    orderNumber: orderNumber || order?.number || '—',
    customer: customer || 'Customer',
    type,
    photos: Array.isArray(photos) ? photos.slice(0, 3) : [],
    note: (note || '').trim(),
    status: 'new',
    want: want || '',
    createdAt: new Date().toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }),
    reference: reference || `#PZ-${4000 + Math.floor(Math.random() * 5000)}`,
  }
  orderIssues = [row, ...orderIssues]
  syncMyOrderIssue(row)
  bump()
  return row
}

export function updateOrderIssueStatus(issueId, status) {
  const found = orderIssues.find((i) => i.id === issueId)
  if (!found) return null
  if (!ISSUE_STATUSES.includes(status)) return found
  found.status = status
  syncMyOrderIssue(found)
  bump()
  return { ...found }
}

export function resolveOrderIssue(issueId, { refund = false } = {}) {
  return updateOrderIssueStatus(issueId, refund ? 'refunded' : 'resolved')
}

export function setIssueInReview(issueId) {
  return updateOrderIssueStatus(issueId, 'in_review')
}

export function getAllOrderIssues() {
  return [...orderIssues]
}

export function isIssueEscalated(issue) {
  if (!issue) return false
  if (issue.escalated) return true
  const open = issue.status === 'new' || issue.status === 'in_review'
  if (!open) return false
  const created = issue.createdAtMs || 0
  const olderThan24h = created > 0 && Date.now() - created > 24 * 3600000
  return olderThan24h || issue.vendorResponded === false
}

export function getAdminOrderIssues(tab = 'open') {
  return getAllOrderIssues().filter((i) => {
    const open = i.status === 'new' || i.status === 'in_review'
    const resolved = i.status === 'resolved' || i.status === 'refunded'
    if (tab === 'open') return open && !isIssueEscalated(i)
    if (tab === 'escalated') return open && isIssueEscalated(i)
    if (tab === 'resolved') return resolved
    return true
  })
}

export function getEscalatedIssueCount() {
  return getAdminOrderIssues('escalated').length
}

export function getOpenAdminIssueCount() {
  return getAllOrderIssues().filter((i) => i.status === 'new' || i.status === 'in_review').length
}

export function messageIssueParty(issueId, { to = 'customer', text }) {
  const found = orderIssues.find((i) => i.id === issueId)
  if (!found || !text?.trim()) return null
  const msg = {
    from: 'admin',
    to,
    text: text.trim(),
    at: new Date().toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }),
  }
  found.messages = [...(found.messages || []), msg]
  if (to === 'customer') {
    pushCustomerNotification({
      type: 'orders',
      filter: 'orders',
      title: 'Message about your order issue',
      titleAr: 'رسالة بخصوص مشكلة طلبك',
      body: text.trim(),
      bodyAr: text.trim(),
      to: found.orderId ? `/orders/${found.orderId}` : '/orders',
    })
  } else {
    pushVendorNotification({
      storeId: found.storeId,
      title: 'Petze message on issue',
      body: `${found.orderNumber}: ${text.trim()}`,
      to: '/vendor/issues',
    })
  }
  logAdminAction({
    action: 'issue.message',
    targetType: 'issue',
    targetId: issueId,
    note: `${to}: ${text.trim()}`,
  })
  bump()
  return { ...found }
}

export function escalateIssueToSuper(issueId) {
  const found = orderIssues.find((i) => i.id === issueId)
  if (!found) return null
  found.escalated = true
  found.escalatedAt = Date.now()
  found.vendorResponded = found.vendorResponded ?? false
  if (!found.createdAtMs) found.createdAtMs = Date.now() - 25 * 3600000
  logAdminAction({ action: 'issue.escalate', targetType: 'issue', targetId: issueId })
  bump()
  return { ...found }
}

export function adminResolveIssue(issueId, { refund = false } = {}) {
  const res = resolveOrderIssue(issueId, { refund })
  logAdminAction({
    action: refund ? 'issue.refund' : 'issue.resolve',
    targetType: 'issue',
    targetId: issueId,
  })
  return res
}
