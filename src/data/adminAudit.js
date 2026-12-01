import * as AdminService from '../services/admin.service.js'
import { DEMO_STORAGE_KEYS, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { hydrateOnce, toMs, useLiveBackend } from './adminLive.js'

const listeners = new Set()
let revision = 0

let entries = useLiveBackend() ? [] : loadDemo(DEMO_STORAGE_KEYS.adminAudit, [])
if (!Array.isArray(entries)) entries = []

function persist() {
  if (useLiveBackend()) return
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

function mapAuditRow(row) {
  return {
    id: row.id,
    at: toMs(row.created_at),
    admin: row.actor_label || row.actor_id || '',
    action: row.action,
    targetType: row.target_type || '',
    targetId: row.target_id || '',
    note: row.note || '',
  }
}

async function loadLiveAudit() {
  const rows = await AdminService.listAuditLog({ limit: 500 })
  entries = rows.map(mapAuditRow)
  emit()
}

export function refreshAdminAudit(force = true) {
  return hydrateOnce('audit', loadLiveAudit, { force })
}

let refreshTimer = null
function scheduleLiveRefresh() {
  if (refreshTimer) return
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    refreshAdminAudit(true)
  }, 1500)
}

export function subscribeAdminAudit(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminAudit(false)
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

/** Live audit log (react-query). Maps DB rows into mock shape. */
export async function fetchAdminAuditLog({ limit = 100 } = {}) {
  if (!useLiveBackend()) return getAdminAuditLog({ limit })
  const rows = await AdminService.listAuditLog({ limit })
  return (rows || []).map((r) => ({
    id: r.id,
    at: new Date(r.created_at).getTime(),
    admin: r.actor_label || r.actor_id || 'staff',
    action: r.action,
    targetType: r.target_type || '',
    targetId: r.target_id || '',
    note: r.note || '',
  }))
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
  if (useLiveBackend()) {
    // Server RPCs write audit_log; just refetch shortly after.
    scheduleLiveRefresh()
    return row
  }
  entries = [row, ...entries].slice(0, 500)
  notify()
  return row
}

registerDemoReload(DEMO_STORAGE_KEYS.adminAudit, (data) => {
  if (useLiveBackend()) return
  entries = Array.isArray(data) ? data : []
  emit()
})
