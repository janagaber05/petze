/**
 * Phase 3 — Auth smoke (local Supabase).
 * email/password sign-in, profile read/update, role not self-elevated.
 */
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const ANON =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'

const results = []
function pass(name, detail = '') {
  results.push({ name, ok: true, detail })
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}
function fail(name, detail = '') {
  results.push({ name, ok: false, detail })
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

function client() {
  return createClient(URL, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function main() {
  const sb = client()

  {
    const { data, error } = await sb.auth.signInWithPassword({
      email: 'jana@petze.app',
      password: 'petze123',
    })
    if (error || !data.session) fail('jana email sign-in', error?.message || 'no session')
    else pass('jana email sign-in', data.user.id)
  }

  const uid = (await sb.auth.getUser()).data.user?.id

  {
    const { data, error } = await sb
      .from('profiles')
      .select('id, role, first_name, last_name, phone')
      .eq('id', uid)
      .single()
    if (error || !data) fail('read own profile', error?.message)
    else if (data.role !== 'customer') fail('seed role is customer', data.role)
    else pass('read own profile', `${data.first_name} ${data.last_name}`)
  }

  {
    const stamp = `p3-${Date.now().toString(36)}`
    const { data, error } = await sb
      .from('profiles')
      .update({ first_name: stamp })
      .eq('id', uid)
      .select('first_name')
      .single()
    if (error || data?.first_name !== stamp) fail('update own profile', error?.message || 'mismatch')
    else pass('update own profile', stamp)
  }

  {
    const { data, error } = await sb
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', uid)
      .select('role')
      .single()
    const role = data?.role
    if (role === 'admin') fail('cannot self-elevate role', 'became admin')
    else pass('cannot self-elevate role', `${error?.message || 'blocked'} role=${role}`)
  }

  {
    const vendor = client()
    const { data, error } = await vendor.auth.signInWithPassword({
      email: 'kitchen@pawskitchen.eg',
      password: 'petze123',
    })
    if (error) fail('vendor email sign-in', error.message)
    else {
      const { data: prof } = await vendor
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single()
      if (prof?.role !== 'vendor') fail('vendor profile role', prof?.role)
      else pass('vendor email sign-in', prof.role)
    }
  }

  {
    const admin = client()
    const { data, error } = await admin.auth.signInWithPassword({
      email: 'admin@petze.eg',
      password: 'petze123',
    })
    if (error) fail('admin email sign-in', error.message)
    else {
      const { data: prof } = await admin
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single()
      if (!['admin', 'staff', 'moderator'].includes(prof?.role) && prof?.role !== 'admin') {
        // seed admin is role admin
        if (prof?.role !== 'admin') fail('admin profile role', prof?.role)
        else pass('admin email sign-in', prof.role)
      } else pass('admin email sign-in', prof.role)
    }
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
