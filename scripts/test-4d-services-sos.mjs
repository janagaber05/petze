/**
 * Phase 4d smoke test as jana@petze.app
 * browse vets → open clinic → SOS nearest (Maadi) → report stray → my reports
 */
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const ANON =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'

const sb = createClient(URL, ANON, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const results = []
function pass(name, detail = '') {
  results.push({ name, ok: true, detail })
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}
function fail(name, detail = '') {
  results.push({ name, ok: false, detail })
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

const MAADI = { lat: 29.961, lng: 31.2745 }

async function main() {
  const { error: le } = await sb.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (le) throw new Error(le.message)
  pass('login as jana')

  const { data: providers, error: pe } = await sb
    .from('service_providers')
    .select('id, slug, provider_type, name_en, is_verified, is_active, open_status')
    .eq('is_verified', true)
    .eq('is_active', true)
    .eq('is_suspended', false)
    .is('deleted_at', null)
  if (pe) fail('browse providers', pe.message)
  else {
    const types = [...new Set((providers || []).map((p) => p.provider_type))]
    const vets = (providers || []).filter((p) => p.provider_type === 'vet')
    if (!vets.length) fail('browse vets', 'none')
    else pass('browse vets', `${vets.length} vets; types=${types.join(',')}`)
  }

  const clinic = (providers || []).find((p) => p.slug === 'vet-paws') || providers?.[0]
  if (!clinic) throw new Error('no clinic')

  const [{ data: groups }, { data: services }, { data: hours }] = await Promise.all([
    sb
      .from('provider_service_groups')
      .select('id, name_en')
      .eq('provider_id', clinic.id)
      .is('deleted_at', null),
    sb
      .from('provider_services')
      .select('id, name_en, price_from_amount')
      .eq('provider_id', clinic.id)
      .is('deleted_at', null),
    sb
      .from('provider_working_hours')
      .select('day, is_open, open_time, close_time')
      .eq('provider_id', clinic.id)
      .is('deleted_at', null),
  ])
  if (!services?.length) fail('open clinic services', 'empty')
  else
    pass(
      'open clinic',
      `${clinic.slug} groups=${groups?.length || 0} services=${services.length} hours=${hours?.length || 0}`,
    )

  const { data: sosVets, error: se } = await sb.rpc('nearest_emergency_vets', {
    p_lat: MAADI.lat,
    p_lng: MAADI.lng,
    p_radius_m: 20000,
    p_limit: 10,
  })
  if (se) fail('SOS nearest vets (Maadi)', se.message)
  else if (!sosVets?.length) fail('SOS nearest vets (Maadi)', 'empty')
  else
    pass(
      'SOS nearest vets (Maadi)',
      sosVets.map((v) => `${v.slug || v.name_en}@${Math.round(v.distance_m)}m`).join(', '),
    )

  const { data: partners, error: pe2 } = await sb.rpc('nearest_sos_partners', {
    p_lat: MAADI.lat,
    p_lng: MAADI.lng,
    p_animal_type: 'dog',
    p_radius_m: 20000,
    p_limit: 10,
  })
  if (pe2) fail('nearest SOS partners', pe2.message)
  else if (!partners?.length) fail('nearest SOS partners', 'empty')
  else pass('nearest SOS partners', partners.map((p) => p.slug || p.name_en).join(', '))

  const uid = (await sb.auth.getUser()).data.user.id
  const { data: report, error: re } = await sb
    .from('stray_reports')
    .insert({
      reporter_id: uid,
      animal_type: 'dog',
      conditions: ['Weak/sick'],
      consciousness: 'weak',
      note: '4d test report',
      address_line: 'Near Road 9, Maadi',
      landmark: 'Degla Park',
      photo_urls: ['/photos/mix.jpg'],
      location: `SRID=4326;POINT(${MAADI.lng} ${MAADI.lat})`,
    })
    .select(
      'id, status, animal_type, public_location, address_line, reporter_id',
    )
    .single()
  if (re || !report) fail('report a stray', re?.message || 'no row')
  else if (report.status !== 'new') fail('report a stray status', report.status)
  else pass('report a stray', `id=${report.id} status=${report.status}`)

  if (report?.id) {
    // Exact location must not be selectable
    const { data: leaked, error: leakErr } = await sb
      .from('stray_reports')
      .select('id, location')
      .eq('id', report.id)
      .maybeSingle()
    if (leaked?.location) {
      fail('stray location private', 'location returned to client')
    } else {
      pass('stray location private', leakErr?.message || 'no exact location in select')
    }

    const { data: mine, error: me } = await sb
      .from('stray_reports')
      .select('id, status, animal_type, created_at')
      .eq('reporter_id', uid)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
    if (me) fail('my reports', me.message)
    else if (!mine?.some((r) => r.id === report.id)) fail('my reports', 'new report missing')
    else pass('my reports', `${mine.length} reports, latest=${mine[0].status}`)
  }

  // Shelter adoption pets readable
  const shelter = (providers || []).find((p) => p.provider_type === 'shelter')
  if (shelter) {
    const { data: pets, error: ape } = await sb
      .from('adoption_pets')
      .select('id, name, status')
      .eq('provider_id', shelter.id)
      .in('status', ['available', 'pending'])
      .is('deleted_at', null)
    if (ape) fail('shelter adoption pets', ape.message)
    else pass('shelter adoption pets', `${pets?.length || 0} at ${shelter.slug}`)
  } else {
    fail('shelter adoption pets', 'no shelter')
  }

  console.log('\n--- Summary ---')
  const failed = results.filter((r) => !r.ok)
  console.log(`${results.length - failed.length}/${results.length} passed`)
  if (failed.length) {
    failed.forEach((f) => console.log(`  × ${f.name}: ${f.detail}`))
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('FATAL', err)
  process.exit(1)
})
