/**
 * Client-safe env helpers. Never put service_role or R2 secrets here.
 */

function readFlag(value, fallback = false) {
  if (value == null || value === '') return fallback
  const v = String(value).trim().toLowerCase()
  return v === '1' || v === 'true' || v === 'yes' || v === 'on'
}

/** When true, data modules keep using localStorage / mock seeds. */
export function isMockMode() {
  // Default ON so the demo keeps working until a project is linked.
  if (import.meta.env.VITE_USE_MOCK == null || import.meta.env.VITE_USE_MOCK === '') {
    return true
  }
  return readFlag(import.meta.env.VITE_USE_MOCK, true)
}

export function getSupabaseUrl() {
  return String(import.meta.env.VITE_SUPABASE_URL || '').trim()
}

export function getSupabaseAnonKey() {
  return String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
}

/** True when URL + anon key are present (backend can be used). */
export function hasSupabaseConfig() {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey())
}

/**
 * Live backend mode: mock flag off AND credentials present.
 * Prefer this in data modules when choosing mock vs service.
 */
export function useLiveBackend() {
  return !isMockMode() && hasSupabaseConfig()
}
