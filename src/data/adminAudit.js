import { DEMO_STORAGE_KEYS, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'

const listeners = new Set()
let revision = 0

let entries = loadDemo(DEMO_STORAGE_KEYS.adminAudit, [])
if (!Array.isArray(entries)) entries = []

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.adminAudit, entries)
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

export function subscribeAdminAudit(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAdminAuditRevision() {
  return revision
}

export function getAdminAuditLog({
  limit = 100,
  admin = 'all',
  action = 'all',
  targetType = 'all',
  from = null,
  to = null,
} = {}) {
  return entries
    .filter((e) => {
      if (admin !== 'all' && e.admin !== admin) return false
      if (action !== 'all' && !String(e.action).startsWith(action) && e.action !== action) return false
      if (targetType !== 'all' && e.targetType !== targetType) return false
      if (from != null && e.at < from) return false
      if (to != null && e.at > to) return false
      return true
    })
    .slice(0, limit)
}

export function exportAdminAuditCsv(filters = {}) {
  const rows = getAdminAuditLog({ ...filters, limit: 2000 })
  const lines = ['time,admin,action,targetType,targetId,note']
  rows.forEach((e) => {
    const cells = [
      new Date(e.at).toISOString(),
      e.admin,
      e.action,
      e.targetType,
      e.targetId,
      String(e.note || '').replace(/,/g, ';'),
    ]
    lines.push(cells.join(','))
  })
  return lines.join('\n')
}

export function getAuditAdminNames() {
  return [...new Set(entries.map((e) => e.admin).filter(Boolean))].sort()
}

export function getAuditActionTypes() {
  return [...new Set(entries.map((e) => String(e.action).split('.')[0]).filter(Boolean))].sort()
}

export function getAuditTargetTypes() {
  return [...new Set(entries.map((e) => e.targetType).filter(Boolean))].sort()
}

/**
 * @param {{ admin?: string, action: string, targetType?: string, targetId?: string, note?: string }} payload
 */
export function logAdminAction({ admin = 'admin', action, targetType = '', targetId = '', note = '' }) {
  const row = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
    admin,
    action,
    targetType,
    targetId,
    note,
  }
  entries = [row, ...entries].slice(0, 500)
  notify()
  return row
}

registerDemoReload(DEMO_STORAGE_KEYS.adminAudit, (data) => {
  entries = Array.isArray(data) ? data : []
  emit()
})
