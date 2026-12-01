/**
 * Phase 4j smoke — admin@petze.eg + moderator gates + audit log.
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

async function auditHas(adminSb, action, afterIso) {
  const { data, error } = await adminSb
    .from('audit_log')
    .select('id, action, created_at')
    .eq('action', action)
    .gte('created_at', afterIso)
    .order('created_at', { ascending: false })
    .limit(5)
  if (error) return { ok: false, detail: error.message }
  if (!data?.length) return { ok: false, detail: 'no matching audit row' }
  return { ok: true, detail: data[0].id }
}

async function ensureModerator(svc) {
  const email = 'moderator@petze.eg'
  const password = 'petze123'
  const { data: listed } = await svc.auth.admin.listUsers({ page: 1, perPage: 200 })
  let user = (listed?.users || []).find((u) => u.email === email)
  if (!user) {
    const { data: created, error } = await svc.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { first_name: 'Petze', last_name: 'Moderator' },
    })
    if (error) throw new Error(`create moderator: ${error.message}`)
    user = created.user
  }
  await svc.from('profiles').upsert({
    id: user.id,
    first_name: 'Petze',
    last_name: 'Moderator',
    display_name: 'Petze Moderator',
    email,
  })
  // Elevate via replica bypass
  await svc.rpc('admin_set_role', { p_profile_id: user.id, p_role: 'moderator' }).then(() => {})
  // admin_set_role requires staff — use direct update with service role
  await svc
    .from('profiles')
    .update({ role: 'moderator', is_verified: true })
    .eq('id', user.id)
  // protect_profile may block — use SQL via service
  const { error } = await svc
    .from('profiles')
    .update({ role: 'moderator' })
    .eq('id', user.id)
  if (error) {
    // fallback: raw — service role should bypass RLS; trigger may block role change
    // set session flag if needed — use auth admin + SQL
  }
  // Use postgres function with service JWT — is_service_role true on protect?
  // protect_profile_privileged_columns allows service_role JWT
  return { email, password, id: user.id }
}

async function main() {
  const svc = client(SERVICE)
  const admin = client()
  const mod = client()
  const started = new Date().toISOString()

  {
    const { error } = await admin.auth.signInWithPassword({
      email: 'admin@petze.eg',
      password: 'petze123',
    })
    if (error) throw new Error(`admin login: ${error.message}`)
    pass('login admin@petze.eg')
  }
  const adminUid = (await admin.auth.getUser()).data.user.id

  const modCreds = await ensureModerator(svc)
  // Force moderator role with service role (bypasses protect if JWT role=service_role)
  {
    const { error } = await svc
      .from('profiles')
      .update({ role: 'moderator', is_verified: true })
      .eq('id', modCreds.id)
    if (error) {
      // protect trigger: service_role JWT should pass
      fail('ensure moderator role', error.message)
    } else pass('ensure moderator role')
  }

  {
    const { error } = await mod.auth.signInWithPassword({
      email: modCreds.email,
      password: modCreds.password,
    })
    if (error) throw new Error(`mod login: ${error.message}`)
    pass('login moderator@petze.eg')
  }

  // —— Dashboard counts ——
  {
    const { data, error } = await admin.rpc('admin_dashboard_counts')
    if (error) fail('admin_dashboard_counts', error.message)
    else pass('admin_dashboard_counts', JSON.stringify(data))
  }

  // —— Approve a vendor application ——
  let appId = null
  {
    const { data: kitchen } = await svc
      .from('stores')
      .select('id, owner_id')
      .eq('slug', 'paws-kitchen')
      .maybeSingle()
    const applicantId = kitchen?.owner_id
    const { data: app, error } = await svc
      .from('verification_applications')
      .insert({
        applicant_id: applicantId || adminUid,
        kind: 'vendor',
        status: 'pending',
        business_name: '4j Vendor App',
        payload: kitchen ? { store_id: kitchen.id } : {},
      })
      .select('id')
      .single()
    if (error) throw new Error(`seed application: ${error.message}`)
    appId = app.id

    const { data, error: decErr } = await admin.rpc('decide_verification', {
      p_application_id: appId,
      p_status: 'approved',
      p_reason: null,
    })
    if (decErr) fail('approve vendor application', decErr.message)
    else if (data?.status !== 'approved') fail('approve vendor application', JSON.stringify(data))
    else pass('approve vendor application', appId)

    const a = await auditHas(admin, 'verification.approve', started)
    if (a.ok) pass('audit: verification.approve', a.detail)
    else fail('audit: verification.approve', a.detail)
  }

  // —— Verify a pharmacist ——
  {
    const { data: ph } = await svc
      .from('pharmacists')
      .select('id, is_license_verified')
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle()
    if (!ph) fail('verify pharmacist', 'no pharmacist seeded')
    else {
      await svc
        .from('pharmacists')
        .update({ is_license_verified: false })
        .eq('id', ph.id)
      const { data, error } = await admin.rpc('verify_pharmacist_license', {
        p_pharmacist_id: ph.id,
        p_verified: true,
        p_reason: null,
      })
      if (error) fail('verify pharmacist', error.message)
      else if (!data?.is_license_verified) fail('verify pharmacist', JSON.stringify(data))
      else pass('verify pharmacist', ph.id)

      const a = await auditHas(admin, 'pharmacist.verify', started)
      if (a.ok) pass('audit: pharmacist.verify', a.detail)
      else fail('audit: pharmacist.verify', a.detail)
    }
  }

  // —— Moderate a listing ——
  {
    const { data: listing, error: insErr } = await svc
      .from('listings')
      .insert({
        seller_profile_id: adminUid,
        seller_kind: 'individual',
        listing_type: 'sale',
        status: 'pending',
        title_en: '4j moderation puppy',
        species: 'dog',
        price_amount: 10000,
      })
      .select('id')
      .single()
    if (insErr) throw new Error(`listing seed: ${insErr.message}`)

    const { data, error } = await admin.rpc('moderate_listing', {
      p_listing_id: listing.id,
      p_status: 'available',
      p_reason: null,
    })
    if (error) fail('moderate listing approve', error.message)
    else if (data?.status !== 'available') fail('moderate listing approve', JSON.stringify(data))
    else pass('moderate listing approve', listing.id)

    const a = await auditHas(admin, 'listing.moderate', started)
    if (a.ok) pass('audit: listing.moderate', a.detail)
    else fail('audit: listing.moderate', a.detail)
  }

  // —— Refund an order ——
  {
    const { data: order } = await svc
      .from('orders')
      .select('id, total_amount, status, customer_id')
      .eq('status', 'delivered')
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle()

    let orderId = order?.id
    let amount = order?.total_amount || 1000

    if (!orderId) {
      // Create a minimal delivered order via service if none
      const { data: store } = await svc
        .from('stores')
        .select('id')
        .eq('slug', 'paws-kitchen')
        .maybeSingle()
      const { data: jana } = await svc
        .from('profiles')
        .select('id')
        .eq('email', 'jana@petze.app')
        .maybeSingle()
      const { data: created, error } = await svc
        .from('orders')
        .insert({
          number: `4J-${Date.now().toString(36).toUpperCase()}`,
          store_id: store.id,
          customer_id: jana.id,
          status: 'delivered',
          fulfillment: 'delivery',
          payment_method: 'cash',
          subtotal_amount: 5000,
          total_amount: 5000,
          currency: 'EGP',
        })
        .select('id, total_amount')
        .single()
      if (error) throw new Error(`order seed: ${error.message}`)
      orderId = created.id
      amount = created.total_amount
    }

    const { data: refund, error: reqErr } = await admin.rpc('request_refund', {
      p_order_id: orderId,
      p_amount: Math.min(amount, 1000),
      p_reason: '4j admin refund smoke',
      p_issue_id: null,
      p_destination: 'wallet',
    })
    if (reqErr) fail('request refund', reqErr.message)
    else {
      const { data, error } = await admin.rpc('process_refund', {
        p_refund_id: refund.id,
        p_approve: true,
        p_reason: null,
      })
      if (error) fail('process refund', error.message)
      else pass('refund order', data?.status || refund.id)

      const a = await auditHas(admin, 'refund.process', started)
      if (a.ok) pass('audit: refund.process', a.detail)
      else fail('audit: refund.process', a.detail)
    }
  }

  // —— Approve a payout ——
  {
    const { data: store } = await svc
      .from('stores')
      .select('id, owner_id')
      .eq('slug', 'paws-kitchen')
      .maybeSingle()
    const { data: payout, error: pErr } = await svc
      .from('payouts')
      .insert({
        store_id: store.id,
        requested_by: store.owner_id,
        status: 'requested',
        period_start: '2025-11-01',
        period_end: '2025-11-30',
        period_label: 'Nov 2025',
        orders_count: 1,
        gross_amount: 30000,
        commission_amount: 5000,
        refunds_amount: 0,
        net_amount: 25000,
        online_gross: 30000,
        cash_gross: 0,
        cash_commission_owed: 0,
        currency: 'EGP',
      })
      .select('id')
      .single()
    if (pErr) throw new Error(`payout seed: ${pErr.message}`)

    const { data, error } = await admin.rpc('decide_payout', {
      p_payout_id: payout.id,
      p_status: 'approved',
      p_reference: null,
      p_reason: null,
    })
    if (error) fail('approve payout', error.message)
    else if (data?.status !== 'approved') fail('approve payout', JSON.stringify(data))
    else pass('approve payout', payout.id)

    const a = await auditHas(admin, 'payout.decide', started)
    if (a.ok) pass('audit: payout.decide', a.detail)
    else fail('audit: payout.decide', a.detail)
  }

  // —— Send a broadcast ——
  {
    const { data: draft, error: upErr } = await admin.rpc('upsert_broadcast', {
      p_id: null,
      p_title_en: '4j broadcast',
      p_title_ar: null,
      p_message_en: 'Hello from admin smoke test',
      p_message_ar: null,
      p_audience: 'all',
      p_audience_label: 'All users',
      p_audience_size: 1,
      p_link_path: null,
      p_scheduled_for: null,
    })
    if (upErr) fail('upsert broadcast', upErr.message)
    else {
      const { data, error } = await admin.rpc('send_broadcast', { p_id: draft.id })
      if (error) fail('send broadcast', error.message)
      else if (data?.status !== 'sent') fail('send broadcast', JSON.stringify(data))
      else pass('send broadcast', draft.id)

      const a = await auditHas(admin, 'broadcast.send', started)
      if (a.ok) pass('audit: broadcast.send', a.detail)
      else fail('audit: broadcast.send', a.detail)
    }
  }

  // —— Moderator: cannot make someone admin ——
  {
    const { data: jana } = await svc
      .from('profiles')
      .select('id, role')
      .eq('email', 'jana@petze.app')
      .maybeSingle()
    const { error } = await mod.rpc('admin_set_role', {
      p_profile_id: jana.id,
      p_role: 'admin',
    })
    if (!error) fail('moderator cannot assign admin', 'succeeded')
    else pass('moderator cannot assign admin', error.message)
  }

  // —— Moderator: fee settings must fail ——
  {
    const { error } = await mod.rpc('update_platform_fees', {
      p_service_fee: 1500,
      p_delivery_fee_default: 2500,
      p_commission_by_type: { kitchen: 12, store: 10 },
    })
    if (!error) fail('moderator cannot update fees', 'succeeded')
    else pass('moderator cannot update fees', error.message)
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n———\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
