/**
 * Phase 5 — media-upload-url / media-view-url / admin-ban-user local smoke.
 * Requires: supabase start + migrations + `supabase functions serve` with R2_LOCAL_MOCK.
 */
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const ANON =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const SERVICE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
const FN = `${URL}/functions/v1`

const results = []
function pass(name, detail = '') {
  results.push({ name, ok: true, detail })
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}
function fail(name, detail = '') {
  results.push({ name, ok: false, detail })
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

function tinyJpeg() {
  const b64 =
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z'
  return Buffer.from(b64, 'base64')
}

function client(key = ANON) {
  return createClient(URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function signIn(email, password = 'petze123') {
  const sb = client()
  const { data, error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`signIn ${email}: ${error.message}`)
  return { sb, token: data.session.access_token, userId: data.user.id }
}

async function invoke(token, name, body) {
  const res = await fetch(`${FN}/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: ANON,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

async function putUpload(uploadUrl, body, contentType, contentLength) {
  const headers = {
    'Content-Type': contentType,
    'Content-Length': String(contentLength),
  }
  // Local mock PUTs go through Kong /functions/v1 and need the anon key.
  if (String(uploadUrl).includes('/functions/v1/')) {
    headers.apikey = ANON
    headers.Authorization = `Bearer ${ANON}`
  }
  return fetch(uploadUrl, {
    method: 'PUT',
    headers,
    body,
  })
}

async function main() {
  const svc = client(SERVICE)
  const nour = await signIn('nour@petze.app')
  const jana = await signIn('jana@petze.app')
  const mod = await signIn('moderator@petze.eg')
  const jpeg = tinyJpeg()

  // Baseline happy paths
  {
    const { status, json } = await invoke(nour.token, 'media-upload-url', {
      kind: 'pet_photo',
      contentType: 'image/jpeg',
      size: jpeg.length,
    })
    if (status !== 200 || !json.uploadUrl) fail('upload pet photo URL', `${status}`)
    else {
      const put = await putUpload(json.uploadUrl, jpeg, 'image/jpeg', jpeg.length)
      if (!put.ok) fail('upload pet photo PUT', String(put.status))
      else pass('upload pet photo', json.key)
    }
  }

  // 1) User B cannot view user A's prescription key via B's own order
  {
    const { status, json } = await invoke(nour.token, 'media-upload-url', {
      kind: 'prescription',
      contentType: 'image/jpeg',
      size: jpeg.length,
    })
    if (status !== 200) {
      fail('prep prescription upload', `${status}`)
    } else {
      await putUpload(json.uploadUrl, jpeg, 'image/jpeg', jpeg.length)
      const rxKey = json.key

      const { data: store } = await svc.from('stores').select('id').limit(1).maybeSingle()
      const { data: rx, error: rxErr } = await svc
        .from('prescriptions')
        .insert({
          store_id: store.id,
          customer_id: nour.userId,
          image_urls: [rxKey],
          status: 'pending',
        })
        .select('id')
        .single()
      if (rxErr) fail('seed prescription row', rxErr.message)
      else {
        // Jana tries with her own fabricated "order" uuid as entity — must 403
        const fakeOrder = crypto.randomUUID()
        const viaOrder = await invoke(jana.token, 'media-view-url', {
          kind: 'prescription',
          key: rxKey,
          entityId: fakeOrder,
        })
        // Jana tries with nour's prescription id — still 403 (not customer / not member)
        const viaRx = await invoke(jana.token, 'media-view-url', {
          kind: 'prescription',
          key: rxKey,
          entityId: rx.id,
        })
        if (
          (viaOrder.status === 403 || viaOrder.json?.error === 'forbidden') &&
          (viaRx.status === 403 || viaRx.json?.error === 'forbidden')
        ) {
          pass('user B cannot view user A prescription', `${viaOrder.status}/${viaRx.status}`)
        } else {
          fail(
            'user B cannot view user A prescription',
            `order=${viaOrder.status} rx=${viaRx.status} ${JSON.stringify(viaRx.json)}`,
          )
        }
        await svc.from('prescriptions').delete().eq('id', rx.id)
      }
    }
  }

  // 2) Buyer sees an available listing's document
  {
    const { status, json } = await invoke(nour.token, 'media-upload-url', {
      kind: 'listing_document',
      contentType: 'application/pdf',
      size: jpeg.length,
    })
    if (status !== 200) fail('prep listing document upload', `${status}`)
    else {
      await putUpload(json.uploadUrl, jpeg, 'application/pdf', jpeg.length)
      const docKey = json.key
      const { data: listing, error: listErr } = await svc
        .from('listings')
        .insert({
          seller_profile_id: nour.userId,
          title_en: '5-media listing doc',
          price_amount: 100,
          status: 'available',
        })
        .select('id')
        .single()
      if (listErr) fail('seed available listing', listErr.message)
      else {
        const { data: doc, error: docErr } = await svc
          .from('listing_documents')
          .insert({
            listing_id: listing.id,
            title_en: 'Pedigree',
            file_url: docKey,
            file_key: docKey,
          })
          .select('id')
          .single()
        if (docErr) fail('seed listing document', docErr.message)
        else {
          const view = await invoke(jana.token, 'media-view-url', {
            kind: 'listing_document',
            key: docKey,
            entityId: doc.id,
          })
          if (view.status === 200 && view.json?.url) {
            pass('buyer sees available listing document')
          } else {
            fail('buyer sees available listing document', `${view.status} ${JSON.stringify(view.json)}`)
          }
          await svc.from('listing_documents').delete().eq('id', doc.id)
        }
        await svc.from('listings').delete().eq('id', listing.id)
      }
    }
  }

  // 3) Moderator bans admin → fails
  {
    const { data: adminRow } = await svc
      .from('profiles')
      .select('id')
      .eq('email', 'admin@petze.eg')
      .maybeSingle()
    const res = await invoke(mod.token, 'admin-ban-user', {
      userId: adminRow.id,
      banned: true,
    })
    if (res.status >= 400) {
      pass('moderator cannot ban admin', res.json?.error || String(res.status))
    } else {
      fail('moderator cannot ban admin', JSON.stringify(res.json))
    }
  }

  // 4) 6 MB body with declared 1 MB → rejected by mock
  {
    const declared = 1 * 1024 * 1024
    const { status, json } = await invoke(nour.token, 'media-upload-url', {
      kind: 'pet_photo',
      contentType: 'image/jpeg',
      size: declared,
    })
    if (status !== 200 || !json.uploadUrl) fail('size-mismatch URL', `${status}`)
    else {
      const big = Buffer.alloc(6 * 1024 * 1024, 1)
      // Mismatched Content-Length vs signed size
      const put = await putUpload(json.uploadUrl, big, 'image/jpeg', big.length)
      if (!put.ok) {
        const text = await put.text().catch(() => '')
        pass('reject 6 MB with declared 1 MB', `${put.status} ${text.slice(0, 60)}`)
      } else {
        fail('reject 6 MB with declared 1 MB', 'PUT succeeded')
      }
    }
  }

  // Keep prior rejection checks
  {
    const { status, json } = await invoke(nour.token, 'media-upload-url', {
      kind: 'pet_photo',
      contentType: 'image/jpeg',
      size: 20 * 1024 * 1024,
    })
    if (status >= 400 && /large|size/i.test(json.error || '')) pass('reject 20 MB declared', json.error)
    else fail('reject 20 MB declared', `${status} ${JSON.stringify(json)}`)
  }
  {
    const { status, json } = await invoke(nour.token, 'media-upload-url', {
      kind: 'pet_photo',
      contentType: 'application/x-msdownload',
      size: 1024,
    })
    if (status >= 400 && /content-type|unsupported/i.test(json.error || '')) {
      pass('reject .exe content-type', json.error)
    } else fail('reject .exe content-type', `${status} ${JSON.stringify(json)}`)
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exitCode = 1
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
