/**
 * Phase 4e smoke: browse places (jana) → post lost with pin → sighting (nour) → mark reunited.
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

const PIN = { lat: 29.9591, lng: 31.2712 }

async function main() {
  const jana = client()
  const { error: le } = await jana.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (le) throw new Error(le.message)
  pass('login as jana')

  const { data: places, error: pe } = await jana
    .from('places')
    .select('id, slug, category, name_en, area_label, is_verified, rating_avg')
    .eq('is_active', true)
    .is('deleted_at', null)
  if (pe) fail('browse places', pe.message)
  else if (!places?.length) fail('browse places', 'empty')
  else {
    const cats = [...new Set(places.map((p) => p.category))]
    pass('browse places', `${places.length} places; cats=${cats.join(',')}`)
  }

  const cafe = places?.find((p) => p.slug === 'cafe-pawfee') || places?.[0]
  if (cafe) {
    const { data: reviews, error: re } = await jana
      .from('reviews')
      .select('id, rating, body')
      .eq('target_type', 'place')
      .eq('target_id', cafe.id)
      .eq('is_hidden', false)
      .is('deleted_at', null)
    if (re) fail('place reviews query', re.message)
    else pass('place detail', `${cafe.slug} reviews=${reviews?.length || 0}`)

    const uid = (await jana.auth.getUser()).data.user.id
    const { error: fe } = await jana.from('favorites').upsert(
      { profile_id: uid, target_type: 'place', target_id: cafe.id },
      { onConflict: 'profile_id,target_type,target_id' },
    )
    if (fe) fail('save place', fe.message)
    else pass('save place', cafe.slug)
  }

  // Post lost pet with explicit pin (no default coords)
  const uid = (await jana.auth.getUser()).data.user.id
  const { data: post, error: postErr } = await jana
    .from('lost_found_posts')
    .insert({
      poster_id: uid,
      mode: 'lost',
      status: 'active',
      name: 'Buddy 4e',
      species: 'dog',
      breed_other: 'Mixed',
      color: 'Brown',
      gender: 'male',
      photo_url: '/photos/buddy.jpg',
      photo_urls: ['/photos/buddy.jpg'],
      area_label: 'Degla, Maadi',
      description_en: '4e test lost pet with touched pin location.',
      contact_via_petze: true,
      location: `SRID=4326;POINT(${PIN.lng} ${PIN.lat})`,
    })
    .select('id, status, mode, public_location, name')
    .single()
  if (postErr || !post) fail('post lost with pin', postErr?.message || 'no row')
  else if (!post.public_location) fail('post lost with pin', 'missing public_location')
  else pass('post lost with pin', `id=${post.id}`)

  // Poster card must resolve via profiles_public_v (not base profiles)
  if (post?.id) {
    const { data: pubPost } = await jana
      .from('lost_found_posts_public_v')
      .select('id, poster_id, name')
      .eq('id', post.id)
      .maybeSingle()
    const { data: posterCard, error: posterErr } = await jana
      .from('profiles_public_v')
      .select('id, display_name, first_name, avatar_url, is_verified')
      .eq('id', pubPost.poster_id)
      .maybeSingle()
    const posterName = posterCard?.display_name || posterCard?.first_name
    if (posterErr || !posterName) {
      fail('poster name via profiles_public_v', posterErr?.message || 'missing name')
    } else {
      pass('poster name via profiles_public_v', posterName)
    }
    const { data: privateOther } = await jana
      .from('profiles')
      .select('id, display_name')
      .neq('id', uid)
      .limit(1)
    if (privateOther?.length) {
      fail('other profiles blocked', 'could read another profile row')
    } else {
      pass('other profiles blocked', 'base profiles returns empty for others')
    }
  }

  // Exact location private
  if (post?.id) {
    const { data: leaked } = await jana
      .from('lost_found_posts_public_v')
      .select('id')
      .eq('id', post.id)
      .maybeSingle()
    if (!leaked) fail('public browse new post', 'missing from public_v')
    else pass('public browse new post', leaked.id)

    const { data: baseLeak } = await jana
      .from('lost_found_posts')
      .select('id, location')
      .eq('id', post.id)
      .maybeSingle()
    if (baseLeak?.location) fail('lost exact location private', 'location leaked')
    else pass('lost exact location private')
  }

  // Share RPC
  if (post?.id) {
    const { data: shares, error: se } = await jana.rpc('increment_lost_found_share', {
      p_post_id: post.id,
    })
    if (se) fail('increment share', se.message)
    else pass('increment share', `count=${shares}`)
  }

  // Sighting as nour
  const nour = client()
  const { error: ne } = await nour.auth.signInWithPassword({
    email: 'nour@petze.app',
    password: 'petze123',
  })
  if (ne) throw new Error(ne.message)
  pass('login as nour')

  const nourUid = (await nour.auth.getUser()).data.user.id
  const sightPin = { lat: 29.9595, lng: 31.272 }
  const { data: sighting, error: sErr } = await nour
    .from('lost_found_sightings')
    .insert({
      post_id: post.id,
      reporter_id: nourUid,
      area_label: 'Road 9',
      note: '4e sighting near bakery',
      location: `SRID=4326;POINT(${sightPin.lng} ${sightPin.lat})`,
      seen_at: new Date().toISOString(),
    })
    .select('id, public_location')
    .single()
  if (sErr || !sighting) fail('add sighting as nour', sErr?.message || 'no row')
  else if (!sighting.public_location) fail('add sighting as nour', 'no public_location')
  else pass('add sighting as nour', sighting.id)

  const { data: publicSightings, error: psErr } = await nour
    .from('lost_found_sightings_public_v')
    .select('id, note, public_location')
    .eq('post_id', post.id)
  if (psErr) fail('public sightings view', psErr.message)
  else if (!publicSightings?.some((s) => s.id === sighting.id)) {
    fail('public sightings view', 'new sighting missing')
  } else pass('public sightings view', `${publicSightings.length} sightings`)

  // Mark reunited as jana (poster)
  const { error: reuErr } = await jana
    .from('lost_found_posts')
    .update({
      mode: 'reunited',
      status: 'reunited',
      reunited_at: new Date().toISOString(),
      description_en: 'Found near Road 9 — 4e reunited.',
    })
    .eq('id', post.id)
    .eq('poster_id', uid)
  if (reuErr) fail('mark reunited', reuErr.message)
  else {
    const { data: check } = await jana
      .from('lost_found_posts_public_v')
      .select('id, mode, status')
      .eq('id', post.id)
      .maybeSingle()
    if (check?.mode !== 'reunited' || check?.status !== 'reunited') {
      fail('mark reunited', JSON.stringify(check))
    } else pass('mark reunited', `${check.mode}/${check.status}`)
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
