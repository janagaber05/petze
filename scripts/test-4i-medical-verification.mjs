/**
 * Phase 4i medical verification fix:
 * jana requests Paws & Claws → clinic owner verifies (ok);
 * another clinic fails; clinic staff fails.
 */
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const ANON =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const SERVICE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

function client(key = ANON) {
  return createClient(URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

const results = []
function pass(name, detail = '') {
  results.push({ name, ok: true, detail })
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}
function fail(name, detail = '') {
  results.push({ name, ok: false, detail })
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main() {
  const admin = client(SERVICE)
  const jana = client()
  const clinic = client()
  const other = client()
  const staff = client()

  {
    const { error } = await jana.auth.signInWithPassword({
      email: 'jana@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`jana login: ${error.message}`)
    pass('login jana@petze.app')
  }
  const janaUid = (await jana.auth.getUser()).data.user.id

  {
    const { error } = await clinic.auth.signInWithPassword({
      email: 'clinic@pawsandclaws.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`clinic login: ${error.message}`)
    pass('login clinic@pawsandclaws.eg')
  }

  const { data: vetPaws, error: vetErr } = await admin
    .from('service_providers')
    .select('id, slug')
    .eq('slug', 'vet-paws')
    .single()
  if (vetErr || !vetPaws) throw new Error(`vet-paws: ${vetErr?.message}`)

  const { data: pet, error: petErr } = await jana
    .from('pets')
    .select('id, name')
    .eq('owner_id', janaUid)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle()
  if (petErr || !pet) throw new Error(`jana pet: ${petErr?.message || 'missing'}`)

  const { data: record, error: insErr } = await jana
    .from('pet_medical_history')
    .insert({
      pet_id: pet.id,
      record_type: 'check_up',
      occurred_on: '2025-11-20',
      vet_name: 'Dr. Hana Karim',
      note_en: '4i verify request smoke',
      is_verified: false,
    })
    .select('id, is_verified, requested_provider_id')
    .single()
  if (insErr) throw new Error(`insert history: ${insErr.message}`)
  pass('jana creates unverified medical record', record.id)

  let pendingUpdatedAt = null
  {
    const { data, error } = await jana.rpc('request_record_verification', {
      p_record_id: record.id,
      p_provider_id: vetPaws.id,
    })
    if (error) fail('jana request → Paws & Claws', error.message)
    else if (data?.requested_provider_id !== vetPaws.id) {
      fail('jana request → Paws & Claws', JSON.stringify(data))
    } else {
      pendingUpdatedAt = data.updated_at
      pass('jana request → Paws & Claws', vetPaws.slug)
    }
  }

  // Pending request: content edit blocked; cancel (clear request) allowed
  {
    const { error } = await jana
      .from('pet_medical_history')
      .update({ note_en: 'tamper while pending' })
      .eq('id', record.id)
    if (!error) fail('owner cannot edit while pending', 'update succeeded')
    else pass('owner cannot edit while pending', error.message)
  }
  {
    const { data, error } = await jana
      .from('pet_medical_history')
      .update({
        requested_provider_id: null,
        verification_requested_at: null,
      })
      .eq('id', record.id)
      .select('id, requested_provider_id, updated_at')
      .single()
    if (error) fail('owner can cancel pending request', error.message)
    else if (data?.requested_provider_id != null) {
      fail('owner can cancel pending request', 'still set')
    } else pass('owner can cancel pending request')
  }
  // Re-request for remaining gate tests
  {
    const { data, error } = await jana.rpc('request_record_verification', {
      p_record_id: record.id,
      p_provider_id: vetPaws.id,
    })
    if (error) throw new Error(`re-request: ${error.message}`)
    pendingUpdatedAt = data.updated_at
  }

  // Other clinic owner: fresh auth user (not a vet-paws member)
  const otherEmail = `other-vet-4i-${Date.now().toString(36).slice(-5)}@petze.app`
  const otherPassword = 'petze123'
  {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: otherEmail,
      password: otherPassword,
      email_confirm: true,
      user_metadata: { first_name: 'Other', last_name: 'Clinic' },
    })
    if (error) throw new Error(`create other user: ${error.message}`)
    const otherUid = created.user.id

    // Ensure profile row exists (trigger may create it)
    await admin.from('profiles').upsert({
      id: otherUid,
      first_name: 'Other',
      last_name: 'Clinic',
      display_name: 'Other Clinic',
    })

    const otherSlug = `vet-other-4i-${Date.now().toString(36).slice(-5)}`
    const { data: otherProvider, error: otherProvErr } = await admin
      .from('service_providers')
      .insert({
        slug: otherSlug,
        owner_id: otherUid,
        provider_type: 'vet',
        name_en: 'Other Vet 4i',
        name_ar: 'عيادة أخرى',
        type_label_en: 'Vet clinic',
        is_verified: true,
        is_active: true,
        is_suspended: false,
        open_status: 'open',
      })
      .select('id')
      .single()
    if (otherProvErr) throw new Error(`other clinic create: ${otherProvErr.message}`)

    const { error: loginErr } = await other.auth.signInWithPassword({
      email: otherEmail,
      password: otherPassword,
    })
    if (loginErr) throw new Error(`other login: ${loginErr.message}`)
    pass('other clinic ready', otherSlug)

    const { error: otherVerifyErr } = await other.rpc('verify_medical_record', {
      p_record_id: record.id,
      p_expected_updated_at: pendingUpdatedAt,
    })
    if (!otherVerifyErr) fail('other clinic verify blocked', 'verify succeeded')
    else pass('other clinic verify blocked', otherVerifyErr.message)

    // Soft-delete other clinic after gate check
    await admin.from('provider_members').delete().eq('provider_id', otherProvider.id)
    await admin
      .from('service_providers')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', otherProvider.id)
  }

  // Clinic staff tries BEFORE owner verifies (still pending)
  {
    const { error } = await staff.auth.signInWithPassword({
      email: 'kitchen@pawskitchen.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`staff login: ${error.message}`)
  }
  const staffUid = (await staff.auth.getUser()).data.user.id

  {
    const { data: existing } = await admin
      .from('provider_members')
      .select('id, member_role, deleted_at')
      .eq('provider_id', vetPaws.id)
      .eq('profile_id', staffUid)
      .maybeSingle()
    if (existing?.id) {
      const { error } = await admin
        .from('provider_members')
        .update({ deleted_at: null, member_role: 'staff' })
        .eq('id', existing.id)
      if (error) throw new Error(`staff membership restore: ${error.message}`)
    } else {
      const { error } = await admin.from('provider_members').insert({
        provider_id: vetPaws.id,
        profile_id: staffUid,
        member_role: 'staff',
      })
      if (error) throw new Error(`staff membership: ${error.message}`)
    }
    pass('clinic staff membership', 'staff')
  }

  {
    const { data, error } = await staff.rpc('verify_medical_record', {
      p_record_id: record.id,
      p_expected_updated_at: pendingUpdatedAt,
    })
    if (!error && data?.is_verified) fail('clinic staff verify blocked', 'verify succeeded')
    else if (!error) fail('clinic staff verify blocked', 'no error')
    else pass('clinic staff verify blocked', error.message)
  }

  // Stale updated_at must fail before a successful verify
  {
    const { error } = await clinic.rpc('verify_medical_record', {
      p_record_id: record.id,
      p_expected_updated_at: '2000-01-01T00:00:00Z',
    })
    if (!error) fail('verify optimistic lock', 'stale updated_at accepted')
    else if (!/record changed/i.test(error.message)) {
      fail('verify optimistic lock', error.message)
    } else pass('verify optimistic lock', error.message)
  }

  {
    const { data, error } = await clinic.rpc('verify_medical_record', {
      p_record_id: record.id,
      p_expected_updated_at: pendingUpdatedAt,
    })
    if (error) fail('clinic owner verifies', error.message)
    else if (!data?.is_verified || data.verified_by_provider_id !== vetPaws.id) {
      fail('clinic owner verifies', JSON.stringify(data))
    } else pass('clinic owner verifies', 'is_verified=true')
  }

  {
    const { error } = await jana
      .from('pet_medical_history')
      .update({ note_en: 'tamper after verify' })
      .eq('id', record.id)
    if (!error) fail('owner cannot edit verified record', 'update succeeded')
    else pass('owner cannot edit verified record', error.message)
  }

  const { data: record2, error: ins2Err } = await jana
    .from('pet_medical_history')
    .insert({
      pet_id: pet.id,
      record_type: 'vaccination',
      occurred_on: '2025-11-21',
      vet_name: 'Dr. Hana Karim',
      note_en: '4i reject/re-request smoke',
      is_verified: false,
    })
    .select('id')
    .single()
  if (ins2Err) throw new Error(`insert history2: ${ins2Err.message}`)

  {
    const { error } = await jana.rpc('request_record_verification', {
      p_record_id: record2.id,
      p_provider_id: vetPaws.id,
    })
    if (error) fail('jana request (reject path)', error.message)
    else pass('jana request (reject path)')
  }
  {
    const { data, error } = await clinic.rpc('reject_record_verification', {
      p_record_id: record2.id,
      p_reason: 'Need clinic visit notes',
    })
    if (error) fail('clinic rejects request', error.message)
    else if (data?.requested_provider_id != null) {
      fail('clinic rejects request', 'requested_provider_id still set')
    } else pass('clinic rejects request', data?.verification_reject_reason || '')
  }
  {
    const { data, error } = await jana.rpc('request_record_verification', {
      p_record_id: record2.id,
      p_provider_id: vetPaws.id,
    })
    if (error) fail('jana re-request after reject', error.message)
    else if (data?.requested_provider_id !== vetPaws.id) {
      fail('jana re-request after reject', JSON.stringify(data))
    } else pass('jana re-request after reject')
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n———\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
