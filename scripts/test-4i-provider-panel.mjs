/**
 * Phase 4i smoke — clinic@pawsandclaws.eg provider panel.
 * edit hours, add service, reply to review, toggle emergency, manager→owner fails.
 */
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const ANON =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'

function client() {
  return createClient(URL, ANON, {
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
  const clinic = client()
  const jana = client()
  const manager = client()

  {
    const { error } = await clinic.auth.signInWithPassword({
      email: 'clinic@pawsandclaws.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`clinic login: ${error.message}`)
    pass('login clinic@pawsandclaws.eg')
  }
  const clinicUid = (await clinic.auth.getUser()).data.user.id

  const { data: members, error: memErr } = await clinic
    .from('provider_members')
    .select('provider_id, member_role, service_providers:provider_id ( id, slug, provider_type, is_sos_network )')
    .eq('profile_id', clinicUid)
    .is('deleted_at', null)
  if (memErr) fail('list provider_members', memErr.message)
  else {
    const slugs = (members || []).map((m) => m.service_providers?.slug).filter(Boolean)
    if (!slugs.includes('vet-paws')) fail('member of vet-paws', slugs.join(','))
    else pass('member of vet-paws', slugs.join(', '))
  }

  const vet = (members || []).find((m) => m.service_providers?.slug === 'vet-paws')?.service_providers
  if (!vet) throw new Error('vet-paws missing')

  // —— Edit hours ——
  {
    const { error } = await clinic.from('provider_working_hours').upsert(
      {
        provider_id: vet.id,
        day: 'mon',
        is_open: true,
        open_time: '09:30',
        close_time: '21:00',
        break_start: null,
        break_end: null,
        deleted_at: null,
      },
      { onConflict: 'provider_id,day' },
    )
    if (error) fail('edit hours (mon)', error.message)
    else {
      const { data } = await clinic
        .from('provider_working_hours')
        .select('open_time, close_time')
        .eq('provider_id', vet.id)
        .eq('day', 'mon')
        .single()
      if (String(data?.open_time).startsWith('09:30') && String(data?.close_time).startsWith('21:00')) {
        pass('edit hours (mon)', '09:30–21:00')
      } else fail('edit hours (mon)', JSON.stringify(data))
    }
  }

  // —— Add a service ——
  {
    const { data: group } = await clinic
      .from('provider_service_groups')
      .select('id')
      .eq('provider_id', vet.id)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle()
    const { data, error } = await clinic
      .from('provider_services')
      .insert({
        provider_id: vet.id,
        group_id: group?.id || null,
        slug: `4i-checkup-${Date.now().toString(36).slice(-4)}`,
        name_en: '4i Wellness Check',
        name_ar: 'فحص ٤ط',
        price_from_amount: 37500,
        duration_label: '25 min',
      })
      .select('id, name_en, price_from_amount')
      .single()
    if (error) fail('add service', error.message)
    else pass('add service', `${data.name_en} ${data.price_from_amount / 100} EGP`)
  }

  // —— Jana creates a review, clinic replies ——
  {
    const { error } = await jana.auth.signInWithPassword({
      email: 'jana@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`jana login: ${error.message}`)
    pass('login jana@petze.app')
  }
  let reviewId = null
  {
    const janaUid = (await jana.auth.getUser()).data.user.id
    const { data: existing } = await jana
      .from('reviews')
      .select('id, reply_text')
      .eq('target_type', 'provider')
      .eq('target_id', vet.id)
      .eq('author_id', janaUid)
      .is('deleted_at', null)
      .maybeSingle()
    if (existing?.id) {
      reviewId = existing.id
      // clear prior reply so clinic reply step is meaningful
      await clinic
        .from('reviews')
        .update({ reply_text: null, reply_by: null, replied_at: null })
        .eq('id', reviewId)
      pass('jana create provider review', `existing ${reviewId}`)
    } else {
      const { data, error } = await jana.rpc('create_review', {
        p_target_type: 'provider',
        p_target_id: vet.id,
        p_rating: 5,
        p_body: '4i clinic review — calm exam rooms.',
        p_tags: ['friendly'],
        p_photo_urls: [],
        p_anonymous: false,
        p_order_id: null,
      })
      if (error) fail('jana create provider review', error.message)
      else {
        reviewId = data?.id || data
        pass('jana create provider review', String(reviewId))
      }
    }
  }
  if (reviewId) {
    const { error } = await clinic
      .from('reviews')
      .update({
        reply_text: 'Thanks Jana — see you soon!',
        reply_by: clinicUid,
        replied_at: new Date().toISOString(),
      })
      .eq('id', reviewId)
    if (error) fail('clinic reply to review', error.message)
    else {
      const { data } = await clinic.from('reviews').select('reply_text').eq('id', reviewId).single()
      if (data?.reply_text) pass('clinic reply to review', data.reply_text)
      else fail('clinic reply to review', 'empty reply')
    }
  }

  // —— Toggle emergency availability (SOS vet) ——
  {
    if (!vet.is_sos_network) fail('toggle emergency', 'vet not sos network')
    else {
      const { data: before } = await clinic
        .from('service_providers')
        .select('is_emergency_available')
        .eq('id', vet.id)
        .single()
      const next = !before.is_emergency_available
      const { error } = await clinic
        .from('service_providers')
        .update({
          is_emergency_available: next,
          open_status: next ? 'emergency' : 'open',
        })
        .eq('id', vet.id)
      if (error) fail('toggle emergency availability', error.message)
      else {
        const { data: after } = await clinic
          .from('service_providers')
          .select('is_emergency_available, open_status')
          .eq('id', vet.id)
          .single()
        if (after?.is_emergency_available === next) {
          pass('toggle emergency availability', `${before.is_emergency_available}→${next}`)
        } else fail('toggle emergency availability', JSON.stringify(after))
      }
    }
  }

  // —— Staff-only trust flags ——
  {
    const { error } = await clinic
      .from('service_providers')
      .update({ is_verified: false })
      .eq('id', vet.id)
    if (!error) fail('vendor cannot clear is_verified', 'update succeeded')
    else pass('vendor cannot clear is_verified', error.message)
  }

  // —— Manager cannot self-promote to owner ——
  {
    const { error } = await manager.auth.signInWithPassword({
      email: 'hassan@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`hassan login: ${error.message}`)
    const hassanUid = (await manager.auth.getUser()).data.user.id

    let { data: mgrRow } = await clinic
      .from('provider_members')
      .select('id, member_role, deleted_at')
      .eq('provider_id', vet.id)
      .eq('profile_id', hassanUid)
      .maybeSingle()
    if (mgrRow?.deleted_at) {
      const { data: restored, error: restErr } = await clinic
        .from('provider_members')
        .update({ deleted_at: null, member_role: 'manager' })
        .eq('id', mgrRow.id)
        .select('id, member_role')
        .single()
      if (restErr) fail('owner adds manager', restErr.message)
      else {
        mgrRow = restored
        pass('owner adds manager', mgrRow.member_role)
      }
    } else if (!mgrRow) {
      const { data, error: addErr } = await clinic
        .from('provider_members')
        .insert({
          provider_id: vet.id,
          profile_id: hassanUid,
          member_role: 'manager',
        })
        .select('id, member_role')
        .single()
      if (addErr) fail('owner adds manager', addErr.message)
      else {
        mgrRow = data
        pass('owner adds manager', mgrRow.member_role)
      }
    } else {
      if (mgrRow.member_role !== 'manager') {
        const { data, error } = await clinic
          .from('provider_members')
          .update({ member_role: 'manager' })
          .eq('id', mgrRow.id)
          .select('id, member_role')
          .single()
        if (error) fail('owner adds manager', error.message)
        else mgrRow = data
      }
      pass('owner adds manager', mgrRow.member_role)
    }

    if (mgrRow?.id) {
      const { error: selfOwnerErr } = await manager
        .from('provider_members')
        .update({ member_role: 'owner' })
        .eq('id', mgrRow.id)
      if (!selfOwnerErr) fail('manager cannot self-promote to owner', 'update succeeded')
      else pass('manager cannot self-promote to owner', selfOwnerErr.message)
    }
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n———\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
