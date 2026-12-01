/**
 * Phase 4f smoke:
 * jana messages nour about listing → nour replies → nour blocks (jana can't send)
 * → jana reviews a delivered order → notifications list + mark read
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
  const jana = client()
  const nour = client()

  const { error: jErr } = await jana.auth.signInWithPassword({
    email: 'jana@petze.app',
    password: 'petze123',
  })
  if (jErr) throw new Error(jErr.message)
  pass('login as jana')

  const { data: listing, error: lErr } = await jana
    .from('listings_public_v')
    .select('id, slug, seller_profile_id')
    .eq('slug', 'golden')
    .maybeSingle()
  if (lErr || !listing) throw new Error(lErr?.message || 'golden listing missing')

  // Start / resume conversation about the listing
  const { data: conv, error: cErr } = await jana.rpc('start_conversation', {
    p_listing_id: listing.id,
    p_store_id: null,
    p_provider_id: null,
    p_profile_id: null,
  })
  if (cErr || !conv?.id) fail('start conversation listing', cErr?.message || 'no conv')
  else pass('start conversation listing', conv.id)

  const convId = conv.id
  const { data: msg1, error: m1Err } = await jana.rpc('send_message', {
    p_conversation_id: convId,
    p_message_type: 'text',
    p_body: 'Hi Nour — still available? (4f test)',
    p_photo_url: null,
    p_payload: {},
  })
  if (m1Err) fail('jana sends message', m1Err.message)
  else pass('jana sends message', msg1?.id)

  // Peer card via profiles_public_v
  const { data: peerCard } = await jana
    .from('profiles_public_v')
    .select('id, display_name')
    .eq('id', listing.seller_profile_id)
    .maybeSingle()
  if (!peerCard?.display_name) fail('seller via profiles_public_v', 'missing')
  else pass('seller via profiles_public_v', peerCard.display_name)

  // Nour replies
  const { error: nErr } = await nour.auth.signInWithPassword({
    email: 'nour@petze.app',
    password: 'petze123',
  })
  if (nErr) throw new Error(nErr.message)
  pass('login as nour')

  const { data: msg2, error: m2Err } = await nour.rpc('send_message', {
    p_conversation_id: convId,
    p_message_type: 'text',
    p_body: 'Yes! Free this weekend. (4f reply)',
    p_photo_url: null,
    p_payload: {},
  })
  if (m2Err) fail('nour replies', m2Err.message)
  else pass('nour replies', msg2?.id)

  // Nour blocks jana
  const nourUid = (await nour.auth.getUser()).data.user.id
  const { error: blockErr } = await nour
    .from('conversation_participants')
    .update({ is_blocked: true })
    .eq('conversation_id', convId)
    .eq('profile_id', nourUid)
  if (blockErr) fail('nour blocks jana', blockErr.message)
  else pass('nour blocks jana')

  const { error: blockedSend } = await jana.rpc('send_message', {
    p_conversation_id: convId,
    p_message_type: 'text',
    p_body: 'Should fail — blocked',
    p_photo_url: null,
    p_payload: {},
  })
  if (!blockedSend) fail('jana blocked from sending', 'send succeeded')
  else if (!/blocked/i.test(blockedSend.message || '')) {
    fail('jana blocked from sending', blockedSend.message)
  } else pass('jana blocked from sending', blockedSend.message)

  // Unblock so other tests don't leave sticky state
  await nour
    .from('conversation_participants')
    .update({ is_blocked: false })
    .eq('conversation_id', convId)
    .eq('profile_id', nourUid)

  // Delivered order + review as jana
  const { data: stores } = await jana
    .from('stores')
    .select('id, slug')
    .eq('slug', 'paws-kitchen')
    .is('deleted_at', null)
  const kitchen = stores?.[0]
  if (!kitchen) throw new Error('paws-kitchen missing')

  const { data: address } = await jana.from('addresses').select('id').limit(1).maybeSingle()
  if (!address) throw new Error('no address')

  // Ensure cart + item (schema: carts.profile_id, cart_items.qty/options)
  const janaUid = (await jana.auth.getUser()).data.user.id
  let { data: cart } = await jana
    .from('carts')
    .select('id')
    .eq('profile_id', janaUid)
    .is('deleted_at', null)
    .maybeSingle()
  if (!cart) {
    const { data: created, error: cartErr } = await jana
      .from('carts')
      .insert({ profile_id: janaUid, store_id: kitchen.id })
      .select('id')
      .single()
    if (cartErr) throw new Error(cartErr.message)
    cart = created
  }
  await jana.from('cart_items').delete().eq('cart_id', cart.id)
  await jana.from('carts').update({ store_id: kitchen.id, promo_code: null }).eq('id', cart.id)

  const { data: products, error: prodErr } = await jana
    .from('products')
    .select('id, price_amount, options')
    .eq('store_id', kitchen.id)
    .eq('is_available', true)
    .eq('is_draft', false)
    .is('deleted_at', null)
  if (prodErr) throw new Error(prodErr.message)
  const product = (products || []).find((p) => p.options?.groups?.length) || products?.[0]
  if (!product) throw new Error('no kitchen product')

  const group = product.options?.groups?.[0]
  const choice = group?.choices?.[0]
  const selectedOptions = group && choice ? { [group.key]: choice.key } : {}
  const unit = product.price_amount + (choice?.price_delta_amount || 0)

  const { error: itemErr } = await jana.from('cart_items').insert({
    cart_id: cart.id,
    product_id: product.id,
    qty: 2,
    options: selectedOptions,
    unit_price_amount: unit,
  })
  if (itemErr) throw new Error(itemErr.message)

  const { data: orderId, error: poErr } = await jana.rpc('place_order', {
    p_address_id: address.id,
    p_fulfillment: 'delivery',
    p_payment_method: 'cash',
    p_promo_code: null,
    p_pet_id: null,
    p_customer_note: '4f review order',
    p_scheduled_for: null,
  })
  if (poErr) fail('place order for review', poErr.message)
  else pass('place order for review', orderId)

  // Vendor transitions to delivered
  const vendor = client()
  const { error: vErr } = await vendor.auth.signInWithPassword({
    email: 'kitchen@pawskitchen.eg',
    password: 'petze123',
  })
  if (vErr) throw new Error(vErr.message)

  for (const status of ['preparing', 'ready', 'out', 'delivered']) {
    const { error: tErr } = await vendor.rpc('transition_order_status', {
      p_order_id: orderId,
      p_to_status: status,
    })
    if (tErr) {
      fail(`transition → ${status}`, tErr.message)
      break
    }
  }
  const { data: delivered } = await jana
    .from('orders')
    .select('id, status, store_id')
    .eq('id', orderId)
    .maybeSingle()
  if (delivered?.status !== 'delivered') fail('order delivered', delivered?.status || 'missing')
  else pass('order delivered', delivered.id)

  const { data: review, error: rErr } = await jana.rpc('create_review', {
    p_target_type: 'store',
    p_target_id: kitchen.id,
    p_rating: 5,
    p_body: 'Great meal — 4f live review',
    p_tags: ['Fresh', 'On time'],
    p_photo_urls: [],
    p_anonymous: false,
    p_order_id: orderId,
  })
  if (rErr) fail('jana reviews delivered order', rErr.message)
  else pass('jana reviews delivered order', review?.id)

  // Notifications: insert for self + list + mark read
  const { data: notif, error: nInsErr } = await jana
    .from('notifications')
    .insert({
      profile_id: janaUid,
      channel: 'in_app',
      category: 'orders',
      title_en: '4f test notification',
      body_en: 'Your order was delivered',
      link_path: '/orders',
      is_urgent: false,
      is_read: false,
    })
    .select('id, is_read')
    .single()
  if (nInsErr) fail('insert notification', nInsErr.message)
  else pass('insert notification', notif.id)

  const { data: notifs, error: listErr } = await jana
    .from('notifications')
    .select('id, is_read, title_en')
    .eq('profile_id', janaUid)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (listErr) fail('notifications list', listErr.message)
  else if (!notifs?.some((n) => n.id === notif.id)) fail('notifications list', 'missing new')
  else pass('notifications list', `${notifs.length} items`)

  const { error: markErr } = await jana
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notif.id)
    .eq('profile_id', janaUid)
  if (markErr) fail('mark notification read', markErr.message)
  else {
    const { data: check } = await jana
      .from('notifications')
      .select('is_read')
      .eq('id', notif.id)
      .maybeSingle()
    if (!check?.is_read) fail('mark notification read', 'still unread')
    else pass('mark notification read')
  }

  // Settings: own profile notifications_allowed
  const { data: settingsRow, error: sErr } = await jana
    .from('profiles')
    .select('notifications_allowed')
    .eq('id', janaUid)
    .maybeSingle()
  if (sErr) fail('notification settings (own profile)', sErr.message)
  else pass('notification settings (own profile)', `allowed=${settingsRow?.notifications_allowed}`)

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
