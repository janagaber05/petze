/**
 * Phase 4i — Provider panel (live Supabase).
 * Scoped to providers the user is a member of (provider_members).
 */
import { getSupabase } from '../lib/supabase.js'
import {
  categoryFromType,
  isUuid,
  pickLocale,
} from './providers.service.js'
import { listReviewsFor, replyToReview } from './reviews.service.js'

const UI_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const DB_DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']

function egp(piastres) {
  if (piastres == null) return null
  return Math.round(Number(piastres) / 100)
}

function toPiastres(egpAmount) {
  if (egpAmount == null || egpAmount === '') return null
  return Math.round(Number(egpAmount) * 100)
}

function dayUiToDb(day) {
  const i = UI_DAYS.findIndex((d) => d.toLowerCase() === String(day || '').toLowerCase())
  return i >= 0 ? DB_DAYS[i] : String(day || '').toLowerCase().slice(0, 3)
}

function dayDbToUi(day) {
  const i = DB_DAYS.indexOf(String(day || '').toLowerCase())
  return i >= 0 ? UI_DAYS[i] : day
}

function formatRange(open, close) {
  if (!open || !close) return ''
  return `${String(open).slice(0, 5)} – ${String(close).slice(0, 5)}`
}

function parsePoint(loc) {
  if (!loc) return { lat: null, lng: null }
  if (typeof loc === 'object' && Array.isArray(loc.coordinates)) {
    return { lng: loc.coordinates[0], lat: loc.coordinates[1] }
  }
  if (typeof loc === 'string') {
    const m = loc.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i)
    if (m) return { lng: Number(m[1]), lat: Number(m[2]) }
  }
  return { lat: null, lng: null }
}

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

export async function resolveProviderId(idOrSlug) {
  if (!idOrSlug) return null
  if (isUuid(idOrSlug)) return idOrSlug
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('service_providers')
    .select('id')
    .eq('slug', idOrSlug)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.id || null
}

export async function assertProviderMember(idOrSlug) {
  const uuid = await resolveProviderId(idOrSlug)
  if (!uuid) throw new Error('provider_not_found')
  const uid = await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('provider_members')
    .select('id, member_role')
    .eq('provider_id', uuid)
    .eq('profile_id', uid)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('not_a_provider_member')
  return { providerId: uuid, role: data.member_role, uid }
}

function mapProviderRow(row, locale = 'en', memberRole = 'staff') {
  const { lat, lng } = parsePoint(row.location)
  const category = categoryFromType(row.provider_type)
  const openStatus = row.temp_closed ? 'closed' : row.open_status || 'closed'
  return {
    id: row.slug || row.id,
    uuid: row.id,
    slug: row.slug,
    name: pickLocale(row.name_en, row.name_ar, locale),
    nameAr: row.name_ar || '',
    photo: row.logo_url || row.cover_url || '/photos/clinic1.jpg',
    cover: row.cover_url || row.logo_url || '/photos/clinic1.jpg',
    gallery: Array.isArray(row.gallery_urls) ? row.gallery_urls : [],
    category,
    providerType: row.provider_type,
    type: row.provider_type,
    place: row.area_label || '',
    address: row.address_line || '',
    phone: row.phone || '',
    whatsapp: row.whatsapp || '',
    instagram: row.instagram || '',
    website: row.website || '',
    lat,
    lng,
    rating: Number(row.rating_avg) || 0,
    reviews: row.rating_count || 0,
    verified: Boolean(row.is_verified),
    homeVisits: Boolean(row.offers_home_visits),
    open24h: Boolean(row.is_open_24h),
    sosNetwork: Boolean(row.is_sos_network),
    emergencyAvailable: Boolean(row.is_emergency_available),
    status: openStatus === 'emergency' ? 'open' : openStatus,
    openStatus,
    petTypes: Array.isArray(row.pet_types) ? row.pet_types : [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    memberRole,
    live: true,
  }
}

export async function listMyProviders({ locale = 'en' } = {}) {
  const uid = await requireUserId()
  const supabase = getSupabase()
  const { data: members, error } = await supabase
    .from('provider_members')
    .select('provider_id, member_role')
    .eq('profile_id', uid)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  if (!members?.length) return []
  const ids = members.map((m) => m.provider_id)
  const roleBy = new Map(members.map((m) => [m.provider_id, m.member_role]))
  const { data: rows, error: pe } = await supabase
    .from('service_providers')
    .select(
      `
      id, slug, provider_type, name_en, name_ar, cover_url, logo_url, gallery_urls,
      is_verified, open_status, is_open_24h, is_sos_network, is_emergency_available,
      offers_home_visits, area_label, address_line, location, phone, whatsapp,
      instagram, website, pet_types, tags, rating_avg, rating_count, temp_closed,
      is_active, is_suspended
    `,
    )
    .in('id', ids)
    .is('deleted_at', null)
  if (pe) throw new Error(pe.message)
  return (rows || []).map((r) => mapProviderRow(r, locale, roleBy.get(r.id) || 'staff'))
}

export async function getMyProvider(idOrSlug, { locale = 'en' } = {}) {
  const { providerId, role } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('service_providers')
    .select(
      `
      id, slug, provider_type, name_en, name_ar, specialty_en, specialty_ar,
      description_en, description_ar, cover_url, logo_url, gallery_urls,
      is_verified, open_status, is_open_24h, is_sos_network, is_emergency_available,
      offers_home_visits, area_label, address_line, location, phone, whatsapp,
      instagram, website, pet_types, tags, rating_avg, rating_count, temp_closed,
      temp_closed_until, temp_closed_reason, is_active, is_suspended
    `,
    )
    .eq('id', providerId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('provider_not_found')
  return mapProviderRow(data, locale, role)
}

export async function getDashboardKpis(idOrSlug) {
  const provider = await getMyProvider(idOrSlug)
  const supabase = getSupabase()
  const reviews = await listReviewsFor('provider', provider.uuid)
  const base = {
    views: null,
    calls: null,
    whatsapp: null,
    directions: null,
    viewsTracked: false,
    contactsTracked: false,
    rating: provider.rating,
    reviewsCount: provider.reviews || reviews.length,
    range: '7d',
    rangeDays: 7,
    contactSeries: [],
    completeness: 0,
    tips: [],
    sosViews: null,
    changes: {},
    live: true,
  }
  if (provider.providerType === 'shelter' || provider.category === 'shelters') {
    const { data: pets } = await supabase
      .from('adoption_pets')
      .select('id, status')
      .eq('provider_id', provider.uuid)
      .is('deleted_at', null)
    const { data: apps } = await supabase
      .from('adoption_applications')
      .select('id, status')
      .eq('provider_id', provider.uuid)
      .is('deleted_at', null)
    return {
      ...base,
      petsListed: (pets || []).filter((p) => p.status === 'available').length,
      applications: (apps || []).filter((a) => a.status === 'new' || a.status === 'reviewing')
        .length,
      adopted: (pets || []).filter((p) => p.status === 'adopted').length,
    }
  }
  return base
}

export async function getEditableProfile(idOrSlug, { locale = 'en' } = {}) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('service_providers')
    .select(
      `
      name_en, name_ar, description_en, description_ar, logo_url, cover_url, gallery_urls,
      phone, whatsapp, instagram, website, area_label, address_line, location,
      pet_types, tags, offers_home_visits, is_verified
    `,
    )
    .eq('id', providerId)
    .single()
  if (error) throw new Error(error.message)
  const { lat, lng } = parsePoint(data.location)
  return {
    nameEn: data.name_en || '',
    nameAr: data.name_ar || '',
    logo: data.logo_url || '',
    cover: data.cover_url || '',
    gallery: Array.isArray(data.gallery_urls) ? data.gallery_urls : [],
    description: pickLocale(data.description_en, data.description_ar, locale) || '',
    descriptionAr: data.description_ar || '',
    tags: Array.isArray(data.tags) ? data.tags : [],
    phone: data.phone || '',
    whatsapp: data.whatsapp || '',
    instagram: data.instagram || '',
    website: data.website || '',
    area: data.area_label || '',
    address: data.address_line || '',
    lat,
    lng,
    petTypes: Array.isArray(data.pet_types) ? data.pet_types : [],
    homeVisits: Boolean(data.offers_home_visits),
    verified: Boolean(data.is_verified),
    live: true,
  }
}

export async function updateProfile(idOrSlug, patch = {}) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const row = {}
  if (patch.nameEn != null) row.name_en = patch.nameEn
  if (patch.nameAr != null) row.name_ar = patch.nameAr
  if (patch.description != null) row.description_en = patch.description
  if (patch.descriptionAr != null) row.description_ar = patch.descriptionAr
  if (patch.logo != null) row.logo_url = patch.logo
  if (patch.cover != null) row.cover_url = patch.cover
  if (patch.gallery != null) row.gallery_urls = patch.gallery
  if (patch.phone != null) row.phone = patch.phone
  if (patch.whatsapp != null) row.whatsapp = patch.whatsapp
  if (patch.instagram != null) row.instagram = patch.instagram
  if (patch.website != null) row.website = patch.website
  if (patch.area != null) row.area_label = patch.area
  if (patch.address != null) row.address_line = patch.address
  if (patch.petTypes != null) row.pet_types = patch.petTypes
  if (patch.tags != null) row.tags = patch.tags
  if (patch.homeVisits != null) row.offers_home_visits = Boolean(patch.homeVisits)
  if (patch.lat != null && patch.lng != null) {
    row.location = `SRID=4326;POINT(${Number(patch.lng)} ${Number(patch.lat)})`
  }
  // Trust flags never set from client

  if (Object.keys(row).length) {
    const { error } = await supabase.from('service_providers').update(row).eq('id', providerId)
    if (error) throw new Error(error.message)
  }
  return getEditableProfile(idOrSlug)
}

export async function getHours(idOrSlug) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data: provider, error: pe } = await supabase
    .from('service_providers')
    .select('is_open_24h, temp_closed, temp_closed_until, temp_closed_reason')
    .eq('id', providerId)
    .single()
  if (pe) throw new Error(pe.message)
  const { data: hours, error } = await supabase
    .from('provider_working_hours')
    .select('*')
    .eq('provider_id', providerId)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  const byDay = new Map((hours || []).map((h) => [h.day, h]))
  const week = UI_DAYS.map((day) => {
    const h = byDay.get(dayUiToDb(day))
    if (!h) {
      return { day, open: true, hours: '09:00 – 22:00', break: '', openTime: '09:00', closeTime: '22:00' }
    }
    const openT = h.open_time ? String(h.open_time).slice(0, 5) : ''
    const closeT = h.close_time ? String(h.close_time).slice(0, 5) : ''
    const brS = h.break_start ? String(h.break_start).slice(0, 5) : ''
    const brE = h.break_end ? String(h.break_end).slice(0, 5) : ''
    return {
      day,
      open: Boolean(h.is_open),
      hours: h.is_open ? formatRange(openT, closeT) : '',
      break: brS && brE ? formatRange(brS, brE) : '',
      openTime: openT,
      closeTime: closeT,
      breakStart: brS,
      breakEnd: brE,
    }
  })
  return {
    week,
    open24h: Boolean(provider.is_open_24h),
    tempClosed: Boolean(provider.temp_closed),
    tempUntil: provider.temp_closed_until || '',
    tempReason: provider.temp_closed_reason || '',
    live: true,
  }
}

export async function setHours(idOrSlug, patch = {}) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const providerPatch = {}
  if (patch.open24h != null) providerPatch.is_open_24h = Boolean(patch.open24h)
  if (patch.tempClosed != null) providerPatch.temp_closed = Boolean(patch.tempClosed)
  if (patch.tempUntil != null) providerPatch.temp_closed_until = patch.tempUntil || null
  if (patch.tempReason != null) providerPatch.temp_closed_reason = patch.tempReason || null
  if (Object.keys(providerPatch).length) {
    const { error } = await supabase
      .from('service_providers')
      .update(providerPatch)
      .eq('id', providerId)
    if (error) throw new Error(error.message)
  }

  if (Array.isArray(patch.week)) {
    for (const d of patch.week) {
      const day = dayUiToDb(d.day)
      const openT = d.openTime || (d.hours || '').split(/[–\-]/)[0]?.trim() || null
      const closeT = d.closeTime || (d.hours || '').split(/[–\-]/)[1]?.trim() || null
      const brS = d.breakStart || (d.break || '').split(/[–\-]/)[0]?.trim() || null
      const brE = d.breakEnd || (d.break || '').split(/[–\-]/)[1]?.trim() || null
      const { error } = await supabase.from('provider_working_hours').upsert(
        {
          provider_id: providerId,
          day,
          is_open: d.open !== false,
          open_time: d.open === false ? null : openT,
          close_time: d.open === false ? null : closeT,
          break_start: brS || null,
          break_end: brE || null,
          deleted_at: null,
        },
        { onConflict: 'provider_id,day' },
      )
      if (error) throw new Error(error.message)
    }
  }
  return getHours(idOrSlug)
}

export async function setEmergencyAvailable(idOrSlug, on) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data: sp, error: ge } = await supabase
    .from('service_providers')
    .select('is_sos_network')
    .eq('id', providerId)
    .single()
  if (ge) throw new Error(ge.message)
  if (!sp.is_sos_network) throw new Error('not_sos_network')
  const enabled = Boolean(on)
  const { error } = await supabase
    .from('service_providers')
    .update({
      is_emergency_available: enabled,
      open_status: enabled ? 'emergency' : 'open',
    })
    .eq('id', providerId)
  if (error) throw new Error(error.message)
  return enabled
}

export async function setOpenStatus(idOrSlug, status) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const row = { open_status: status === 'emergency' ? 'emergency' : status === 'closed' ? 'closed' : 'open' }
  if (status === 'emergency') row.is_emergency_available = true
  if (status === 'closed') row.temp_closed = true
  if (status === 'open') {
    row.temp_closed = false
    row.is_emergency_available = false
  }
  const { error } = await supabase.from('service_providers').update(row).eq('id', providerId)
  if (error) throw new Error(error.message)
  return status
}

export async function listServicesGuide(idOrSlug) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data: groups, error } = await supabase
    .from('provider_service_groups')
    .select('id, slug, name_en, name_ar, sort_order')
    .eq('provider_id', providerId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  const { data: services, error: se } = await supabase
    .from('provider_services')
    .select('*')
    .eq('provider_id', providerId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
  if (se) throw new Error(se.message)
  const byGroup = new Map()
  for (const g of groups || []) {
    byGroup.set(g.id, {
      id: g.slug || g.id,
      uuid: g.id,
      title: g.name_en,
      titleAr: g.name_ar || '',
      items: [],
    })
  }
  for (const s of services || []) {
    const key = s.group_id
    if (!byGroup.has(key)) {
      byGroup.set(key || 'ungrouped', {
        id: 'ungrouped',
        uuid: key,
        title: 'Services',
        items: [],
      })
    }
    const g = byGroup.get(key || 'ungrouped')
    g.items.push({
      id: s.slug || s.id,
      uuid: s.id,
      name: s.name_en,
      nameAr: s.name_ar || '',
      description: s.description_en || '',
      fromEgp: egp(s.price_from_amount),
      duration: s.duration_label || '',
      capacity: s.capacity_label || '',
      formats: Array.isArray(s.formats) ? s.formats.join(', ') : '',
      photo: s.photo_url || '',
      beforePhoto: s.before_photo_url || '',
      afterPhoto: s.after_photo_url || '',
      contact: '',
    })
  }
  return [...byGroup.values()]
}

export async function upsertService(idOrSlug, groupId, item = {}, groupTitle) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()

  let groupUuid = groupId && isUuid(groupId) ? groupId : null
  if (!groupUuid && groupId) {
    const { data: found } = await supabase
      .from('provider_service_groups')
      .select('id')
      .eq('provider_id', providerId)
      .eq('slug', groupId)
      .is('deleted_at', null)
      .maybeSingle()
    groupUuid = found?.id || null
  }
  if (!groupUuid) {
    const slug =
      String(groupId || groupTitle || 'services')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'services'
    const { data: created, error } = await supabase
      .from('provider_service_groups')
      .insert({
        provider_id: providerId,
        slug,
        name_en: groupTitle || 'Services',
      })
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    groupUuid = created.id
  } else if (groupTitle) {
    await supabase
      .from('provider_service_groups')
      .update({ name_en: groupTitle })
      .eq('id', groupUuid)
  }

  const payload = {
    provider_id: providerId,
    group_id: groupUuid,
    name_en: String(item.name || '').trim() || 'Service',
    name_ar: item.nameAr || null,
    description_en: item.description || null,
    price_from_amount: toPiastres(item.fromEgp),
    duration_label: item.duration || null,
    capacity_label: item.capacity || null,
    formats: String(item.formats || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    photo_url: item.photo || null,
    before_photo_url: item.beforePhoto || null,
    after_photo_url: item.afterPhoto || null,
  }

  if (item.uuid && isUuid(item.uuid)) {
    const { data, error } = await supabase
      .from('provider_services')
      .update(payload)
      .eq('id', item.uuid)
      .eq('provider_id', providerId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return { id: data.slug || data.id, uuid: data.id, ...item, name: data.name_en }
  }
  if (item.id && isUuid(item.id)) {
    const { data, error } = await supabase
      .from('provider_services')
      .update(payload)
      .eq('id', item.id)
      .eq('provider_id', providerId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return { id: data.slug || data.id, uuid: data.id, name: data.name_en, fromEgp: egp(data.price_from_amount) }
  }

  const slugBase = String(item.name || 'service')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36)
  const { data, error } = await supabase
    .from('provider_services')
    .insert({
      ...payload,
      slug: `${slugBase || 'service'}-${Date.now().toString(36).slice(-4)}`,
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return {
    id: data.slug || data.id,
    uuid: data.id,
    name: data.name_en,
    fromEgp: egp(data.price_from_amount),
    duration: data.duration_label || '',
  }
}

export async function deleteService(idOrSlug, groupId, itemId) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  let q = supabase
    .from('provider_services')
    .update({ deleted_at: new Date().toISOString() })
    .eq('provider_id', providerId)
  if (isUuid(itemId)) q = q.eq('id', itemId)
  else q = q.eq('slug', itemId)
  const { error } = await q
  if (error) throw new Error(error.message)
  return true
}

export async function listTeam(idOrSlug) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('provider_members')
    .select('id, profile_id, member_role, display_name, title_en, title_ar, photo_url')
    .eq('provider_id', providerId)
    .is('deleted_at', null)
  if (error) throw new Error(error.message)
  const ids = (data || []).map((m) => m.profile_id)
  const { data: pubs } = await supabase
    .from('profiles_public_v')
    .select('id, display_name, first_name, avatar_url')
    .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
  const byId = new Map((pubs || []).map((p) => [p.id, p]))
  return (data || []).map((m) => {
    const pub = byId.get(m.profile_id)
    const roleLabel =
      m.member_role === 'owner'
        ? 'Owner'
        : m.member_role === 'manager'
          ? 'Manager'
          : m.member_role === 'vet'
            ? 'Vet'
            : 'Staff'
    return {
      id: m.id,
      profileId: m.profile_id,
      name: m.display_name || pub?.display_name || pub?.first_name || 'Member',
      role: m.title_en || roleLabel,
      panelRole: roleLabel,
      experience: '',
      certifications: '',
      photo: m.photo_url || pub?.avatar_url || '/photos/avatar.jpg',
      memberRole: m.member_role,
      live: true,
    }
  })
}

export async function addTeamMember(idOrSlug, profileId, role = 'staff', extras = {}) {
  const { providerId, role: myRole } = await assertProviderMember(idOrSlug)
  if (!['owner', 'manager'].includes(myRole)) throw new Error('owner_manager_only')
  const supabase = getSupabase()
  const memberRole =
    role === 'Owner' || role === 'owner'
      ? 'owner'
      : role === 'Manager' || role === 'manager'
        ? 'manager'
        : role === 'Vet' || role === 'vet'
          ? 'vet'
          : 'staff'
  if (memberRole === 'vet' && myRole !== 'owner') {
    throw new Error('only_owner_can_add_vet')
  }
  const { data, error } = await supabase
    .from('provider_members')
    .insert({
      provider_id: providerId,
      profile_id: profileId,
      member_role: memberRole,
      display_name: extras.name || null,
      title_en: extras.title || extras.role || null,
      photo_url: extras.photo || null,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function removeTeamMember(idOrSlug, memberRowId) {
  const { providerId, role: myRole } = await assertProviderMember(idOrSlug)
  if (!['owner', 'manager'].includes(myRole)) throw new Error('owner_manager_only')
  const supabase = getSupabase()
  const { error } = await supabase
    .from('provider_members')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', memberRowId)
    .eq('provider_id', providerId)
  if (error) throw new Error(error.message)
  return true
}

export async function listProviderReviews(idOrSlug) {
  const provider = await getMyProvider(idOrSlug)
  const rows = await listReviewsFor('provider', provider.uuid)
  return rows.map((r) => ({
    ...r,
    author: r.name,
    providerId: idOrSlug,
  }))
}

export async function replyProviderReview(reviewId, text) {
  return replyToReview(reviewId, text)
}

export async function listAdoptionPets(idOrSlug) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('adoption_pets')
    .select('*')
    .eq('provider_id', providerId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((p) => ({
    id: p.id,
    name: p.name,
    species: p.species === 'cat' ? 'Cat' : p.species === 'dog' ? 'Dog' : p.species,
    breed: p.breed_other || '',
    age: p.age_label || '',
    sex: p.gender === 'female' ? 'Female' : p.gender === 'male' ? 'Male' : 'Unknown',
    gender: p.gender === 'female' ? 'Female' : p.gender === 'male' ? 'Male' : 'Unknown',
    photo: p.photo_url || '/photos/buddy.jpg',
    photos: Array.isArray(p.gallery_urls) && p.gallery_urls.length ? p.gallery_urls : [p.photo_url].filter(Boolean),
    vaccinated: Boolean(p.is_vaccinated),
    description: p.description_en || '',
    requirements: Array.isArray(p.requirements) ? p.requirements : [],
    status: p.status,
    live: true,
  }))
}

export async function upsertAdoptionPet(idOrSlug, pet = {}) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const species = String(pet.species || 'dog').toLowerCase().includes('cat') ? 'cat' : 'dog'
  const gender = String(pet.gender || pet.sex || '').toLowerCase().startsWith('f')
    ? 'female'
    : String(pet.gender || pet.sex || '').toLowerCase().startsWith('m')
      ? 'male'
      : 'unknown'
  const payload = {
    provider_id: providerId,
    name: String(pet.name || '').trim() || 'Pet',
    species,
    breed_other: pet.breed || null,
    gender,
    age_label: pet.age || null,
    photo_url: pet.photo || pet.photos?.[0] || null,
    gallery_urls: pet.photos || [],
    description_en: pet.description || null,
    requirements: Array.isArray(pet.requirements) ? pet.requirements : [],
    is_vaccinated: Boolean(pet.vaccinated),
    status: pet.status || 'available',
  }
  if (pet.id && isUuid(pet.id)) {
    const { data, error } = await supabase
      .from('adoption_pets')
      .update(payload)
      .eq('id', pet.id)
      .eq('provider_id', providerId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return { ...pet, id: data.id, live: true }
  }
  const { data, error } = await supabase.from('adoption_pets').insert(payload).select('*').single()
  if (error) throw new Error(error.message)
  return { ...pet, id: data.id, live: true }
}

export async function listAdoptionApplications(idOrSlug) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('adoption_applications')
    .select('*, adoption_pets(name)')
    .eq('provider_id', providerId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data || []).map((a) => ({
    id: a.id,
    petId: a.adoption_pet_id,
    petName: a.adoption_pets?.name || '',
    applicant: a.applicant_name || '',
    phone: a.phone || '',
    answers: a.answers || a.note || '',
    status: a.status === 'reviewing' ? 'contacted' : a.status,
    at: a.created_at ? new Date(a.created_at).getTime() : Date.now(),
    live: true,
  }))
}

export async function decideAdoptionApplication(applicationId, status, reason = null) {
  await requireUserId()
  const supabase = getSupabase()
  const dbStatus =
    status === 'contacted'
      ? 'reviewing'
      : status === 'declined'
        ? 'rejected'
        : status
  if (dbStatus === 'approved' || dbStatus === 'rejected') {
    const { data, error } = await supabase.rpc('decide_adoption_application', {
      p_application_id: applicationId,
      p_status: dbStatus,
      p_reason: reason,
    })
    if (error) throw new Error(error.message)
    return data
  }
  const { data, error } = await supabase
    .from('adoption_applications')
    .update({ status: dbStatus })
    .eq('id', applicationId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function getVerificationApplication() {
  const uid = await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('verification_applications')
    .select('id, kind, subtype, business_name, status, reject_reason, payload, created_at')
    .eq('applicant_id', uid)
    .eq('kind', 'provider')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  const { data: docs } = await supabase
    .from('verification_documents')
    .select('id, doc_type, file_url, file_name, created_at')
    .eq('application_id', data.id)
    .is('deleted_at', null)
  return {
    ...data,
    documents: docs || [],
    live: true,
  }
}

export async function uploadVerificationDoc(applicationId, { fileUrl, fileName, docType = 'other' }) {
  await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('verification_documents')
    .insert({
      application_id: applicationId,
      doc_type: docType,
      file_url: fileUrl,
      file_name: fileName || 'document',
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function verifyMedicalRecord(recordId, expectedUpdatedAt) {
  await requireUserId()
  if (!expectedUpdatedAt) throw new Error('expected_updated_at_required')
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('verify_medical_record', {
    p_record_id: recordId,
    p_expected_updated_at: expectedUpdatedAt,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function rejectMedicalRecord(recordId, reason = null) {
  await requireUserId()
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('reject_record_verification', {
    p_record_id: recordId,
    p_reason: reason || null,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function listVerificationRequests(idOrSlug) {
  const { providerId } = await assertProviderMember(idOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('list_provider_verification_requests', {
    p_provider_id: providerId,
  })
  if (error) throw new Error(error.message)
  const HISTORY_TYPE_LABEL = {
    vaccination: 'Vaccination',
    check_up: 'Check-up',
    surgery: 'Surgery',
    medication: 'Medication',
    other: 'Other',
  }
  return (data || []).map((row) => ({
    id: row.id,
    petId: row.pet_id,
    petName: row.pet_name || 'Pet',
    type: HISTORY_TYPE_LABEL[row.record_type] || 'Other',
    date: row.occurred_on || null,
    vet: row.vet_name || '',
    note: row.note_en || row.note_ar || '',
    requestedAt: row.verification_requested_at || row.created_at,
    updatedAt: row.updated_at,
  }))
}
