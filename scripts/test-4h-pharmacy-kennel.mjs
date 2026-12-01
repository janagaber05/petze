/**
 * Phase 4h smoke — pharmacy Rx review + kennel litter/listing tools.
 * Approve gate: owner fails; verified pharmacist succeeds (+ preparing);
 * expired license fails; manager reject works.
 * Kennel litter/listing pending; staff-only trust flags locked.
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

async function clearCart(sb, cartId) {
  await sb
    .from('cart_items')
    .update({ deleted_at: new Date().toISOString() })
    .eq('cart_id', cartId)
    .is('deleted_at', null)
}

async function placeRxOrder(jana, janaUid, pharmacyId, product, addressId, note) {
  let { data: cart } = await jana
    .from('carts')
    .select('id')
    .eq('profile_id', janaUid)
    .is('deleted_at', null)
    .maybeSingle()
  if (!cart) {
    const { data: created, error } = await jana
      .from('carts')
      .insert({ profile_id: janaUid, store_id: pharmacyId })
      .select('id')
      .single()
    if (error) throw new Error(`cart create: ${error.message}`)
    cart = created
  }
  await clearCart(jana, cart.id)
  await jana.from('cart_items').insert({
    cart_id: cart.id,
    product_id: product.id,
    qty: 1,
    options: {},
    unit_price_amount: product.price_amount,
  })
  await jana
    .from('carts')
    .update({ store_id: pharmacyId, promo_code: null, promo_id: null })
    .eq('id', cart.id)

  const { data: orderId, error: placeErr } = await jana.rpc('place_order', {
    p_address_id: addressId,
    p_fulfillment: 'delivery',
    p_payment_method: 'cash',
    p_customer_note: note,
  })
  if (placeErr) throw new Error(`place_order: ${placeErr.message}`)

  const { data: submitted, error: subErr } = await jana.rpc('submit_prescription', {
    p_order_id: orderId,
    p_image_urls: ['/photos/clinic1.jpg'],
    p_pet_id: null,
    p_notes: note,
  })
  if (subErr) throw new Error(`submit_prescription: ${subErr.message}`)
  const prescriptionId = submitted?.prescription_id
  if (!prescriptionId) throw new Error('submit_prescription: missing prescription_id')
  return { orderId, prescriptionId }
}

async function main() {
  const jana = client()
  const vendor = client()

  {
    const { error } = await vendor.auth.signInWithPassword({
      email: 'kitchen@pawskitchen.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`vendor login: ${error.message}`)
    pass('login pharmacy/kennel vendor', 'kitchen@pawskitchen.eg')
  }

  {
    const { error } = await jana.auth.signInWithPassword({
      email: 'jana@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`jana login: ${error.message}`)
    pass('login jana@petze.app')
  }

  const { data: pharmacy } = await vendor
    .from('stores')
    .select('id, slug, store_type')
    .eq('slug', 'nile-pharmacy')
    .single()
  if (!pharmacy || pharmacy.store_type !== 'pharmacy') {
    throw new Error('nile-pharmacy missing')
  }
  pass('pharmacy store', pharmacy.slug)

  const { data: kennelStore } = await vendor
    .from('stores')
    .select('id, slug')
    .eq('slug', 'nilegold-kennel')
    .single()
  if (!kennelStore) throw new Error('nilegold-kennel missing')
  pass('kennel store', kennelStore.slug)

  const janaUid = (await jana.auth.getUser()).data.user.id
  const { data: addresses } = await jana
    .from('addresses')
    .select('id, out_of_zone')
    .eq('profile_id', janaUid)
    .is('deleted_at', null)
  const address = (addresses || []).find((a) => !a.out_of_zone) || addresses?.[0]
  if (!address) throw new Error('jana has no address')

  const { data: amox } = await jana
    .from('products')
    .select('id, slug, price_amount, requires_prescription')
    .eq('store_id', pharmacy.id)
    .eq('slug', 'np-amox')
    .single()
  if (!amox?.requires_prescription) throw new Error('np-amox not Rx')

  const admin = client(SERVICE)
  const pharmacist = client()
  const manager = client()

  {
    const { error } = await pharmacist.auth.signInWithPassword({
      email: 'nour@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`nour login: ${error.message}`)
    pass('login nour (pharmacist actor)')
  }
  const nourUid = (await pharmacist.auth.getUser()).data.user.id

  {
    const { error } = await manager.auth.signInWithPassword({
      email: 'hassan@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`hassan login: ${error.message}`)
    pass('login hassan (manager actor)')
  }
  const hassanUid = (await manager.auth.getUser()).data.user.id

  // Owner adds nour as pharmacist member + hassan as manager
  {
    const { error } = await vendor.from('store_members').insert({
      store_id: pharmacy.id,
      profile_id: nourUid,
      member_role: 'pharmacist',
    })
    if (error && !/duplicate|unique/i.test(error.message)) fail('add nour as pharmacist member', error.message)
    else pass('add nour as pharmacist member')
  }
  {
    const { error } = await vendor.from('store_members').insert({
      store_id: pharmacy.id,
      profile_id: hassanUid,
      member_role: 'manager',
    })
    if (error && !/duplicate|unique/i.test(error.message)) fail('add hassan as manager', error.message)
    else pass('add hassan as manager')
  }

  // Verified licensed pharmacist row for nour (staff/service sets verification)
  let nourPharmId = null
  {
    const { data, error } = await admin
      .from('pharmacists')
      .insert({
        store_id: pharmacy.id,
        profile_id: nourUid,
        name: 'Dr. Nour (4h)',
        license_number: 'EG-PH-NOUR',
        license_expires_on: '2028-06-01',
        is_license_verified: true,
        is_on_shift: true,
      })
      .select('id')
      .single()
    if (error) throw new Error(`seed nour pharmacist: ${error.message}`)
    nourPharmId = data.id
    pass('seed verified pharmacist for nour', nourPharmId)
  }

  // —— Owner approve must fail ——
  const forOwner = await placeRxOrder(jana, janaUid, pharmacy.id, amox, address.id, '4h owner approve')
  pass('jana Rx order (owner approve attempt)', String(forOwner.orderId))
  {
    const { error } = await vendor.rpc('review_prescription', {
      p_prescription_id: forOwner.prescriptionId,
      p_status: 'approved',
      p_reason: null,
    })
    if (!error) fail('owner approve blocked', 'approve succeeded')
    else if (!/verified licensed pharmacist/i.test(error.message)) {
      fail('owner approve blocked', error.message)
    } else pass('owner approve blocked', error.message)
  }

  // —— Verified pharmacist approve + preparing ——
  {
    const { data, error } = await pharmacist.rpc('review_prescription', {
      p_prescription_id: forOwner.prescriptionId,
      p_status: 'approved',
      p_reason: null,
    })
    if (error) fail('verified pharmacist approve', error.message)
    else if (data?.status !== 'approved' || !data?.reviewed_by_pharmacist_id) {
      fail('verified pharmacist approve', JSON.stringify(data))
    } else if (data.reviewed_by_pharmacist_id !== nourPharmId) {
      fail('reviewed_by_pharmacist_id set', data.reviewed_by_pharmacist_id)
    } else {
      pass('verified pharmacist approve', `reviewed_by=${data.reviewed_by_pharmacist_id}`)
    }
  }
  {
    const { error } = await vendor.rpc('transition_order_status', {
      p_order_id: forOwner.orderId,
      p_to_status: 'preparing',
      p_note: '4h after pharmacist approve',
    })
    if (error) fail('transition → preparing after approve', error.message)
    else {
      const { data: ord } = await vendor
        .from('orders')
        .select('status')
        .eq('id', forOwner.orderId)
        .single()
      if (ord?.status !== 'preparing') fail('transition → preparing after approve', ord?.status)
      else pass('transition → preparing after approve', ord.status)
    }
  }

  // —— Expired license cannot approve ——
  const forExpired = await placeRxOrder(jana, janaUid, pharmacy.id, amox, address.id, '4h expired lic')
  pass('jana Rx order (expired license attempt)', String(forExpired.orderId))
  {
    const { error } = await admin
      .from('pharmacists')
      .update({ license_expires_on: '2020-01-01' })
      .eq('id', nourPharmId)
    if (error) throw new Error(`expire license: ${error.message}`)
    pass('expire nour pharmacist license')
  }
  {
    const { error } = await pharmacist.rpc('review_prescription', {
      p_prescription_id: forExpired.prescriptionId,
      p_status: 'approved',
      p_reason: null,
    })
    if (!error) fail('expired license approve blocked', 'approve succeeded')
    else if (!/verified licensed pharmacist/i.test(error.message)) {
      fail('expired license approve blocked', error.message)
    } else pass('expired license approve blocked', error.message)
  }
  // restore license for cleanliness
  await admin
    .from('pharmacists')
    .update({ license_expires_on: '2028-06-01' })
    .eq('id', nourPharmId)

  // —— Manager reject with reason ——
  {
    const { data, error } = await manager.rpc('review_prescription', {
      p_prescription_id: forExpired.prescriptionId,
      p_status: 'rejected',
      p_reason: 'Prescription image unclear / expired',
    })
    if (error) fail('manager reject with reason', error.message)
    else if (data?.status !== 'rejected' || !data?.reject_reason) {
      fail('manager reject with reason', JSON.stringify(data))
    } else pass('manager reject with reason', data.reject_reason)
  }

  // —— Staff may reject but cannot approve (no auto-pick pharmacist) ——
  const staff = client()
  {
    const { error } = await staff.auth.signInWithPassword({
      email: 'admin@petze.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`admin login: ${error.message}`)
    pass('login admin@petze.eg (staff)')
  }
  const forStaff = await placeRxOrder(jana, janaUid, pharmacy.id, amox, address.id, '4h staff approve')
  pass('jana Rx order (staff approve attempt)', String(forStaff.orderId))
  {
    const { error } = await staff.rpc('review_prescription', {
      p_prescription_id: forStaff.prescriptionId,
      p_status: 'approved',
      p_reason: null,
    })
    if (!error) fail('staff approve blocked', 'approve succeeded')
    else if (!/verified licensed pharmacist/i.test(error.message)) {
      fail('staff approve blocked', error.message)
    } else pass('staff approve blocked', error.message)
  }
  {
    const { data, error } = await staff.rpc('review_prescription', {
      p_prescription_id: forStaff.prescriptionId,
      p_status: 'rejected',
      p_reason: 'Staff QA reject',
    })
    if (error) fail('staff reject allowed', error.message)
    else if (data?.status !== 'rejected') fail('staff reject allowed', JSON.stringify(data))
    else pass('staff reject allowed', data.reject_reason)
  }

  // —— Pharmacists list + license staff-only ——
  {
    const { data: pharms, error } = await vendor
      .from('pharmacists_with_license_status')
      .select('id, name, is_license_verified, license_status')
      .eq('store_id', pharmacy.id)
      .is('deleted_at', null)
    if (error) fail('list pharmacists', error.message)
    else if (!pharms?.length) fail('list pharmacists', 'empty')
    else pass('list pharmacists', `${pharms.length} · pending=${pharms.filter((p) => !p.is_license_verified).length}`)

    const { data: drafted, error: addErr } = await vendor
      .from('pharmacists')
      .insert({
        store_id: pharmacy.id,
        name: '4h Temp Pharmacist',
        license_number: 'EG-PH-4H',
        license_expires_on: '2028-01-01',
        is_license_verified: false,
        is_on_shift: false,
      })
      .select('id, is_license_verified')
      .single()
    if (addErr) fail('add pharmacist', addErr.message)
    else pass('add pharmacist', drafted.id)

    if (drafted) {
      const { data: forced, error: licErr } = await vendor
        .from('pharmacists')
        .update({ is_license_verified: true })
        .eq('id', drafted.id)
        .select('id, is_license_verified')
      // PostgREST may return 0 rows without error when trigger raises in some paths —
      // assert the flag stayed false.
      const { data: after } = await vendor
        .from('pharmacists')
        .select('is_license_verified')
        .eq('id', drafted.id)
        .single()
      if (after?.is_license_verified === true || (forced?.length && forced[0].is_license_verified)) {
        fail('vendor cannot set is_license_verified', 'flag became true')
      } else if (licErr) {
        pass('vendor cannot set is_license_verified', licErr.message)
      } else {
        pass('vendor cannot set is_license_verified', 'stayed false')
      }
    }
  }

  // —— Batches with expiry ——
  {
    const { data, error } = await vendor
      .from('pharmacy_batches_with_expiry')
      .select('id, batch_code, expires_on, qty, is_expired')
      .eq('store_id', pharmacy.id)
      .is('deleted_at', null)
    if (error) fail('pharmacy_batches_with_expiry', error.message)
    else if (!data?.length) fail('pharmacy_batches_with_expiry', 'empty')
    else pass('pharmacy_batches_with_expiry', `${data.length} batches`)
  }

  // —— Kennel: profile verified staff-only ——
  const { data: kennel } = await vendor
    .from('kennels')
    .select('id, slug, is_verified, name_en')
    .eq('store_id', kennelStore.id)
    .is('deleted_at', null)
    .single()
  if (!kennel) throw new Error('kennel row missing')
  pass('kennel profile readable', kennel.slug)

  {
    const { error } = await vendor
      .from('kennels')
      .update({ is_verified: !kennel.is_verified })
      .eq('id', kennel.id)
    if (!error) fail('vendor cannot set kennels.is_verified', 'update succeeded')
    else pass('vendor cannot set kennels.is_verified', error.message)
  }

  {
    const { error } = await vendor
      .from('kennels')
      .update({ about_en: '4h kennel profile edit — temperament-first Cairo homes.' })
      .eq('id', kennel.id)
    if (error) fail('kennel profile edit', error.message)
    else pass('kennel profile edit', 'about_en updated')
  }

  // —— Parents + litter + listing ——
  const { data: parents, error: parentsErr } = await vendor
    .from('kennel_parents')
    .select('id, name, role')
    .eq('kennel_id', kennel.id)
    .is('deleted_at', null)
  if (parentsErr) fail('list kennel parents', parentsErr.message)
  else pass('list kennel parents', parents.map((p) => `${p.role}:${p.name}`).join(', '))

  const dam = parents?.find((p) => p.role === 'dam')
  const sire = parents?.find((p) => p.role === 'sire')
  if (!dam || !sire) throw new Error('need dam+sire')

  let litterId = null
  {
    const { data: litter, error } = await vendor
      .from('litters')
      .insert({
        kennel_id: kennel.id,
        name_en: '4h Winter Litter',
        dam_id: dam.id,
        sire_id: sire.id,
        birth_date: '2026-09-01',
        total_count: 5,
        available_count: 3,
      })
      .select('id, name_en')
      .single()
    if (error) fail('add litter', error.message)
    else {
      litterId = litter.id
      pass('add litter', litter.name_en)
    }
  }

  {
    const uid = (await vendor.auth.getUser()).data.user.id
    const { data: listing, error } = await vendor
      .from('listings')
      .insert({
        seller_profile_id: uid,
        seller_kind: 'kennel',
        kennel_id: kennel.id,
        litter_id: litterId,
        dam_id: dam.id,
        sire_id: sire.id,
        listing_type: 'sale',
        species: 'dog',
        title_en: '4h Golden pup',
        gender: 'male',
        age_months: 3,
        price_amount: 1800000,
        status: 'pending',
        slug: `4h-pup-${Date.now().toString(36).slice(-5)}`,
        health_guarantee: true,
        health_guarantee_days: 14,
      })
      .select('id, status, rejection_reason')
      .single()
    if (error) fail('create kennel listing', error.message)
    else if (listing.status !== 'pending') fail('create kennel listing', `status=${listing.status}`)
    else {
      pass('create kennel listing pending', listing.id)
      await vendor.from('listing_images').insert({
        listing_id: listing.id,
        url: '/photos/buddy.jpg',
        sort_order: 0,
      })
    }
  }

  // Under-8-weeks / age_months < 2 must fail for sale
  {
    const uid = (await vendor.auth.getUser()).data.user.id
    const { error } = await vendor.from('listings').insert({
      seller_profile_id: uid,
      seller_kind: 'kennel',
      kennel_id: kennel.id,
      litter_id: litterId,
      dam_id: dam.id,
      sire_id: sire.id,
      listing_type: 'sale',
      species: 'dog',
      title_en: 'Too young pup',
      gender: 'female',
      age_months: 1,
      price_amount: 1000000,
      status: 'pending',
      slug: `too-young-${Date.now().toString(36).slice(-5)}`,
    })
    if (!error) fail('under-8-weeks sale blocked', 'insert succeeded')
    else pass('under-8-weeks sale blocked', error.message)
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n———\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
