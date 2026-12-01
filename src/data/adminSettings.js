/**
 * Admin Part 3 — platform settings, zones, policies, maintenance, admin team.
 */
import { logAdminAction } from './adminAudit.js'
import { getAdminSession } from './adminAuth.js'
import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, saveDemo } from './demoPersist.js'

import { hydrateOnce, liveResult, toMs, useLiveBackend } from './adminLive.js'
import * as AdminService from '../services/admin.service.js'

const listeners = new Set()
let revision = 0
const now = Date.now()

const seedZones = [
  { id: 'maadi', nameEn: 'Maadi', nameAr: 'المعادي', city: 'Cairo', active: true, lat: 29.96, lng: 31.27 },
  { id: 'zamalek', nameEn: 'Zamalek', nameAr: 'الزمالك', city: 'Cairo', active: true, lat: 30.06, lng: 31.22 },
  { id: 'nasr-city', nameEn: 'Nasr City', nameAr: 'مدينة نصر', city: 'Cairo', active: true, lat: 30.05, lng: 31.34 },
  { id: 'heliopolis', nameEn: 'Heliopolis', nameAr: 'مصر الجديدة', city: 'Cairo', active: true, lat: 30.09, lng: 31.32 },
  { id: 'new-cairo', nameEn: 'New Cairo', nameAr: 'القاهرة الجديدة', city: 'Cairo', active: true, lat: 30.03, lng: 31.47 },
  { id: 'dokki', nameEn: 'Dokki', nameAr: 'الدقي', city: 'Giza', active: true, lat: 30.04, lng: 31.21 },
  { id: 'mohandessin', nameEn: 'Mohandessin', nameAr: 'المهندسين', city: 'Giza', active: true, lat: 30.05, lng: 31.2 },
  { id: '6th-october', nameEn: '6th of October', nameAr: '٦ أكتوبر', city: 'Giza', active: false, lat: 29.95, lng: 30.91 },
]

const seedPlatform = {
  supportPhone: '+20 100 000 7389',
  supportEmail: 'help@petze.eg',
  supportWhatsapp: '201000007389',
  minAppVersion: '1.4.0',
  maintenance: false,
  maintenanceEn: "We'll be right back",
  maintenanceAr: 'سنعود قريبًا',
  maintenanceBodyEn: 'Petze is under a short maintenance. Please try again in a few minutes.',
  maintenanceBodyAr: 'بيتزي تحت صيانة قصيرة. حاول مرة أخرى بعد دقائق.',
}

const seedPolicies = {
  termsEn:
    'By using Petze you agree to our community rules, verified partner standards, and Egyptian consumer protections for digital marketplaces.',
  termsAr:
    'باستخدامك بيتزي فإنك توافق على قواعد المجتمع ومعايير الشركاء الموثّقين وحماية المستهلك المصرية للأسواق الرقمية.',
  privacyEn:
    'We collect account, order, and location data needed to run pet care services. You can request deletion from Settings.',
  privacyAr:
    'نجمع بيانات الحساب والطلبات والموقع اللازمة لخدمات رعاية الحيوانات. يمكنك طلب الحذف من الإعدادات.',
  safetyEn:
    'Meet in public places, never send deposits outside Petze, and report suspicious listings immediately.',
  safetyAr:
    'التقوا في أماكن عامة، ولا ترسلوا عربونًا خارج بيتزي، وأبلِغوا فورًا عن الإعلانات المشبوهة.',
  updatedAt: now - 10 * 86400000,
}

const seedTeam = [
  {
    id: 'adm-1',
    name: 'Jana Admin',
    email: 'admin@petze.eg',
    role: 'super',
    status: 'active',
    lastActive: now - 3600000,
  },
  {
    id: 'adm-2',
    name: 'Omar Ops',
    email: 'ops@petze.eg',
    role: 'operations',
    status: 'active',
    lastActive: now - 5 * 3600000,
  },
  {
    id: 'adm-3',
    name: 'Sara Support',
    email: 'support@petze.eg',
    role: 'support',
    status: 'active',
    lastActive: now - 2 * 86400000,
  },
  {
    id: 'adm-4',
    name: 'Mona Finance',
    email: 'finance@petze.eg',
    role: 'finance',
    status: 'active',
    lastActive: now - 86400000,
  },
  {
    id: 'adm-5',
    name: 'Karim Guest',
    email: 'karim@petze.eg',
    role: 'support',
    status: 'invited',
    lastActive: null,
  },
]

const stored = loadDemo(DEMO_STORAGE_KEYS.adminSettings, null)
let zones = Array.isArray(stored?.zones) ? stored.zones : cloneDemo(seedZones)
let platform = stored?.platform ? { ...seedPlatform, ...stored.platform } : cloneDemo(seedPlatform)
let policies = stored?.policies ? { ...seedPolicies, ...stored.policies } : cloneDemo(seedPolicies)
let team = useLiveBackend() ? [] : Array.isArray(stored?.team) ? stored.team : cloneDemo(seedTeam)

if (!useLiveBackend()) {
  const have = new Set(team.map((t) => t.id))
  seedTeam.forEach((s) => {
    if (!have.has(s.id)) team.push(cloneDemo(s))
  })
}

function adminName() {
  return getAdminSession()?.name || 'admin'
}

function persist() {
  saveDemo(DEMO_STORAGE_KEYS.adminSettings, {
    zones,
    platform,
    policies,
    team: useLiveBackend() ? [] : team,
  })
}

function bump() {
  revision += 1
  persist()
  listeners.forEach((l) => l())
}

/* ─── Live team (profiles with role admin|moderator) ─────── */

const toAppRole = (panelRole) => (panelRole === 'super' ? 'admin' : 'moderator')
const toPanelRole = (appRole) => (appRole === 'admin' ? 'super' : 'support')

function mapTeamRow(row) {
  return {
    id: row.id,
    name:
      row.display_name ||
      [row.first_name, row.last_name].filter(Boolean).join(' ') ||
      row.email ||
      'Admin',
    email: row.email || '',
    role: toPanelRole(row.role),
    status: 'active',
    lastActive: toMs(row.updated_at) || null,
    live: true,
  }
}

async function loadLiveTeam() {
  const rows = await AdminService.listTeam()
  team = rows.map(mapTeamRow)
  bump()
}

export function refreshAdminTeam(force = true) {
  return hydrateOnce('team', loadLiveTeam, { force })
}

export function subscribeAdminSettings(listener) {
  listeners.add(listener)
  if (useLiveBackend()) refreshAdminTeam(false)
  return () => listeners.delete(listener)
}

export function getAdminSettingsRevision() {
  return revision
}

export function getDeliveryZones({ activeOnly = false } = {}) {
  return zones.filter((z) => !activeOnly || z.active)
}

export function setZoneActive(id, active) {
  zones = zones.map((z) => (z.id === id ? { ...z, active: Boolean(active) } : z))
  logAdminAction({
    admin: adminName(),
    action: active ? 'settings.zone_on' : 'settings.zone_off',
    targetType: 'zone',
    targetId: id,
  })
  bump()
}

export function getPlatformSettings() {
  return { ...platform }
}

export function savePlatformSettings(patch) {
  platform = { ...platform, ...patch }
  logAdminAction({
    admin: adminName(),
    action: 'settings.platform_save',
    targetType: 'settings',
    targetId: 'platform',
  })
  bump()
  return getPlatformSettings()
}

export function isMaintenanceMode() {
  return Boolean(platform.maintenance)
}

export function getMaintenanceCopy() {
  return {
    titleEn: platform.maintenanceEn,
    titleAr: platform.maintenanceAr,
    bodyEn: platform.maintenanceBodyEn,
    bodyAr: platform.maintenanceBodyAr,
  }
}

export function getPolicies() {
  return { ...policies }
}

export function savePolicies(patch) {
  policies = { ...policies, ...patch, updatedAt: Date.now() }
  logAdminAction({
    admin: adminName(),
    action: 'settings.policies_save',
    targetType: 'settings',
    targetId: 'policies',
  })
  bump()
  return getPolicies()
}

export function getAdminTeam() {
  return [...team].sort((a, b) => a.name.localeCompare(b.name))
}

export function inviteAdmin({ name, email, role }) {
  if (!name?.trim() || !email?.trim() || !role) return null
  if (team.some((t) => t.email.toLowerCase() === email.trim().toLowerCase())) {
    return { ok: false, error: 'exists' }
  }
  const row = {
    id: `adm-${Date.now()}`,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    role,
    status: 'invited',
    lastActive: null,
  }
  team = [row, ...team]
  if (useLiveBackend()) {
    // Invite = promote an existing profile (accounts are created via Auth signup).
    const task = async () => {
      const found = (await AdminService.searchUsers({ query: row.email, limit: 5 })).find(
        (u) => String(u.email || '').toLowerCase() === row.email,
      )
      if (!found) throw new Error('user_not_found')
      return AdminService.setRole(found.id, toAppRole(role))
    }
    return liveResult({ ok: true, admin: row }, task, {
      onDone: () => refreshAdminTeam(true),
      onError: () => refreshAdminTeam(true),
    })
  }
  logAdminAction({
    admin: adminName(),
    action: 'team.invite',
    targetType: 'admin',
    targetId: row.id,
    note: `${row.email} · ${role}`,
  })
  bump()
  return { ok: true, admin: row }
}

export function setAdminRole(id, role) {
  team = team.map((t) => (t.id === id ? { ...t, role } : t))
  if (useLiveBackend()) {
    bump()
    return liveResult({ ok: true }, () => AdminService.setRole(id, toAppRole(role)), {
      onDone: () => refreshAdminTeam(true),
      onError: () => refreshAdminTeam(true),
    })
  }
  logAdminAction({
    admin: adminName(),
    action: 'team.role',
    targetType: 'admin',
    targetId: id,
    note: role,
  })
  bump()
}

export function setAdminStatus(id, status) {
  team = team.map((t) => (t.id === id ? { ...t, status } : t))
  if (useLiveBackend()) {
    bump()
    // Deactivate = drop staff access (customer). Reactivate re-adds via invite.
    if (status !== 'inactive') return { ok: true }
    return liveResult({ ok: true }, () => AdminService.setRole(id, 'customer'), {
      onDone: () => refreshAdminTeam(true),
      onError: () => refreshAdminTeam(true),
    })
  }
  logAdminAction({
    admin: adminName(),
    action: status === 'active' ? 'team.activate' : 'team.deactivate',
    targetType: 'admin',
    targetId: id,
  })
  bump()
}

persist()
