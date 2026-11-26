/**
 * Sole Supabase client factory for the Petze SPA.
 * Screens and data modules must NOT import @supabase/supabase-js —
 * they go through /src/services/* (or keep mocks when VITE_USE_MOCK=true).
 */
import { createClient } from '@supabase/supabase-js'
import { getSupabaseAnonKey, getSupabaseUrl, hasSupabaseConfig, isMockMode } from './env.js'

/** @type {import('@supabase/supabase-js').SupabaseClient | null} */
let client = null

/**
 * Returns the shared browser Supabase client (anon key only).
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function getSupabase() {
  if (client) return client

  if (!hasSupabaseConfig()) {
    throw new Error(
      '[petze] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. ' +
        'Copy .env.example → .env, or keep VITE_USE_MOCK=true for the demo.',
    )
  }

  if (isMockMode()) {
    console.warn(
      '[petze] Supabase client created while VITE_USE_MOCK=true. ' +
        'Data modules should still prefer mocks until you set VITE_USE_MOCK=false.',
    )
  }

  client = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'petze.supabase.auth',
    },
  })

  return client
}

/** Reset the singleton (tests / logout edge cases). */
export function resetSupabaseClient() {
  client = null
}
