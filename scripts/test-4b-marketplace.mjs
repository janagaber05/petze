/**
 * Phase 4b — Marketplace + kennels smoke as jana@petze.app.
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
  const { error: authErr } = await sb.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (authErr) throw authErr

  {
    const { data, error } = await sb
      .from('listings_public_v')
      .select('id, title_en, species, price_amount, seller_profile_id')
      .limit(20)
    if (error || !data?.length) fail('browse listings_public_v', error?.message || 'empty')
    else pass('browse listings_public_v', String(data.length))
  }

  {
    const { data, error } = await sb
      .from('listings')
      .select('id, title_en, location, location_salt')
      .limit(5)
    const leaked = (data || []).some((r) => r.location != null || r.location_salt != null)
    if (leaked) fail('listings hide exact location', 'leaked location columns')
    else pass('listings hide exact location', error?.message || `${data?.length ?? 0} rows`)
  }

  {
    const { data, error } = await sb
      .from('kennels')
      .select('id, name_en, is_verified, slug')
      .eq('is_verified', true)
      .is('deleted_at', null)
      .limit(10)
    if (error || !data?.length) fail('browse verified kennels', error?.message || 'empty')
    else pass('browse verified kennels', String(data.length))
  }

  {
    const { data: listing } = await sb
      .from('listings_public_v')
      .select('id')
      .limit(1)
      .maybeSingle()
    if (!listing) fail('listing images readable', 'no listing')
    else {
      const { data, error } = await sb
        .from('listing_images')
        .select('id, listing_id, url, sort_order')
        .eq('listing_id', listing.id)
        .order('sort_order')
      if (error) fail('listing images readable', error.message)
      else pass('listing images readable', String(data?.length ?? 0))
    }
  }

  {
    // Customer cannot forge listing is_verified / staff fields via update
    const { data: mine } = await sb
      .from('listings')
      .select('id, is_verified')
      .limit(1)
      .maybeSingle()
    if (!mine) {
      pass('listing trust columns protected', 'no owned listing to probe')
    } else {
      const { data, error } = await sb
        .from('listings')
        .update({ is_verified: true })
        .eq('id', mine.id)
        .select('is_verified')
        .maybeSingle()
      if (data?.is_verified === true && mine.is_verified !== true) {
        fail('listing trust columns protected', 'is_verified flipped')
      } else pass('listing trust columns protected', error?.message || `verified=${data?.is_verified}`)
    }
  }

  {
    const { data, error } = await sb
      .from('breeds')
      .select('id, name_en, species')
      .limit(5)
    if (error || !data?.length) fail('breeds readable', error?.message || 'empty')
    else pass('breeds readable', String(data.length))
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
