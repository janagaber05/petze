/**
 * Phase 4a — Pet Profile Hub (live Supabase).
 * Maps DB rows → UI shapes expected by src/data/pets.js consumers.
 */
import { getSupabase } from '../lib/supabase.js'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const HISTORY_TYPE_LABEL = {
  vaccination: 'Vaccination',
  check_up: 'Check-up',
  surgery: 'Surgery',
  illness: 'Illness',
  other: 'Other',
}

const HISTORY_TYPE_DB = {
  Vaccination: 'vaccination',
  'Check-up': 'check_up',
  'Vet visit': 'check_up',
  Emergency: 'illness',
  Surgery: 'surgery',
  'Follow-up': 'check_up',
  Medication: 'other',
  Other: 'other',
}

/** @param {string | Date | null | undefined} value */
export function formatPetDate(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T12:00:00`)
  if (Number.isNaN(date.getTime())) return String(value)
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`
}

/** @param {string} display e.g. "12 Mar 2024" or ISO */
export function parsePetDateInput(display) {
  if (!display) return null
  const raw = String(display).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return null
  const m = String(parsed.getMonth() + 1).padStart(2, '0')
  const d = String(parsed.getDate()).padStart(2, '0')
  return `${parsed.getFullYear()}-${m}-${d}`
}

/** @param {number | null | undefined} grams */
export function formatWeightKg(grams) {
  if (grams == null || !Number.isFinite(Number(grams))) return ''
  const kg = Number(grams) / 1000
  const rounded = Math.round(kg * 10) / 10
  return `${rounded % 1 === 0 ? String(rounded) : rounded.toFixed(1)} kg`
}

/** @param {string | number} kg */
export function kgToGrams(kg) {
  const n = Number(String(kg).replace(/[^\d.]/g, ''))
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 1000)
}

function formatMicrochip(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim()
}

function ageMonthsFromBirth(birthDate) {
  if (!birthDate) return 0
  const birth = new Date(`${String(birthDate).slice(0, 10)}T12:00:00`)
  if (Number.isNaN(birth.getTime())) return 0
  const now = new Date()
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth())
  if (now.getDate() < birth.getDate()) months -= 1
  return Math.max(0, months)
}

function titleCaseGender(gender) {
  const g = String(gender || '').toLowerCase()
  if (g === 'female') return 'Female'
  if (g === 'male') return 'Male'
  return 'Unknown'
}

function speciesLabel(species) {
  const s = String(species || 'dog').toLowerCase()
  if (s === 'cat') return 'Cat'
  if (s === 'bird') return 'Bird'
  if (s === 'other') return 'Other'
  return 'Dog'
}

function breedName(row, locale = 'en') {
  const breed = row?.breeds || row?.breed
  if (breed) {
    if (locale === 'ar' && breed.name_ar) return breed.name_ar
    return breed.name_en || breed.name_ar || ''
  }
  return row?.breed_other || ''
}

function mapVaccination(row, locale = 'en') {
  const status = row.status || 'due'
  const dateRaw =
    status === 'done' ? row.administered_on || row.due_on : row.due_on || row.administered_on
  return {
    id: row.id,
    name: locale === 'ar' && row.name_ar ? row.name_ar : row.name_en,
    date: formatPetDate(dateRaw),
    status,
    vet: row.vet_name || '',
    notes: row.notes || '',
    administeredOn: row.administered_on || null,
    dueOn: row.due_on || null,
  }
}

function mapWeightPoint(row) {
  const date = new Date(`${row.recorded_on}T12:00:00`)
  return {
    id: row.id,
    month: MONTHS_SHORT[date.getMonth()] || '',
    kg: Math.round((row.weight_grams / 1000) * 10) / 10,
    recordedOn: row.recorded_on,
    note: row.note || '',
  }
}

function mapHistory(row, locale = 'en') {
  return {
    id: row.id,
    date: formatPetDate(row.occurred_on),
    type: HISTORY_TYPE_LABEL[row.record_type] || 'Other',
    vet: row.vet_name || '',
    verified: Boolean(row.is_verified),
    requestedProviderId: row.requested_provider_id || null,
    rejectReason: row.verification_reject_reason || null,
    note: locale === 'ar' && row.note_ar ? row.note_ar : row.note_en || '',
  }
}

function mapDocument(row, locale = 'en') {
  return {
    id: row.id,
    title: locale === 'ar' && row.title_ar ? row.title_ar : row.title_en,
    date: formatPetDate(row.issued_on),
    type: row.doc_type === 'image' ? 'image' : row.doc_type === 'other' ? 'other' : 'pdf',
    preview: row.preview_url || row.file_url || '',
    fileUrl: row.file_url || '',
  }
}

function pickNextUp(vaccinations, locale = 'en') {
  const pending = (vaccinations || []).filter((v) => v.status === 'due' || v.status === 'overdue')
  if (!pending.length) return null
  pending.sort((a, b) => String(a.dueOn || '').localeCompare(String(b.dueOn || '')))
  const v = pending[0]
  const dateMs = v.dueOn ? new Date(`${v.dueOn}T12:00:00`).getTime() : Date.now()
  return {
    title: v.name,
    titleAr: v.name,
    dateMs,
    doctor: v.vet || '',
    doctorAr: v.vet || '',
    meta: [formatPetDate(v.dueOn), v.vet].filter(Boolean).join(' · '),
    locale,
  }
}

/**
 * Full UI pet shape (matches mock pets.js objects).
 * `id` is uuid; `slug` used for routes when present.
 */
export function mapPetToUi(row, extras = {}, locale = 'en') {
  const weightRows = [...(extras.weights || [])].sort((a, b) =>
    String(a.recorded_on).localeCompare(String(b.recorded_on)),
  )
  const weights = weightRows.map(mapWeightPoint)
  const vaccinations = (extras.vaccinations || []).map((v) => mapVaccination(v, locale))
  const latestGrams = weightRows.length ? weightRows[weightRows.length - 1].weight_grams : null
  const allergies = (extras.allergies || []).map((a) =>
    locale === 'ar' && a.name_ar ? a.name_ar : a.name_en,
  )
  const conditions = (extras.conditions || []).map((c) =>
    locale === 'ar' && c.name_ar ? c.name_ar : c.name_en,
  )

  return {
    id: row.id,
    slug: row.slug || null,
    name: row.name,
    breed: breedName(row, locale),
    breedId: row.breed_id || null,
    species: speciesLabel(row.species),
    speciesKey: row.species || 'dog',
    gender: titleCaseGender(row.gender),
    ageMonths: ageMonthsFromBirth(row.birth_date),
    weight: formatWeightKg(latestGrams),
    microchip: Boolean(row.has_microchip),
    microchipNo: formatMicrochip(row.microchip_number),
    birthday: formatPetDate(row.birth_date),
    birthDate: row.birth_date || null,
    color: row.color || '',
    neutered: Boolean(row.is_neutered),
    photo: row.photo_url || row.avatar_url || '',
    avatar: row.avatar_url || row.photo_url || '',
    bio: locale === 'ar' && row.bio_ar ? row.bio_ar : row.bio_en || '',
    personality: row.personality || [],
    allergies,
    conditions,
    nextUp: pickNextUp(vaccinations, locale),
    vaccinations,
    weights,
    history: (extras.history || []).map((h) => mapHistory(h, locale)),
    documents: (extras.documents || []).map((d) => mapDocument(d, locale)),
    allergyRows: extras.allergies || [],
    conditionRows: extras.conditions || [],
  }
}

export function mapPetSummary(row, extras = {}, locale = 'en') {
  const vaccinations = extras.vaccinations || []
  const latestGrams = extras.latestWeightGrams
  const weightKg = latestGrams != null ? Math.round((latestGrams / 1000) * 10) / 10 : 0
  return {
    id: row.id,
    slug: row.slug || null,
    name: row.name,
    breed: breedName(row, locale),
    ageMonths: ageMonthsFromBirth(row.birth_date),
    photo: row.avatar_url || row.photo_url || '',
    species: speciesLabel(row.species),
    weightKg,
    vaccinesOk:
      vaccinations.length > 0 && vaccinations.every((v) => (v.status || 'due') === 'done'),
  }
}

/** Route helper: prefer slug for seed/mock parity. */
export function petPathId(pet) {
  if (!pet) return ''
  return pet.slug || pet.id
}

async function requireUserId() {
  const supabase = getSupabase()
  // Local session only — avoids a network round-trip; RLS still enforces ownership.
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.user) throw new Error('not authenticated')
  return data.session.user.id
}

const PET_SELECT = `
  id, owner_id, slug, name, species, breed_id, breed_other, gender, birth_date, color,
  is_neutered, has_microchip, microchip_number, photo_url, avatar_url, bio_en, bio_ar,
  personality, city_id, created_at,
  breeds ( id, slug, name_en, name_ar, species )
`

/**
 * @param {{ locale?: string }} [opts]
 */
export async function listMyPets({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()

  const { data, error } = await supabase
    .from('pets')
    .select(PET_SELECT)
    .eq('owner_id', ownerId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })

  if (error) throw new Error(error.message)
  const rows = data || []
  if (!rows.length) return []

  const ids = rows.map((r) => r.id)
  const [{ data: weights }, { data: vax }] = await Promise.all([
    supabase
      .from('pet_weights')
      .select('id, pet_id, recorded_on, weight_grams')
      .in('pet_id', ids)
      .is('deleted_at', null)
      .order('recorded_on', { ascending: false }),
    supabase
      .from('pet_vaccinations_v')
      .select('id, pet_id, status')
      .in('pet_id', ids)
      .is('deleted_at', null),
  ])

  const latestByPet = {}
  for (const w of weights || []) {
    if (!latestByPet[w.pet_id]) latestByPet[w.pet_id] = w.weight_grams
  }
  const vaxByPet = {}
  for (const v of vax || []) {
    if (!vaxByPet[v.pet_id]) vaxByPet[v.pet_id] = []
    vaxByPet[v.pet_id].push(v)
  }

  return rows.map((row) =>
    mapPetSummary(
      row,
      { latestWeightGrams: latestByPet[row.id], vaccinations: vaxByPet[row.id] || [] },
      locale,
    ),
  )
}

/**
 * Resolve by uuid or slug.
 * @param {string} idOrSlug
 * @param {{ locale?: string }} [opts]
 */
export async function getPet(idOrSlug, { locale = 'en' } = {}) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const key = String(idOrSlug || '').trim()
  if (!key) return null

  // Accept any 8-4-4-4-12 hex UUID (seed ids are deterministic, not RFC versioned).
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)

  let query = supabase
    .from('pets')
    .select(PET_SELECT)
    .eq('owner_id', ownerId)
    .is('deleted_at', null)

  query = isUuid ? query.eq('id', key) : query.eq('slug', key)

  const { data: row, error } = await query.maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) return null

  const petId = row.id
  const [vax, weights, history, documents, allergies, conditions] = await Promise.all([
    supabase
      .from('pet_vaccinations_v')
      .select(
        'id, pet_id, name_en, name_ar, administered_on, due_on, vet_name, notes, status, deleted_at',
      )
      .eq('pet_id', petId)
      .is('deleted_at', null)
      .order('due_on', { ascending: true }),
    supabase
      .from('pet_weights')
      .select('id, pet_id, recorded_on, weight_grams, note')
      .eq('pet_id', petId)
      .is('deleted_at', null)
      .order('recorded_on', { ascending: true }),
    supabase
      .from('pet_medical_history')
      .select(
        'id, pet_id, record_type, occurred_on, vet_name, note_en, note_ar, is_verified, requested_provider_id, verification_reject_reason',
      )
      .eq('pet_id', petId)
      .is('deleted_at', null)
      .order('occurred_on', { ascending: false }),
    supabase
      .from('pet_documents')
      .select('id, pet_id, title_en, title_ar, doc_type, file_url, preview_url, issued_on')
      .eq('pet_id', petId)
      .is('deleted_at', null)
      .order('issued_on', { ascending: false }),
    supabase
      .from('pet_allergies')
      .select('id, pet_id, name_en, name_ar')
      .eq('pet_id', petId)
      .is('deleted_at', null),
    supabase
      .from('pet_conditions')
      .select('id, pet_id, name_en, name_ar')
      .eq('pet_id', petId)
      .is('deleted_at', null),
  ])

  for (const res of [vax, weights, history, documents, allergies, conditions]) {
    if (res.error) throw new Error(res.error.message)
  }

  return mapPetToUi(
    row,
    {
      vaccinations: vax.data || [],
      weights: weights.data || [],
      history: history.data || [],
      documents: documents.data || [],
      allergies: allergies.data || [],
      conditions: conditions.data || [],
    },
    locale,
  )
}

async function findBreedIdByName(name, species = 'dog') {
  if (!name) return null
  const supabase = getSupabase()
  const q = String(name).trim()
  const { data } = await supabase
    .from('breeds')
    .select('id, name_en, name_ar, slug')
    .eq('species', species)
    .is('deleted_at', null)
  const match = (data || []).find(
    (b) =>
      b.name_en.toLowerCase() === q.toLowerCase() ||
      (b.name_ar && b.name_ar === q) ||
      b.slug === q.toLowerCase().replace(/\s+/g, '-'),
  )
  return match?.id || null
}

/**
 * @param {object} input UI / form fields
 */
export async function createPet(input) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const rawSpecies = String(input.speciesKey || input.species || 'dog').toLowerCase()
  const speciesKey = ['dog', 'cat', 'bird', 'other'].includes(rawSpecies)
    ? rawSpecies
    : 'dog'

  const breedId = input.breedId || (await findBreedIdByName(input.breed, speciesKey))
  const slugBase = String(input.slug || input.name || 'pet')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)

  const row = {
    owner_id: ownerId,
    slug: slugBase || null,
    name: String(input.name || '').trim(),
    species: speciesKey,
    breed_id: breedId,
    breed_other: breedId ? null : input.breed || null,
    gender: String(input.gender || 'unknown').toLowerCase(),
    birth_date: parsePetDateInput(input.birthday || input.birthDate),
    color: input.color || null,
    is_neutered: Boolean(input.neutered),
    has_microchip: Boolean(input.microchip),
    microchip_number: String(input.microchipNo || '').replace(/\D/g, '') || null,
    photo_url: input.photo || null,
    avatar_url: input.avatar || input.photo || null,
    bio_en: input.bio || null,
    personality: input.personality || [],
  }

  const { data, error } = await supabase.from('pets').insert(row).select(PET_SELECT).single()
  if (error) throw new Error(error.message)

  const grams = kgToGrams(input.weight)
  if (grams) {
    await supabase.from('pet_weights').insert({
      pet_id: data.id,
      recorded_on: new Date().toISOString().slice(0, 10),
      weight_grams: grams,
    })
  }

  if (Array.isArray(input.allergies) && input.allergies.length) {
    const allergyRows = input.allergies
      .filter((a) => a && a !== 'None')
      .map((name) => ({ pet_id: data.id, name_en: name }))
    if (allergyRows.length) await supabase.from('pet_allergies').insert(allergyRows)
  }

  return getPet(data.id)
}

/**
 * @param {string} idOrSlug
 * @param {object} patch
 */
export async function updatePet(idOrSlug, patch) {
  const current = await getPet(idOrSlug)
  if (!current) throw new Error('pet_not_found')
  const supabase = getSupabase()

  const speciesKey = patch.speciesKey
    ? String(patch.speciesKey).toLowerCase()
    : current.speciesKey
  const breedId =
    patch.breedId !== undefined
      ? patch.breedId
      : patch.breed
        ? await findBreedIdByName(patch.breed, speciesKey)
        : current.breedId

  const body = {}
  if (patch.name !== undefined) body.name = String(patch.name).trim()
  if (patch.speciesKey !== undefined) body.species = speciesKey
  if (patch.breed !== undefined || patch.breedId !== undefined) {
    body.breed_id = breedId
    body.breed_other = breedId ? null : patch.breed || null
  }
  if (patch.gender !== undefined) body.gender = String(patch.gender).toLowerCase()
  if (patch.birthday !== undefined || patch.birthDate !== undefined) {
    body.birth_date = parsePetDateInput(patch.birthday || patch.birthDate)
  }
  if (patch.color !== undefined) body.color = patch.color || null
  if (patch.neutered !== undefined) body.is_neutered = Boolean(patch.neutered)
  if (patch.microchip !== undefined) body.has_microchip = Boolean(patch.microchip)
  if (patch.microchipNo !== undefined) {
    body.microchip_number = String(patch.microchipNo || '').replace(/\D/g, '') || null
  }
  if (patch.photo !== undefined) body.photo_url = patch.photo || null
  if (patch.avatar !== undefined || patch.photo !== undefined) {
    body.avatar_url = patch.avatar || patch.photo || null
  }
  if (patch.bio !== undefined) body.bio_en = patch.bio || null
  if (patch.personality !== undefined) body.personality = patch.personality || []

  const { error } = await supabase.from('pets').update(body).eq('id', current.id)
  if (error) throw new Error(error.message)

  const grams = kgToGrams(patch.weight)
  if (grams != null && String(patch.weight || '').trim()) {
    const today = new Date().toISOString().slice(0, 10)
    const { data: existing } = await supabase
      .from('pet_weights')
      .select('id')
      .eq('pet_id', current.id)
      .eq('recorded_on', today)
      .is('deleted_at', null)
      .maybeSingle()
    if (existing?.id) {
      await supabase.from('pet_weights').update({ weight_grams: grams }).eq('id', existing.id)
    } else {
      await supabase.from('pet_weights').insert({
        pet_id: current.id,
        recorded_on: today,
        weight_grams: grams,
      })
    }
  }

  return getPet(current.id)
}

/** Soft-delete pet */
export async function deletePet(idOrSlug) {
  const current = await getPet(idOrSlug)
  if (!current) throw new Error('pet_not_found')
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pets')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', current.id)
  if (error) throw new Error(error.message)
  return { ok: true, id: current.id }
}

async function resolvePetId(petIdOrSlug) {
  const pet = await getPet(petIdOrSlug)
  if (!pet) throw new Error('pet_not_found')
  return pet.id
}

export async function addVaccination(petIdOrSlug, input) {
  const petId = await resolvePetId(petIdOrSlug)
  const supabase = getSupabase()
  const row = {
    pet_id: petId,
    name_en: input.name || input.vaccine || 'Vaccine',
    name_ar: input.nameAr || null,
    administered_on: parsePetDateInput(input.administeredOn || input.date) || null,
    due_on: parsePetDateInput(input.dueOn || input.nextDue) || null,
    vet_name: input.vet || null,
    notes: input.notes || null,
  }
  if (!row.administered_on && !row.due_on) {
    row.administered_on = new Date().toISOString().slice(0, 10)
  }
  const { data, error } = await supabase.from('pet_vaccinations').insert(row).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateVaccination(id, patch) {
  const supabase = getSupabase()
  const body = {}
  if (patch.name !== undefined) body.name_en = patch.name
  if (patch.administeredOn !== undefined || patch.date !== undefined) {
    body.administered_on = parsePetDateInput(patch.administeredOn || patch.date)
  }
  if (patch.dueOn !== undefined || patch.nextDue !== undefined) {
    body.due_on = parsePetDateInput(patch.dueOn || patch.nextDue)
  }
  if (patch.vet !== undefined) body.vet_name = patch.vet
  if (patch.notes !== undefined) body.notes = patch.notes
  const { data, error } = await supabase
    .from('pet_vaccinations')
    .update(body)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteVaccination(id) {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pet_vaccinations')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function addWeight(petIdOrSlug, input) {
  const petId = await resolvePetId(petIdOrSlug)
  const grams = kgToGrams(input.weight ?? input.kg)
  if (!grams) throw new Error('invalid_weight')
  const supabase = getSupabase()
  const row = {
    pet_id: petId,
    recorded_on: parsePetDateInput(input.date || input.recordedOn) || new Date().toISOString().slice(0, 10),
    weight_grams: grams,
    note: input.notes || input.note || null,
  }
  const { data, error } = await supabase.from('pet_weights').insert(row).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateWeight(id, patch) {
  const supabase = getSupabase()
  const body = {}
  if (patch.weight !== undefined || patch.kg !== undefined) {
    const grams = kgToGrams(patch.weight ?? patch.kg)
    if (!grams) throw new Error('invalid_weight')
    body.weight_grams = grams
  }
  if (patch.date !== undefined || patch.recordedOn !== undefined) {
    body.recorded_on = parsePetDateInput(patch.date || patch.recordedOn)
  }
  if (patch.notes !== undefined || patch.note !== undefined) {
    body.note = patch.notes ?? patch.note
  }
  const { data, error } = await supabase.from('pet_weights').update(body).eq('id', id).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteWeight(id) {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pet_weights')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function addMedicalHistory(petIdOrSlug, input) {
  const petId = await resolvePetId(petIdOrSlug)
  const supabase = getSupabase()
  const recordType =
    HISTORY_TYPE_DB[input.type] || HISTORY_TYPE_DB[input.visitType] || input.recordType || 'other'
  const row = {
    pet_id: petId,
    record_type: recordType,
    occurred_on: parsePetDateInput(input.date || input.occurredOn),
    vet_name: input.vet || null,
    note_en: input.notes || input.note || null,
    // is_verified / verified_by_provider_id: DB trust trigger — owners always unverified
  }
  const { data, error } = await supabase.from('pet_medical_history').insert(row).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export const VERIFIED_HISTORY_EDIT_ERROR = "Verified by vet — can't be edited"
export const PENDING_VERIFY_EDIT_ERROR =
  "Verification requested — cancel the request before editing"

export async function updateMedicalHistory(id, patch) {
  const supabase = getSupabase()
  const { data: existing, error: readErr } = await supabase
    .from('pet_medical_history')
    .select('id, is_verified, requested_provider_id')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (readErr) throw new Error(readErr.message)
  if (!existing) throw new Error('not_found')
  if (existing.is_verified) throw new Error(VERIFIED_HISTORY_EDIT_ERROR)
  if (existing.requested_provider_id) throw new Error(PENDING_VERIFY_EDIT_ERROR)

  const body = {}
  if (patch.type !== undefined) body.record_type = HISTORY_TYPE_DB[patch.type] || patch.type
  if (patch.date !== undefined || patch.occurredOn !== undefined) {
    body.occurred_on = parsePetDateInput(patch.date || patch.occurredOn)
  }
  if (patch.vet !== undefined) body.vet_name = patch.vet
  if (patch.notes !== undefined || patch.note !== undefined) {
    body.note_en = patch.notes ?? patch.note
  }
  const { data, error } = await supabase
    .from('pet_medical_history')
    .update(body)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteMedicalHistory(id) {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pet_medical_history')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function requestRecordVerification(recordId, providerId) {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('request_record_verification', {
    p_record_id: recordId,
    p_provider_id: providerId,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function cancelRecordVerification(recordId) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pet_medical_history')
    .update({
      requested_provider_id: null,
      verification_requested_at: null,
    })
    .eq('id', recordId)
    .is('deleted_at', null)
    .eq('is_verified', false)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function addDocument(petIdOrSlug, input) {
  const petId = await resolvePetId(petIdOrSlug)
  const supabase = getSupabase()
  const row = {
    pet_id: petId,
    title_en: input.title || 'Document',
    title_ar: input.titleAr || null,
    doc_type: input.type === 'image' ? 'image' : input.type === 'other' ? 'other' : 'pdf',
    file_url: input.fileUrl || input.preview || '',
    preview_url: input.preview || input.fileUrl || null,
    issued_on: parsePetDateInput(input.date || input.issuedOn),
  }
  if (!row.file_url) throw new Error('file_required')
  const { data, error } = await supabase.from('pet_documents').insert(row).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateDocument(id, patch) {
  const supabase = getSupabase()
  const body = {}
  if (patch.title !== undefined) body.title_en = patch.title
  if (patch.type !== undefined) {
    body.doc_type = patch.type === 'image' ? 'image' : patch.type === 'other' ? 'other' : 'pdf'
  }
  if (patch.fileUrl !== undefined) body.file_url = patch.fileUrl
  if (patch.preview !== undefined) body.preview_url = patch.preview
  if (patch.date !== undefined || patch.issuedOn !== undefined) {
    body.issued_on = parsePetDateInput(patch.date || patch.issuedOn)
  }
  const { data, error } = await supabase.from('pet_documents').update(body).eq('id', id).select('*').single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteDocument(id) {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pet_documents')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function addAllergy(petIdOrSlug, name) {
  const petId = await resolvePetId(petIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pet_allergies')
    .insert({ pet_id: petId, name_en: name })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateAllergy(id, name) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pet_allergies')
    .update({ name_en: name })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteAllergy(id) {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pet_allergies')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  return { ok: true }
}

export async function addCondition(petIdOrSlug, name) {
  const petId = await resolvePetId(petIdOrSlug)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pet_conditions')
    .insert({ pet_id: petId, name_en: name })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateCondition(id, name) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pet_conditions')
    .update({ name_en: name })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteCondition(id) {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('pet_conditions')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  return { ok: true }
}

/** Owner card for PetProfile (from auth profile). */
export async function getPetOwnerCard() {
  const supabase = getSupabase()
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name, first_name, last_name, phone, avatar_url, is_verified')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  const name =
    data?.display_name ||
    [data?.first_name, data?.last_name].filter(Boolean).join(' ') ||
    'Pet owner'
  const phoneDigits = String(data?.phone || '').replace(/\D/g, '')
  let phone = data?.phone || ''
  if (phoneDigits.startsWith('20') && phoneDigits.length >= 12) {
    phone = `+20 ${phoneDigits.slice(2, 5)} ${phoneDigits.slice(5, 8)} ${phoneDigits.slice(8, 12)}`
  }
  return {
    name,
    phone,
    avatar: data?.avatar_url || '/photos/avatar.jpg',
    verified: Boolean(data?.is_verified),
  }
}
