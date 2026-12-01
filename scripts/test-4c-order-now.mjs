/**
 * Phase 4c smoke test as jana@petze.app against local Supabase.
 * browse → options → valid/invalid/expired promo → cash + wallet → cancel → Rx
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

function egp(p) {
  return Math.round(Number(p || 0) / 100)
}

async function clearCartItems(cartId) {
  await sb
    .from('cart_items')
    .update({ deleted_at: new Date().toISOString() })
    .eq('cart_id', cartId)
    .is('deleted_at', null)
}

async function main() {
  const { data: auth, error: ae } = await sb.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (ae) throw new Error(`login: ${ae.message}`)
  const uid = auth.user.id
  pass('login as jana', uid)

  // Promo table must be opaque to customers (RLS → empty set, never codes)
  const { data: leaked, error: leakErr } = await sb.from('promotions').select('id, code').limit(5)
  if (leaked?.length) {
    fail('promotions table hidden', `leaked ${leaked.length} rows`)
  } else {
    pass('promotions table hidden', leakErr?.message || '0 rows')
  }

  const { data: publicOffers, error: pubErr } = await sb
    .from('promotions_public_v')
    .select('name_en, offer_label_en, discount_type, discount_value')
  if (pubErr) fail('promotions_public_v readable', pubErr.message)
  else if (!publicOffers?.length) fail('promotions_public_v readable', 'empty')
  else if (publicOffers.some((r) => 'code' in r)) fail('promotions_public_v no code', 'code column leaked')
  else pass('promotions_public_v readable', publicOffers.map((o) => o.offer_label_en || o.name_en).join(' | '))

  const { data: stores, error: se } = await sb
    .from('stores')
    .select(
      'id, slug, store_type, is_verified, is_active, open_status, delivery_fee_amount, min_order_amount',
    )
    .eq('is_active', true)
    .eq('is_verified', true)
    .is('deleted_at', null)
    .neq('store_type', 'kennel')
  if (se) throw new Error(se.message)
  const hasKennel = (stores || []).some((s) => s.store_type === 'kennel')
  if (!stores?.length || hasKennel) fail('browse stores', `count=${stores?.length} kennel=${hasKennel}`)
  else pass('browse stores', `${stores.length} stores`)

  const kitchen =
    stores.find((s) => s.slug === 'paws-kitchen') ||
    stores.find((s) => s.store_type === 'pet_kitchen')
  if (!kitchen) throw new Error('no pet_kitchen store')
  if (kitchen.open_status === 'closed') fail('store open', kitchen.open_status)
  else pass('store open', kitchen.open_status)

  const { data: products, error: pe } = await sb
    .from('products')
    .select('id, slug, name_en, price_amount, options, is_available')
    .eq('store_id', kitchen.id)
    .eq('is_available', true)
    .eq('is_draft', false)
    .is('deleted_at', null)
  if (pe) throw new Error(pe.message)
  const withOpts = (products || []).find((p) => p.options?.groups?.length)
  if (!withOpts) fail('products with options', 'none found')
  else {
    const group = withOpts.options.groups[0]
    pass(
      'products with options',
      `${withOpts.slug} group=${group.key} choices=${(group.choices || []).map((c) => c.key).join('/')}`,
    )
  }

  const { data: addresses, error: ade } = await sb
    .from('addresses')
    .select('id, label, out_of_zone')
    .eq('profile_id', uid)
    .is('deleted_at', null)
  if (ade) throw new Error(ade.message)
  const address = (addresses || []).find((a) => !a.out_of_zone) || addresses?.[0]
  if (!address) throw new Error('no address')
  pass('address', `${address.label} outOfZone=${address.out_of_zone}`)

  const { data: walletBefore } = await sb
    .from('wallets')
    .select('balance_amount')
    .eq('profile_id', uid)
    .maybeSingle()
  const bal0 = egp(walletBefore?.balance_amount)
  pass('wallet balance', `${bal0} EGP`)

  let { data: cart } = await sb
    .from('carts')
    .select('id')
    .eq('profile_id', uid)
    .is('deleted_at', null)
    .maybeSingle()
  if (!cart) {
    const { data: created, error: ce } = await sb
      .from('carts')
      .insert({ profile_id: uid })
      .select('id')
      .single()
    if (ce) throw new Error(ce.message)
    cart = created
  }

  await clearCartItems(cart.id)

  const choice = withOpts.options.groups[0].choices[0]
  const selectedOptions = { [withOpts.options.groups[0].key]: choice.key }
  const unit = withOpts.price_amount + (choice.price_delta_amount || 0)
  const qty = Math.max(1, Math.ceil((Math.max(kitchen.min_order_amount || 0, 15000) + 5000) / unit))

  const { error: ie } = await sb.from('cart_items').insert({
    cart_id: cart.id,
    product_id: withOpts.id,
    qty,
    options: selectedOptions,
    unit_price_amount: unit,
  })
  if (ie) fail('add cart item with options', ie.message)
  else pass('add cart item with options', `qty=${qty} options=${JSON.stringify(selectedOptions)}`)

  await sb
    .from('carts')
    .update({ store_id: kitchen.id, promo_code: null, promo_id: null })
    .eq('id', cart.id)

  const subtotalAmount = unit * qty

  // Valid promo
  const { data: validPreview, error: vpErr } = await sb.rpc('preview_promo', {
    p_code: 'petze30',
    p_store_id: kitchen.id,
    p_subtotal_amount: subtotalAmount,
  })
  if (vpErr) fail('preview valid promo', vpErr.message)
  else if (!validPreview?.valid) fail('preview valid promo', JSON.stringify(validPreview))
  else pass('preview valid promo', `discount=${validPreview.discount_amount} label=${validPreview.label}`)

  // Invalid promo
  const { data: badPreview, error: bpErr } = await sb.rpc('preview_promo', {
    p_code: 'NOPE999',
    p_store_id: kitchen.id,
    p_subtotal_amount: subtotalAmount,
  })
  if (bpErr) fail('preview invalid promo', bpErr.message)
  else if (badPreview?.valid) fail('preview invalid promo', 'unexpectedly valid')
  else pass('preview invalid promo', badPreview?.reason || 'invalid')

  // Expired promo
  const { data: expPreview, error: epErr } = await sb.rpc('preview_promo', {
    p_code: 'OLD10',
    p_store_id: kitchen.id,
    p_subtotal_amount: subtotalAmount,
  })
  if (epErr) fail('preview expired promo', epErr.message)
  else if (expPreview?.valid) fail('preview expired promo', 'unexpectedly valid')
  else if (!/expired/i.test(expPreview?.reason || '')) {
    fail('preview expired promo', expPreview?.reason || 'wrong reason')
  } else pass('preview expired promo', expPreview.reason)

  await sb
    .from('carts')
    .update({ store_id: kitchen.id, promo_code: 'PETZE30', promo_id: null })
    .eq('id', cart.id)

  const { data: cashOrderId, error: cashErr } = await sb.rpc('place_order', {
    p_address_id: address.id,
    p_fulfillment: 'delivery',
    p_payment_method: 'cash',
    p_promo_code: 'PETZE30',
    p_pet_id: null,
    p_customer_note: '4c cash test',
    p_scheduled_for: null,
  })
  if (cashErr) fail('checkout cash + promo', cashErr.message)
  else {
    const { data: cashOrder } = await sb
      .from('orders')
      .select('id, number, total_amount, discount_amount, promo_code')
      .eq('id', cashOrderId)
      .single()
    pass(
      'checkout cash + promo',
      `#${cashOrder?.number} total=${egp(cashOrder?.total_amount)} disc=${egp(cashOrder?.discount_amount)}`,
    )
  }

  // Wallet: insufficient then success on pharmacy ear drops
  const pharmacy = stores.find((s) => s.slug === 'nile-pharmacy')
  const { data: cheap } = await sb
    .from('products')
    .select('id, slug, price_amount, requires_prescription')
    .eq('store_id', pharmacy.id)
    .eq('slug', 'np-ear')
    .single()

  await clearCartItems(cart.id)
  await sb.from('cart_items').insert({
    cart_id: cart.id,
    product_id: cheap.id,
    qty: 5,
    options: {},
    unit_price_amount: cheap.price_amount,
  })
  await sb
    .from('carts')
    .update({ store_id: pharmacy.id, promo_code: null, promo_id: null })
    .eq('id', cart.id)
  const { error: insuffErr } = await sb.rpc('place_order', {
    p_address_id: address.id,
    p_fulfillment: 'delivery',
    p_payment_method: 'wallet',
  })
  if (/insufficient wallet/i.test(insuffErr?.message || '')) pass('error: insufficient wallet')
  else fail('error: insufficient wallet', insuffErr?.message || 'no error')

  await clearCartItems(cart.id)
  await sb.from('cart_items').insert({
    cart_id: cart.id,
    product_id: cheap.id,
    qty: 1,
    options: {},
    unit_price_amount: cheap.price_amount,
  })
  await sb
    .from('carts')
    .update({ store_id: pharmacy.id, promo_code: null, promo_id: null })
    .eq('id', cart.id)

  const { data: walletOrderId, error: walletErr } = await sb.rpc('place_order', {
    p_address_id: address.id,
    p_fulfillment: 'delivery',
    p_payment_method: 'wallet',
    p_customer_note: '4c wallet test',
  })
  if (walletErr) fail('checkout wallet', walletErr.message)
  else {
    const { data: wOrder } = await sb
      .from('orders')
      .select('number, total_amount')
      .eq('id', walletOrderId)
      .single()
    const { data: walletAfter } = await sb
      .from('wallets')
      .select('balance_amount')
      .eq('profile_id', uid)
      .maybeSingle()
    const bal1 = egp(walletAfter?.balance_amount)
    const charged = bal0 - bal1
    if (charged !== egp(wOrder?.total_amount)) {
      fail('checkout wallet', `debited ${charged} vs total ${egp(wOrder?.total_amount)}`)
    } else {
      pass('checkout wallet', `#${wOrder?.number} ${bal0}→${bal1}`)
    }

    const { error: cancelErr } = await sb.rpc('transition_order_status', {
      p_order_id: walletOrderId,
      p_to_status: 'cancelled',
      p_note: 'Cancelled by customer (4c test)',
    })
    if (cancelErr) fail('cancel new order', cancelErr.message)
    else {
      const { data: walletRefund } = await sb
        .from('wallets')
        .select('balance_amount')
        .eq('profile_id', uid)
        .maybeSingle()
      const bal2 = egp(walletRefund?.balance_amount)
      if (bal2 !== bal0) fail('wallet refund on cancel', `expected ${bal0} got ${bal2}`)
      else pass('cancel new order (wallet refunded)', `wallet ${bal2} EGP`)
    }
  }

  // Pharmacy Rx order + submit_prescription
  const { data: amox } = await sb
    .from('products')
    .select('id, price_amount, requires_prescription')
    .eq('store_id', pharmacy.id)
    .eq('slug', 'np-amox')
    .single()
  await clearCartItems(cart.id)
  await sb.from('cart_items').insert({
    cart_id: cart.id,
    product_id: amox.id,
    qty: 1,
    options: {},
    unit_price_amount: amox.price_amount,
  })
  await sb
    .from('carts')
    .update({ store_id: pharmacy.id, promo_code: null, promo_id: null })
    .eq('id', cart.id)
  const { data: rxOrderId, error: rxPlaceErr } = await sb.rpc('place_order', {
    p_address_id: address.id,
    p_fulfillment: 'delivery',
    p_payment_method: 'cash',
  })
  if (rxPlaceErr) fail('pharmacy order for Rx', rxPlaceErr.message)
  else {
    const { data: beforeRx } = await sb
      .from('orders')
      .select('requires_prescription, prescription_id')
      .eq('id', rxOrderId)
      .single()
    if (!beforeRx?.requires_prescription) {
      fail('pharmacy order for Rx', 'requires_prescription=false')
    } else {
      pass('pharmacy order for Rx', `order=${rxOrderId}`)
    }

    // Direct insert should still be possible via RLS historically, but app must use RPC.
    // Verify submit_prescription path.
    const { data: submitted, error: subErr } = await sb.rpc('submit_prescription', {
      p_order_id: rxOrderId,
      p_image_urls: ['/photos/clinic1.jpg'],
      p_pet_id: null,
      p_notes: '4c rx upload',
    })
    if (subErr) fail('submit_prescription', subErr.message)
    else {
      const rxId = submitted?.prescription_id
      const { data: afterRx } = await sb
        .from('orders')
        .select('prescription_id')
        .eq('id', rxOrderId)
        .single()
      const { data: rxRow } = await sb
        .from('prescriptions')
        .select('id, status, image_urls, items')
        .eq('id', afterRx.prescription_id)
        .single()
      if (afterRx?.prescription_id !== rxId && !afterRx?.prescription_id) {
        fail('submit_prescription', 'not attached')
      } else if (rxRow?.status !== 'pending') {
        fail('submit_prescription status', rxRow?.status)
      } else if (!rxRow?.items?.length) {
        fail('submit_prescription items', 'empty')
      } else {
        pass(
          'submit_prescription',
          `status=${rxRow.status} images=${rxRow.image_urls?.length} items=${rxRow.items.length}`,
        )
      }
    }
  }

  const { data: history, error: he } = await sb
    .from('orders')
    .select('id')
    .eq('customer_id', uid)
    .is('deleted_at', null)
  if (he) fail('view order history', he.message)
  else pass('view order history', `${history.length} orders`)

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
