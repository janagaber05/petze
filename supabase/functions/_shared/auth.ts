import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

export function supabaseAdmin() {
  const url = Deno.env.get('SUPABASE_URL')!
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function supabaseUser(authHeader: string | null) {
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  return createClient(url, anon, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Verify JWT and require is_active_user(). Returns user id. */
export async function requireActiveUser(req: Request) {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: 'not authenticated', status: 401 as const }
  }
  const sb = supabaseUser(authHeader)
  const { data: userData, error: userErr } = await sb.auth.getUser()
  if (userErr || !userData?.user) {
    return { error: 'not authenticated', status: 401 as const }
  }
  const { data: active, error: activeErr } = await sb.rpc('is_active_user')
  if (activeErr) {
    return { error: activeErr.message, status: 500 as const }
  }
  if (active !== true) {
    return { error: 'account suspended', status: 403 as const }
  }
  return { userId: userData.user.id, sb, authHeader }
}

/** Verify JWT and require staff (admin|moderator). */
export async function requireStaff(req: Request) {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: 'not authenticated', status: 401 as const }
  }
  const sb = supabaseUser(authHeader)
  const { data: userData, error: userErr } = await sb.auth.getUser()
  if (userErr || !userData?.user) {
    return { error: 'not authenticated', status: 401 as const }
  }
  const { data: profile, error } = await sb
    .from('profiles')
    .select('id, role')
    .eq('id', userData.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) return { error: error.message, status: 500 as const }
  if (!profile || !['admin', 'moderator'].includes(profile.role)) {
    return { error: 'staff only', status: 403 as const }
  }
  return { userId: userData.user.id, role: profile.role as string, sb }
}
