/**
 * Staff-only. Sets / clears auth.users banned_until via Auth Admin API.
 * Only bans when profiles.suspended_at is set; only unbans when it is null
 * (suspend_user / restore_user + audit log remain the gate).
 */
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { requireStaff, supabaseAdmin } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return errorResponse('method not allowed', 405)
  }

  const staff = await requireStaff(req)
  if ('error' in staff) return errorResponse(staff.error, staff.status)

  let body: { userId?: string; banned?: boolean; until?: string | null }
  try {
    body = await req.json()
  } catch {
    return errorResponse('invalid json')
  }

  const userId = String(body.userId || '')
  if (!userId) return errorResponse('userId required')

  if (userId === staff.userId) {
    return errorResponse('cannot ban yourself', 403)
  }

  const banned = body.banned === true
  const admin = supabaseAdmin()

  const { data: profile, error: profileErr } = await admin
    .from('profiles')
    .select('id, role, suspended_at')
    .eq('id', userId)
    .is('deleted_at', null)
    .maybeSingle()

  if (profileErr) return errorResponse(profileErr.message, 500)
  if (!profile) return errorResponse('profile not found', 404)

  if (profile.role === 'admin' && staff.role !== 'admin') {
    return errorResponse('moderators cannot ban admin accounts', 403)
  }

  if (banned) {
    if (!profile.suspended_at) {
      return errorResponse('target is not suspended; call suspend_user first', 400)
    }
  } else if (profile.suspended_at) {
    return errorResponse('target is still suspended; call restore_user first', 400)
  }

  const { data, error } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: banned ? '876000h' : 'none',
  })
  if (error) return errorResponse(error.message, 400)

  return jsonResponse({
    ok: true,
    userId,
    banned,
    until: banned ? body.until || null : null,
    email: data.user?.email || null,
  })
})
