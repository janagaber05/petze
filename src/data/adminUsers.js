import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { pushCustomerNotification } from './notifications.js'
import { getProfile } from './profile.js'
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'

const listeners = new Set()
let revision = 0

const FIRST = [
  'Omar', 'Nour', 'Layla', 'Hassan', 'Reem', 'Youssef', 'Mona', 'Karim', 'Sara', 'Ahmed',
  'Dina', 'Tarek', 'Hana', 'Mostafa', 'Farah', 'Ali', 'Maya', 'Ziad', 'Lina', 'Rami',
  'Nada', 'Samir', 'Heba', 'Khaled',
]
const LAST = [
  'Hassan', 'Ali', 'Mahmoud', 'Ibrahim', 'Said', 'Fathy', 'Nabil', 'Kamal', 'Adel', 'Farouk',
]
const AREAS = ['Maadi', 'Zamalek', 'New Cairo', 'Nasr City', 'Heliopolis', 'Dokki', 'Giza']

function daysAgo(n) {
  return Date.now() - n * 86400000
}

function seedUsers() {
  const list = FIRST.map((first, i) => {
    const last = LAST[i % LAST.length]
    return {
      id: `user-${i + 1}`,
      firstName: first,
      lastName: last,
      name: `${first} ${last}`,
      phone: `+20 1${String(100000000 + i * 11111).slice(0, 9)}`,
      area: AREAS[i % AREAS.length],
      joinedAt: daysAgo(30 + i * 3),
      pets: (i % 3) + 1,
      orders: (i * 2) % 17,
      listings: i % 4,
      reportsAgainst: i % 5 === 0 ? 1 : 0,
      status: 'active',
      warningMessage: '',
      suspendUntil: null,
      banReason: '',
      suspendReason: '',
    }
  })
  const profile = getProfile()
  list.unshift({
    id: profile.id || 'jana',
    firstName: profile.firstName || 'Jana',
    lastName: profile.lastName || 'Gaber',
    name: `${profile.firstName || 'Jana'} ${profile.lastName || 'Gaber'}`,
    phone: profile.phone || '+20 114 112 0002',
    area: profile.area || 'Maadi',
    joinedAt: daysAgo(120),
    pets: 2,
    orders: 5,
    listings: 3,
    reportsAgainst: 0,
    status: 'active',
    warningMessage: '',
    suspendUntil: null,
    banReason: '',
    suspendReason: '',
    isDemo: true,
  })
  return list
}

let users = loadDemo(DEMO_STORAGE_KEYS.adminUsers, null)
if (!Array.isArray(users) || users.length < 10) users = seedUsers()

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.adminUsers, users)
}

function notify() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

function emit() {
  revision += 1
  listeners.forEach((l) => l())
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

export function subscribeAdminUsers(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAdminUsersRevision() {
  return revision
}

export function getAdminUsers({
  query = '',
  status = 'all',
  page = 1,
  pageSize = 10,
} = {}) {
  const q = query.trim().toLowerCase()
  let list = users.map(normalizeUserStatus)
  if (status !== 'all') list = list.filter((u) => u.status === status)
  if (q) {
    list = list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.phone.includes(q) ||
        (u.area || '').toLowerCase().includes(q),
    )
  }
  const total = list.length
  const start = (page - 1) * pageSize
  return {
    rows: list.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  }
}

export function getAdminUser(id) {
  return users.map(normalizeUserStatus).find((u) => u.id === id) || null
}

/** Effective status for the logged-in demo customer (by profile id). */
export function getCurrentCustomerModeration() {
  const profile = getProfile()
  const row = getAdminUser(profile.id) || getAdminUser('jana')
  return row || { status: 'active' }
}

export function canCustomerPost() {
  const m = getCurrentCustomerModeration()
  return m.status !== 'suspended' && m.status !== 'banned'
}

function normalizeUserStatus(user) {
  if (user.status === 'suspended' && user.suspendUntil && Date.now() > user.suspendUntil) {
    return { ...user, status: 'active', suspendUntil: null, suspendReason: '' }
  }
  return user
}

export function warnAdminUser(id, message) {
  const found = users.find((u) => u.id === id)
  if (!found) return null
  found.status = 'warned'
  found.warningMessage = message || ''
  notify()
  logAdminAction({
    admin: adminName(),
    action: 'user.warn',
    targetType: 'user',
    targetId: id,
    note: message,
  })
  if ((found.isDemo || found.id === getProfile().id) && !found.warningNotified) {
    found.warningNotified = true
    pushCustomerNotification({
      id: `n-warn-${id}-${Date.now()}`,
      type: 'orders',
      filter: 'orders',
      title: 'Account warning',
      titleAr: 'تحذير على الحساب',
      body: message || 'Please follow Petze community guidelines.',
      bodyAr: message || 'يرجى الالتزام بإرشادات مجتمع بيتزي.',
      to: '/profile',
      urgent: true,
    })
  }
  return { ...found }
}

export function suspendAdminUser(id, { days = 7, reason = '' } = {}) {
  const found = users.find((u) => u.id === id)
  if (!found) return null
  found.status = 'suspended'
  found.suspendUntil = Date.now() + Number(days) * 86400000
  found.suspendReason = reason
  notify()
  logAdminAction({
    admin: adminName(),
    action: 'user.suspend',
    targetType: 'user',
    targetId: id,
    note: `${days}d · ${reason}`,
  })
  return { ...found }
}

export function banAdminUser(id, reason = '') {
  const found = users.find((u) => u.id === id)
  if (!found) return null
  found.status = 'banned'
  found.banReason = reason
  found.suspendUntil = null
  notify()
  logAdminAction({
    admin: adminName(),
    action: 'user.ban',
    targetType: 'user',
    targetId: id,
    note: reason,
  })
  return { ...found }
}

export function reinstateAdminUser(id) {
  const found = users.find((u) => u.id === id)
  if (!found) return null
  found.status = 'active'
  found.warningMessage = ''
  found.warningNotified = false
  found.suspendUntil = null
  found.banReason = ''
  found.suspendReason = ''
  notify()
  logAdminAction({
    admin: adminName(),
    action: 'user.reinstate',
    targetType: 'user',
    targetId: id,
  })
  return { ...found }
}

registerDemoReload(DEMO_STORAGE_KEYS.adminUsers, (data) => {
  users = Array.isArray(data) && data.length ? data : seedUsers()
  emit()
})
