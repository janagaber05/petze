/**
 * Pet Profile Hub service (wired in Phase 4).
 * Maps DB rows → UI shapes expected by src/data/pets.js consumers.
 */
import { getSupabase } from '../lib/supabase.js'

/**
 * @typedef {object} PetSummary
 * @property {string} id
 * @property {string} name
 * @property {string} [species]
 * @property {string} [breed]
 * @property {string} [photo]
 */

/**
 * List pets for the signed-in owner (cursor pagination).
 * @param {{ cursor?: string | null, limit?: number }} [opts]
 * @returns {Promise<{ items: PetSummary[], nextCursor: string | null }>}
 */
export async function listPets({ cursor = null, limit = 20 } = {}) {
  const supabase = getSupabase()
  let query = supabase
    .from('pets')
    .select('id, name_en, name_ar, species, breed, photo_url, created_at')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (cursor) {
    query = query.lt('created_at', cursor)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  const items = (data || []).map((row) => ({
    id: row.id,
    name: row.name_en || row.name_ar || '',
    species: row.species,
    breed: row.breed,
    photo: row.photo_url,
  }))

  const nextCursor = data?.length === limit ? data[data.length - 1].created_at : null
  return { items, nextCursor }
}

/**
 * @param {string} id
 * @returns {Promise<object | null>}
 */
export async function getPetById(id) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('pets')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data
}
