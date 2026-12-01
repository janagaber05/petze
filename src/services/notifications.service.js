/**
 * Phase 4f — Notifications (live Supabase).
 * Realtime comes in Phase 6 — callers refetch on focus/interval.
 * Granular notification_settings: persisted locally per user + master
 * profiles.notifications_allowed flag.
 */
import { getSupabase } from '../lib/supabase.js'

const SETTINGS_KEY = (uid) => `petze.live.notificationSettings.${uid}`

const DEFAULT_SETTINGS = {
  orders: { push: true, email: false },
  sosLost: { push: true, sms: true, sosAlerts: true },
  pets: { push: true, email: true },
  marketplace: { push: true, email: false },
  offers: { push: false, email: false },
  quietHours: { enabled: false, from: '22:00', to: '08:00' },
}

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

function mapNotification(row, locale = 'en') {
  const title =
    locale === 'ar' && row.title_ar ? row.title_ar : row.title_en || row.title_ar || ''
  const body =
    locale === 'ar' && row.body_ar ? row.body_ar : row.body_en || row.body_ar || ''
  const category = row.category || 'system'
  const filter =
    category === 'lost_found' || category === 'lost-found'
      ? 'lost-found'
      : category === 'order' || category === 'orders'
        ? 'orders'
        : category
  return {
    id: row.id,
    type: filter,
    filter,
    title,
    body,
    titleAr: row.title_ar || null,
    bodyAr: row.body_ar || null,
    time: row.created_at
      ? new Date(row.created_at).toLocaleString('en-EG')
      : '',
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    unread: !row.is_read,
    urgent: Boolean(row.is_urgent),
    group: filter,
    image: row.image_url || null,
    to: row.link_path || null,
    actions: [],
    live: true,
  }
}

export async function listNotifications({ locale = 'en', limit = 80 } = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase
    .from('notifications')
    .select(
      `
      id, profile_id, channel, category, title_en, title_ar, body_en, body_ar,
      image_url, link_path, payload, is_urgent, is_read, read_at, created_at
    `,
    )
    .eq('profile_id', uid)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return (data || []).map((row) => mapNotification(row, locale))
}

export async function markRead(id, read = true) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: Boolean(read),
      read_at: read ? new Date().toISOString() : null,
    })
    .eq('id', id)
    .eq('profile_id', uid)
  if (error) throw new Error(error.message)
  return true
}

export async function markAllRead() {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq('profile_id', uid)
    .eq('is_read', false)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  return true
}

export async function softDelete(id) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { error } = await supabase
    .from('notifications')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('profile_id', uid)
  if (error) throw new Error(error.message)
  return true
}

function readLocalSettings(uid) {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY(uid))
    if (!raw) return { ...DEFAULT_SETTINGS }
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function writeLocalSettings(uid, settings) {
  try {
    localStorage.setItem(SETTINGS_KEY(uid), JSON.stringify(settings))
  } catch {
    /* ignore */
  }
}

/** Own profile may read notifications_allowed; granular prefs are local until a settings table exists. */
export async function getNotificationSettings() {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const { data, error } = await supabase
    .from('profiles')
    .select('notifications_allowed')
    .eq('id', uid)
    .maybeSingle()
  if (error) throw new Error(error.message)
  const local = readLocalSettings(uid)
  return {
    ...local,
    masterEnabled: data?.notifications_allowed !== false,
  }
}

export async function updateNotificationSettings(patch = {}) {
  const supabase = getSupabase()
  const uid = await requireUserId()
  const current = await getNotificationSettings()
  const next = {
    ...current,
    ...patch,
    orders: { ...current.orders, ...(patch.orders || {}) },
    sosLost: {
      ...current.sosLost,
      ...(patch.sosLost || {}),
      sosAlerts: true,
    },
    pets: { ...current.pets, ...(patch.pets || {}) },
    marketplace: { ...current.marketplace, ...(patch.marketplace || {}) },
    offers: { ...current.offers, ...(patch.offers || {}) },
    quietHours: { ...current.quietHours, ...(patch.quietHours || {}) },
  }
  writeLocalSettings(uid, next)

  if (Object.prototype.hasOwnProperty.call(patch, 'masterEnabled')) {
    const { error } = await supabase
      .from('profiles')
      .update({ notifications_allowed: Boolean(patch.masterEnabled) })
      .eq('id', uid)
    if (error) throw new Error(error.message)
  }
  return next
}

export async function getUnreadCount() {
  const list = await listNotifications({ limit: 200 })
  return list.filter((n) => n.unread).length
}
