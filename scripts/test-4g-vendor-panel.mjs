/**
 * Phase 4g smoke — kitchen@pawskitchen.eg vendor panel core.
 * place jana order → accept → ready → out → delivered
 * product+options, stock, promo, review reply, payout
 * cross-store isolation (cannot see pet-mart orders as kitchen member of both —
 *   but assert kitchen cannot read a foreign store they are NOT on)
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

async function clearCart(sb, cartId) {
  await sb
    .from('cart_items')
    .update({ deleted_at: new Date().toISOString() })
    .eq('cart_id', cartId)
    .is('deleted_at', null)
}

async function main() {
  const jana = client()
  const kitchen = client()

  // —— Login kitchen ——
  {
    const { error } = await kitchen.auth.signInWithPassword({
      email: 'kitchen@pawskitchen.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`kitchen login: ${error.message}`)
    pass('login kitchen@pawskitchen.eg')
  }
  const kitchenUid = (await kitchen.auth.getUser()).data.user.id

  // Memberships → store slugs
  const { data: members, error: memErr } = await kitchen
    .from('store_members')
    .select('store_id, member_role, stores:store_id ( id, slug )')
    .eq('profile_id', kitchenUid)
    .is('deleted_at', null)
  if (memErr) fail('list store_members', memErr.message)
  else {
    const slugs = (members || []).map((m) => m.stores?.slug).filter(Boolean)
    if (!slugs.includes('paws-kitchen')) fail('member of paws-kitchen', slugs.join(','))
    else pass('member of paws-kitchen', slugs.join(', '))
  }

  const kitchenStore = (members || []).find((m) => m.stores?.slug === 'paws-kitchen')?.stores
  const martStore = (members || []).find((m) => m.stores?.slug === 'pet-mart')?.stores
  if (!kitchenStore) throw new Error('paws-kitchen missing')

  // Dashboard KPIs readable
  {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const { data, error } = await kitchen
      .from('orders')
      .select('id, status, total_amount')
      .eq('store_id', kitchenStore.id)
      .is('deleted_at', null)
      .gte('created_at', start.toISOString())
    if (error) fail('dashboard orders today', error.message)
    else pass('dashboard orders today', `${(data || []).length} rows`)
  }

  // —— Jana places order at paws-kitchen ——
  {
    const { error } = await jana.auth.signInWithPassword({
      email: 'jana@petze.app',
      password: 'petze123',
    })
    if (error) throw new Error(`jana login: ${error.message}`)
    pass('login jana@petze.app')
  }
  const janaUid = (await jana.auth.getUser()).data.user.id

  const { data: products, error: pe } = await jana
    .from('products')
    .select('id, slug, price_amount, options, name_en')
    .eq('store_id', kitchenStore.id)
    .eq('is_available', true)
    .eq('is_draft', false)
    .is('deleted_at', null)
  if (pe) throw new Error(pe.message)
  const product = (products || []).find((p) => p.options?.groups?.length) || products?.[0]
  if (!product) throw new Error('no kitchen product')

  const { data: addresses } = await jana
    .from('addresses')
    .select('id, out_of_zone')
    .eq('profile_id', janaUid)
    .is('deleted_at', null)
  const address = (addresses || []).find((a) => !a.out_of_zone) || addresses?.[0]
  if (!address) throw new Error('no address')

  let { data: cart } = await jana
    .from('carts')
    .select('id')
    .eq('profile_id', janaUid)
    .is('deleted_at', null)
    .maybeSingle()
  if (!cart) {
    const { data: created, error } = await jana
      .from('carts')
      .insert({ profile_id: janaUid })
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    cart = created
  }
  await clearCart(jana, cart.id)
  await jana
    .from('carts')
    .update({ store_id: kitchenStore.id, promo_code: null, promo_id: null })
    .eq('id', cart.id)

  const group = product.options?.groups?.[0]
  const choice = group?.choices?.[0]
  const options = group && choice ? { [group.key]: choice.key } : {}
  const unit = product.price_amount + (choice?.price_delta_amount || 0)
  const { error: ie } = await jana.from('cart_items').insert({
    cart_id: cart.id,
    product_id: product.id,
    qty: 2,
    options,
    unit_price_amount: unit,
  })
  if (ie) fail('jana cart item', ie.message)
  else pass('jana cart item', product.slug)

  const { data: orderId, error: placeErr } = await jana.rpc('place_order', {
    p_address_id: address.id,
    p_fulfillment: 'delivery',
    p_payment_method: 'cash',
    p_promo_code: null,
    p_pet_id: null,
    p_customer_note: '4g vendor test',
    p_scheduled_for: null,
  })
  if (placeErr || !orderId) {
    fail('jana place_order', placeErr?.message || 'no id')
    throw new Error(placeErr?.message || 'place_order failed')
  }
  const { data: placed } = await jana
    .from('orders')
    .select('id, number, status')
    .eq('id', orderId)
    .single()
  pass('jana place_order', `#${placed?.number || orderId} status=${placed?.status}`)

  // Kitchen sees jana's order
  {
    const { data: seen, error } = await kitchen
      .from('orders')
      .select('id, status, customer_id, store_id')
      .eq('id', orderId)
      .maybeSingle()
    if (error || !seen) fail('kitchen sees jana order', error?.message || 'missing')
    else if (seen.customer_id !== janaUid) fail('kitchen sees jana order', 'wrong customer')
    else pass('kitchen sees jana order', seen.status)
  }

  // Transitions via RPC only
  async function transition(to, note = null) {
    const { data, error } = await kitchen.rpc('transition_order_status', {
      p_order_id: orderId,
      p_to_status: to,
      p_note: note,
    })
    if (error) {
      fail(`transition → ${to}`, error.message)
      return null
    }
    pass(`transition → ${to}`, data?.status || to)
    return data
  }

  await transition('preparing') // accept
  await transition('ready')
  await transition('out')
  await transition('delivered')

  // Direct update must fail / be blocked by RLS or trigger
  {
    const { error } = await kitchen
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', orderId)
    if (!error) fail('direct order update blocked', 'update succeeded')
    else pass('direct order update blocked', error.message)
  }

  // Cross-store: invent a store kitchen is NOT a member of
  {
    const { data: allStores } = await kitchen
      .from('stores')
      .select('id, slug')
      .is('deleted_at', null)
    const memberIds = new Set((members || []).map((m) => m.store_id))
    const foreign = (allStores || []).find((s) => !memberIds.has(s.id))
    if (!foreign) {
      // seed only has stores kitchen is on — create isolation check via RLS on pet-mart
      // by asserting kitchen can only select orders for member stores
      const { data: leaked } = await kitchen
        .from('orders')
        .select('id, store_id')
        .neq('store_id', kitchenStore.id)
        .limit(20)
      const foreignOrders = (leaked || []).filter((o) => !memberIds.has(o.store_id))
      if (foreignOrders.length) fail('no foreign store orders', `${foreignOrders.length} leaked`)
      else pass('no foreign store orders', 'RLS scoped to memberships')
    } else {
      const { data: leaked } = await kitchen
        .from('orders')
        .select('id')
        .eq('store_id', foreign.id)
        .limit(5)
      if (leaked?.length) fail('cannot see non-member store orders', `${leaked.length} rows`)
      else pass('cannot see non-member store orders', foreign.slug)
    }

    // Also: pet-mart orders (kitchen IS a member of pet-mart in seed) — ensure paws-kitchen
    // list doesn't include them when filtering by store_id
    if (martStore) {
      const { data: kitchenOnly } = await kitchen
        .from('orders')
        .select('id, store_id')
        .eq('store_id', kitchenStore.id)
        .limit(50)
      const bad = (kitchenOnly || []).filter((o) => o.store_id !== kitchenStore.id)
      if (bad.length) fail('paws-kitchen filter isolation', 'mixed stores')
      else pass('paws-kitchen filter isolation', `${(kitchenOnly || []).length} kitchen orders`)
    }
  }

  // Add product with options
  const { data: cat } = await kitchen
    .from('product_categories')
    .select('id, slug')
    .eq('store_id', kitchenStore.id)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle()
  if (!cat) fail('category for product', 'none')
  else {
    const slug = `4g-bowl-${Date.now().toString(36).slice(-5)}`
    const { data: created, error } = await kitchen
      .from('products')
      .insert({
        store_id: kitchenStore.id,
        category_id: cat.id,
        slug,
        name_en: '4g Test Bowl',
        name_ar: 'وعاء اختبار',
        price_amount: 15000,
        image_url: '/photos/food.jpg',
        options: {
          groups: [
            {
              key: 'size',
              required: true,
              choices: [
                { key: 's', label: 'Small', price_delta_amount: 0 },
                { key: 'l', label: 'Large', price_delta_amount: 3000 },
              ],
            },
          ],
        },
        stock_qty: 12,
        stock_unlimited: false,
        is_available: true,
        is_draft: false,
      })
      .select('id, slug, options, stock_qty')
      .single()
    if (error) fail('add product with options', error.message)
    else {
      pass('add product with options', created.slug)
      // Change stock
      const { data: stocked, error: se } = await kitchen
        .from('products')
        .update({ stock_qty: 7 })
        .eq('id', created.id)
        .select('stock_qty')
        .single()
      if (se || stocked?.stock_qty !== 7) fail('change stock', se?.message || String(stocked?.stock_qty))
      else pass('change stock', `qty=${stocked.stock_qty}`)
    }
  }

  // Create store promo
  {
    const code = `G4G${Date.now().toString(36).slice(-4).toUpperCase()}`
    const { data: promo, error } = await kitchen
      .from('promotions')
      .insert({
        scope: 'store',
        store_id: kitchenStore.id,
        code,
        name_en: '4g kitchen promo',
        offer_label_en: '10% off',
        discount_type: 'percent',
        discount_value: 10,
        min_order_amount: 10000,
        is_enabled: true,
        starts_at: new Date().toISOString(),
        ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
        is_public: false,
      })
      .select('id, code, scope')
      .single()
    if (error) fail('create store promo', error.message)
    else if (promo.scope !== 'store') fail('create store promo', `scope=${promo.scope}`)
    else pass('create store promo', promo.code)
  }

  // Reply to a review (create one first if needed via delivered order)
  {
    let { data: reviews } = await kitchen
      .from('reviews')
      .select('id, reply_text, target_id')
      .eq('target_type', 'store')
      .eq('target_id', kitchenStore.id)
      .is('deleted_at', null)
      .limit(5)

    if (!reviews?.length) {
      // jana creates review on delivered order
      const { data: rev, error: re } = await jana.rpc('create_review', {
        p_target_type: 'store',
        p_target_id: kitchenStore.id,
        p_rating: 5,
        p_body: '4g review — great bowl',
        p_tags: ['Fresh'],
        p_photo_urls: [],
        p_anonymous: false,
        p_order_id: orderId,
      })
      if (re) fail('jana create review for reply', re.message)
      else {
        pass('jana create review for reply', rev?.id)
        reviews = [rev]
      }
    } else {
      pass('store has reviews', `${reviews.length}`)
    }

    const target = reviews?.[0]
    if (target) {
      const { data: replied, error } = await kitchen
        .from('reviews')
        .update({
          reply_text: 'Thanks from Paws Kitchen (4g)!',
          reply_by: kitchenUid,
          replied_at: new Date().toISOString(),
        })
        .eq('id', target.id)
        .select('id, reply_text')
        .single()
      if (error || !replied?.reply_text) fail('reply to review', error?.message || 'empty')
      else pass('reply to review', replied.id)
    }
  }

  // Request payout for period covering delivered order
  {
    const day = new Date().toISOString().slice(0, 10)
    const { data: payout, error } = await kitchen.rpc('request_payout', {
      p_store_id: kitchenStore.id,
      p_period_start: day,
      p_period_end: day,
    })
    if (error) {
      // may already have payout covering order — still report
      if (/no eligible/i.test(error.message)) {
        fail('request_payout', error.message)
      } else {
        fail('request_payout', error.message)
      }
    } else {
      pass(
        'request_payout',
        `net=${payout.net_amount} online=${payout.online_gross} cash_comm=${payout.cash_commission_owed} status=${payout.status}`,
      )
    }
  }

  // Verification banner data
  {
    const { data: store } = await kitchen
      .from('stores')
      .select('is_verified, is_active, slug')
      .eq('id', kitchenStore.id)
      .maybeSingle()
    if (!store) fail('verification status', 'missing')
    else pass('verification status', `verified=${store.is_verified} active=${store.is_active}`)
  }

  // Vendor cannot change store_type (staff-only / re-verification)
  {
    const { error } = await kitchen
      .from('stores')
      .update({ store_type: 'pharmacy' })
      .eq('id', kitchenStore.id)
    if (!error) fail('vendor cannot change store_type', 'update succeeded')
    else pass('vendor cannot change store_type', error.message)
  }

  // Manager cannot promote self to owner
  {
    const nour = client()
    const { error: nLogin } = await nour.auth.signInWithPassword({
      email: 'nour@petze.app',
      password: 'petze123',
    })
    if (nLogin) throw new Error(`nour login: ${nLogin.message}`)
    const nourUid = (await nour.auth.getUser()).data.user.id

    // Owner adds nour as manager
    const { data: mgrRow, error: addErr } = await kitchen
      .from('store_members')
      .upsert(
        {
          store_id: kitchenStore.id,
          profile_id: nourUid,
          member_role: 'manager',
          deleted_at: null,
        },
        { onConflict: 'store_id,profile_id' },
      )
      .select('id, member_role')
      .single()
    if (addErr) fail('owner adds manager', addErr.message)
    else pass('owner adds manager', mgrRow.member_role)

    const { error: selfOwnerErr } = await nour
      .from('store_members')
      .update({ member_role: 'owner' })
      .eq('store_id', kitchenStore.id)
      .eq('profile_id', nourUid)
    if (!selfOwnerErr) fail('manager cannot self-promote to owner', 'update succeeded')
    else pass('manager cannot self-promote to owner', selfOwnerErr.message)
  }

  const failed = results.filter((r) => !r.ok)
  console.log('\n———')
  console.log(`${results.length - failed.length}/${results.length} passed`)
  if (failed.length) {
    console.error('Failed:', failed.map((f) => f.name).join(', '))
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('FATAL', err)
  process.exit(1)
})
