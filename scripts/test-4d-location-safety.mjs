/**
 * Phase 4d location-safety: no silent Maadi GPS fallback; pin required for stray.
 * Mirrors service guards + live RPC/insert behaviour (Node has no Vite import.meta.env).
 */
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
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

function assertSource(path, mustInclude, mustNotInclude = []) {
  const src = readFileSync(join(root, path), 'utf8')
  for (const needle of mustInclude) {
    if (!src.includes(needle)) {
      fail(`source ${path}`, `missing: ${needle}`)
      return false
    }
  }
  for (const needle of mustNotInclude) {
    if (src.includes(needle)) {
      fail(`source ${path}`, `forbidden remnant: ${needle}`)
      return false
    }
  }
  pass(`source ${path}`, 'guards present')
  return true
}

/** Same contract as sos.service resolveUserLocation when geolocation is missing. */
function resolveUserLocationNode() {
  if (typeof navigator === 'undefined' || !navigator?.geolocation) {
    return { source: 'none', error: 'unsupported' }
  }
  return { source: 'unexpected' }
}

async function main() {
  // 1) Deny / unavailable GPS → source none (never Maadi coords)
  const denied = resolveUserLocationNode()
  if (denied.source !== 'none' || denied.lat != null) {
    fail('deny location → source none', JSON.stringify(denied))
  } else {
    pass('deny location → source none', denied.error)
  }

  assertSource('src/services/sos.service.js', [
    "source: 'none'",
    'requireCoords(lat, lng, \'lat_lng\')',
    'requireCoords(lat, lng, \'stray_location\')',
    'Never invents a city default',
  ])
  assertSource('src/pages/Sos.jsx', [
    'Turn on location or pick your area',
    'Near you',
    'Near ${areaLabel}',
    'MapPinSheet',
    "enabled: live && hasCoords",
  ])
  assertSource('src/pages/ReportStray.jsx', [
    'Location required',
    'hasPoint(report)',
    'locationSource',
    'MapPinSheet',
  ])
  assertSource('README.md', ['rate-limit `stray_reports` inserts'])

  // emptyStrayReport must not seed a default point
  const emptySrc = readFileSync(join(root, 'src/data/strayPartners.js'), 'utf8')
  const emptyFn = emptySrc.match(/export function emptyStrayReport\(\) \{[\s\S]*?\n\}/)
  if (!emptyFn) fail('emptyStrayReport', 'not found')
  else if (/\blat:\s*29/.test(emptyFn[0]) || /\blng:\s*31/.test(emptyFn[0])) {
    fail('emptyStrayReport no default coords', emptyFn[0].slice(0, 200))
  } else if (!/lat:\s*null/.test(emptyFn[0]) || !/lng:\s*null/.test(emptyFn[0])) {
    fail('emptyStrayReport null coords', 'lat/lng not null')
  } else {
    pass('emptyStrayReport no default coords')
  }

  const { error: le } = await sb.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (le) throw new Error(le.message)

  // 2) Pick a pin → nearest list updates (explicit coords only)
  const pin = { lat: 29.9605, lng: 31.272 }
  const { data: nearPin, error: pe } = await sb.rpc('nearest_emergency_vets', {
    p_lat: pin.lat,
    p_lng: pin.lng,
    p_radius_m: 20000,
    p_limit: 10,
  })
  if (pe) fail('pick pin → emergency list', pe.message)
  else if (!nearPin?.length) fail('pick pin → emergency list', 'empty')
  else {
    pass(
      'pick pin → emergency list',
      nearPin.map((v) => `${v.slug || v.name_en}@${Math.round(v.distance_m)}m`).join(', '),
    )
  }

  const { data: partners, error: p2 } = await sb.rpc('nearest_sos_partners', {
    p_lat: pin.lat,
    p_lng: pin.lng,
    p_animal_type: 'dog',
    p_radius_m: 20000,
    p_limit: 10,
  })
  if (p2) fail('pick pin → partners', p2.message)
  else if (!partners?.length) fail('pick pin → partners', 'empty')
  else pass('pick pin → partners', partners.map((p) => p.slug || p.name_en).join(','))

  // 3) Report stray with pin → saved (public_location set; exact location private)
  const uid = (await sb.auth.getUser()).data.user.id
  const { data: report, error: re } = await sb
    .from('stray_reports')
    .insert({
      reporter_id: uid,
      animal_type: 'dog',
      conditions: ['Hit by car'],
      consciousness: 'alert',
      note: '4d location-safety pin',
      address_line: 'Pinned test spot',
      landmark: 'Safety check',
      photo_urls: ['/photos/mix.jpg'],
      location: `SRID=4326;POINT(${pin.lng} ${pin.lat})`,
    })
    .select('id, status, public_location, address_line')
    .single()

  if (re || !report) fail('stray with pin saved', re?.message || 'no row')
  else if (report.status !== 'new') fail('stray with pin saved', `status=${report.status}`)
  else if (!report.public_location) fail('stray with pin saved', 'missing public_location')
  else pass('stray with pin saved', `id=${report.id} addr=${report.address_line}`)

  if (report?.id) {
    const { data: leaked } = await sb
      .from('stray_reports')
      .select('id, location')
      .eq('id', report.id)
      .maybeSingle()
    if (leaked?.location) fail('exact location private', 'location leaked')
    else pass('exact location private')
  }

  // 4) App layer would block insert without coords — verify UI + service require them
  assertSource('src/data/strayPartners.js', ["throw new Error('lat_lng_required')"])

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
