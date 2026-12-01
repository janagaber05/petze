/**
 * Phase 4c — Cart (live Supabase). Display prices are hints; place_order recomputes.
 */
import { getSupabase } from '../lib/supabase.js'
import { egp, isUuid, resolveProductId, resolveStoreId } from './stores.service.js'

async function requireUserId() {
  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  const uid = data?.session?.user?.id
  if (!uid) throw new Error('not_authenticated')
  return uid
}

function lineKey(productId, options) {
  return `${productId}::${JSON.stringify(options || {})}`
}

async function ensureCart(ownerId) {
  const supabase = getSupabase()
  const { data: existing, error } = await supabase
    .from('carts')
    .select('id, profile_id, store_id, promo_id, promo_code, currency')
    .eq('profile_id', ownerId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (existing) return existing

  const { data: created, error: ce } = await supabase
    .from('carts')
    .insert({ profile_id: ownerId })
    .select('id, profile_id, store_id, promo_id, promo_code, currency')
    .single()
  if (ce) throw new Error(ce.message)
  return created
}

function mapCartItem(row, product) {
  const options = row.options && typeof row.options === 'object' ? row.options : {}
  const productId = product?.slug || row.product_id
  return {
    key: lineKey(productId, options),
    productId,
    productUuid: row.product_id,
    name: product
      ? product.name_en || product.name
      : 'Item',
    image: product?.image_url || '/photos/food.jpg',
    options,
    note: row.note || '',
    qty: row.qty,
    unitPrice: egp(row.unit_price_amount),
    rowId: row.id,
  }
}

/**
 * UI cart shape: { storeId (slug), storeUuid, items, promoCode }
 */
export async function getCart({ locale = 'en' } = {}) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const cart = await ensureCart(ownerId)
  if (!cart.store_id) {
    return { storeId: null, storeUuid: null, items: [], promoCode: cart.promo_code || null }
  }

  const [{ data: store }, { data: items, error: ie }] = await Promise.all([
    supabase.from('stores').select('id, slug').eq('id', cart.store_id).maybeSingle(),
    supabase
      .from('cart_items')
      .select('id, cart_id, product_id, qty, options, unit_price_amount, note')
      .eq('cart_id', cart.id)
      .is('deleted_at', null),
  ])
  if (ie) throw new Error(ie.message)

  const productIds = (items || []).map((i) => i.product_id)
  const { data: products } = productIds.length
    ? await supabase
        .from('products')
        .select('id, slug, name_en, name_ar, image_url')
        .in('id', productIds)
    : { data: [] }
  const productMap = new Map((products || []).map((p) => [p.id, p]))

  return {
    storeId: store?.slug || cart.store_id,
    storeUuid: cart.store_id,
    items: (items || []).map((row) => mapCartItem(row, productMap.get(row.product_id))),
    promoCode: cart.promo_code || null,
  }
}

export async function clearCart() {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const cart = await ensureCart(ownerId)
  await supabase
    .from('cart_items')
    .update({ deleted_at: new Date().toISOString() })
    .eq('cart_id', cart.id)
    .is('deleted_at', null)
  const { error } = await supabase
    .from('carts')
    .update({ store_id: null, promo_id: null, promo_code: null })
    .eq('id', cart.id)
  if (error) throw new Error(error.message)
  return { storeId: null, storeUuid: null, items: [], promoCode: null }
}

/**
 * Replace entire cart contents (used when switching store / committing UI cart).
 * @param {{ storeId: string, items: Array, promoCode?: string|null }} uiCart
 */
export async function syncCart(uiCart) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const cart = await ensureCart(ownerId)

  if (!uiCart?.storeId || !uiCart.items?.length) {
    return clearCart()
  }

  const storeUuid = (await resolveStoreId(uiCart.storeId)) || uiCart.storeUuid
  if (!storeUuid) throw new Error('store_not_found')

  // Soft-delete existing lines
  await supabase
    .from('cart_items')
    .update({ deleted_at: new Date().toISOString() })
    .eq('cart_id', cart.id)
    .is('deleted_at', null)

  const rows = []
  for (const line of uiCart.items) {
    const productUuid =
      line.productUuid ||
      (await resolveProductId(storeUuid, line.productId))
    if (!productUuid) continue
    rows.push({
      cart_id: cart.id,
      product_id: productUuid,
      qty: Math.max(1, Number(line.qty) || 1),
      options: line.options && typeof line.options === 'object' ? line.options : {},
      unit_price_amount: Math.round(Number(line.unitPrice || 0) * 100),
      note: line.note || null,
    })
  }

  if (rows.length) {
    const { error: ie } = await supabase.from('cart_items').insert(rows)
    if (ie) throw new Error(ie.message)
  }

  const promoCode = uiCart.promoCode || null
  // promo_id stays null for customers — place_order resolves the code server-side
  const { error } = await supabase
    .from('carts')
    .update({
      store_id: storeUuid,
      promo_code: promoCode,
      promo_id: null,
    })
    .eq('id', cart.id)
  if (error) throw new Error(error.message)

  return getCart()
}

export async function setCartPromo(promoCode) {
  const supabase = getSupabase()
  const ownerId = await requireUserId()
  const cart = await ensureCart(ownerId)
  const code = promoCode ? String(promoCode).trim().toUpperCase() : null
  if (code && cart.store_id) {
    const { data: items } = await supabase
      .from('cart_items')
      .select('qty, unit_price_amount')
      .eq('cart_id', cart.id)
      .is('deleted_at', null)
    const subtotalEgp = (items || []).reduce(
      (s, r) => s + egp(r.unit_price_amount) * r.qty,
      0,
    )
    const preview = await previewPromo(code, { storeId: cart.store_id, subtotalEgp })
    if (!preview.ok) {
      const err = new Error(preview.error || 'invalid promo code')
      err.code = preview.error
      throw err
    }
  }
  const { error } = await supabase
    .from('carts')
    .update({ promo_code: code, promo_id: null })
    .eq('id', cart.id)
  if (error) throw new Error(error.message)
  return getCart()
}

/**
 * Preview a promo via preview_promo RPC only (customers cannot read promotions).
 * place_order remains authoritative at checkout.
 */
export async function previewPromo(code, { storeId, subtotalEgp = 0 } = {}) {
  const raw = String(code || '').trim()
  if (!raw) return { ok: false, error: 'invalid promo code' }
  const supabase = getSupabase()

  let storeUuid = storeId
  if (storeId && !isUuid(storeId)) {
    storeUuid = await resolveStoreId(storeId)
  }
  if (!storeUuid) return { ok: false, error: 'store required' }

  const { data, error } = await supabase.rpc('preview_promo', {
    p_code: raw,
    p_store_id: storeUuid,
    p_subtotal_amount: Math.round(Number(subtotalEgp || 0) * 100),
  })
  if (error) throw new Error(error.message)

  const row = data && typeof data === 'object' ? data : null
  if (!row?.valid) {
    return { ok: false, error: row?.reason || 'invalid promo code' }
  }

  const discountPiastres = Number(row.discount_amount || 0)
  return {
    ok: true,
    code: raw.toUpperCase(),
    name: row.label || raw.toUpperCase(),
    label: row.label || raw.toUpperCase(),
    type: 'fixed',
    value: egp(discountPiastres),
    maxDiscount: null,
    discountEgp: egp(discountPiastres),
    discountType: 'fixed',
    freeDelivery: false,
  }
}

export function cartTotals(cartState) {
  const itemCount = (cartState?.items || []).reduce((sum, line) => sum + line.qty, 0)
  const subtotal = (cartState?.items || []).reduce(
    (sum, line) => sum + line.unitPrice * line.qty,
    0,
  )
  return { itemCount, subtotal }
}

export { lineKey }
