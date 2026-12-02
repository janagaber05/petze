/**
 * Phase 4a — Pet Profile Hub smoke as jana@petze.app.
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

async function main() {
  const sb = createClient(URL, ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth, error: authErr } = await sb.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (authErr) throw authErr
  const uid = auth.user.id

  const { data: pets, error: petsErr } = await sb
    .from('pets')
    .select('id, name, species, owner_id')
    .eq('owner_id', uid)
    .is('deleted_at', null)
  if (petsErr || !pets?.length) fail('list my pets', petsErr?.message || 'empty')
  else pass('list my pets', String(pets.length))

  const petId = pets?.[0]?.id
  if (!petId) {
    console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`)
    process.exit(1)
  }

  {
    const { data, error } = await sb
      .from('pet_vaccinations_v')
      .select('id, pet_id, name_en, status')
      .eq('pet_id', petId)
      .limit(20)
    if (error) fail('pet_vaccinations_v readable', error.message)
    else pass('pet_vaccinations_v readable', String(data?.length ?? 0))
  }

  {
    const { data, error } = await sb
      .from('pet_weights')
      .select('id, pet_id, weight_grams, recorded_on')
      .eq('pet_id', petId)
      .is('deleted_at', null)
      .limit(20)
    if (error) fail('list pet weights', error.message)
    else pass('list pet weights', String(data?.length ?? 0))
  }

  {
    const { data, error } = await sb
      .from('pet_weights')
      .insert({
        pet_id: petId,
        weight_grams: 12500,
        recorded_on: new Date().toISOString().slice(0, 10),
      })
      .select('id, weight_grams')
      .single()
    if (error) fail('insert pet weight', error.message)
    else {
      pass('insert pet weight', String(data.weight_grams))
      await sb.from('pet_weights').update({ deleted_at: new Date().toISOString() }).eq('id', data.id)
    }
  }

  {
    const { data, error } = await sb
      .from('pet_medical_history')
      .insert({
        pet_id: petId,
        title: '4a trust probe',
        note_en: 'should not verify',
        is_verified: true,
      })
      .select('id, is_verified, verified_by_provider_id')
      .single()
    if (error) {
      pass('medical history trust (insert blocked/stripped)', error.message)
    } else if (data.is_verified === true || data.verified_by_provider_id) {
      fail('medical history trust', JSON.stringify(data))
      await sb.from('pet_medical_history').update({ deleted_at: new Date().toISOString() }).eq('id', data.id)
    } else {
      pass('medical history trust (not verified)', data.id)
      await sb.from('pet_medical_history').update({ deleted_at: new Date().toISOString() }).eq('id', data.id)
    }
  }

  {
    const other = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    await other.auth.signInWithPassword({ email: 'nour@petze.app', password: 'petze123' })
    const { data, error } = await other
      .from('pets')
      .select('id, name')
      .eq('id', petId)
      .maybeSingle()
    if (data?.id === petId) fail('other user cannot read my pet', data.name)
    else pass('other user cannot read my pet', error?.message || 'empty')
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
