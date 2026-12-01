/**
 * Local-only stand-in for R2 PUT/GET when R2_LOCAL_MOCK / missing secrets on local supabase.
 * Refuses when SUPABASE_URL is not localhost / 127.0.0.1 / kong.
 */
import { corsHeaders, errorResponse } from '../_shared/cors.ts'
import {
  isLocalRuntime,
  loadR2Config,
  mockRead,
  mockWrite,
  verifyMockToken,
} from '../_shared/r2.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (!isLocalRuntime()) {
    return errorResponse('local mock disabled', 404)
  }

  let cfg
  try {
    cfg = loadR2Config()
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'R2 config error', 500)
  }
  if (!cfg.localMock) {
    return errorResponse('local mock disabled', 404)
  }

  const url = new URL(req.url)
  const op = url.searchParams.get('op') || 'put'
  const bucket = url.searchParams.get('bucket') || cfg.bucket
  const key = url.searchParams.get('key') || ''
  const token = url.searchParams.get('token') || ''

  if (!key) return errorResponse('key required', 400)

  if (op === 'public' && req.method === 'GET') {
    try {
      const data = await mockRead(cfg.bucket, key)
      const ext = key.split('.').pop()?.toLowerCase()
      const type =
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'pdf'
              ? 'application/pdf'
              : 'image/jpeg'
      return new Response(data, {
        headers: { ...corsHeaders, 'Content-Type': type },
      })
    } catch {
      return errorResponse('not found', 404)
    }
  }

  if (op === 'get' && req.method === 'GET') {
    const ok = await verifyMockToken('get', bucket, key, '', 0, token)
    if (!ok) return errorResponse('invalid or expired token', 403)
    try {
      const data = await mockRead(bucket, key)
      return new Response(data, {
        headers: { ...corsHeaders, 'Content-Type': 'application/octet-stream' },
      })
    } catch {
      return errorResponse('not found', 404)
    }
  }

  if (req.method === 'PUT') {
    const expectedCt = (url.searchParams.get('ct') || '').toLowerCase()
    const expectedCl = Number(url.searchParams.get('cl') || -1)
    const headerCt = (req.headers.get('Content-Type') || '').toLowerCase()
    const headerCl = Number(req.headers.get('Content-Length') || -1)
    if (!expectedCt || headerCt !== expectedCt) {
      return errorResponse('content-type mismatch', 400)
    }
    if (expectedCl < 0 || headerCl !== expectedCl) {
      return errorResponse('content-length mismatch', 400)
    }
    const ok = await verifyMockToken('put', bucket, key, expectedCt, expectedCl, token)
    if (!ok) return errorResponse('invalid or expired token', 403)
    const buf = new Uint8Array(await req.arrayBuffer())
    if (buf.byteLength !== expectedCl) {
      return errorResponse('body size mismatch', 400)
    }
    await mockWrite(bucket, key, buf)
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  return errorResponse('method not allowed', 405)
})
