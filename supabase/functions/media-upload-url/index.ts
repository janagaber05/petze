import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { requireActiveUser } from '../_shared/auth.ts'
import { buildObjectKey, isPrivateKind, validateUpload } from '../_shared/media.ts'
import { loadR2Config, presignPut, publicUrlFor } from '../_shared/r2.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return errorResponse('method not allowed', 405)
  }

  const auth = await requireActiveUser(req)
  if ('error' in auth) return errorResponse(auth.error, auth.status)

  let body: {
    kind?: string
    contentType?: string
    size?: number
    entityId?: string | null
  }
  try {
    body = await req.json()
  } catch {
    return errorResponse('invalid json')
  }

  const kind = String(body.kind || '')
  const contentType = String(body.contentType || '')
  const size = Number(body.size || 0)
  const check = validateUpload(kind, contentType, size)
  if (!check.ok) return errorResponse(check.error, 400)

  let cfg
  try {
    cfg = loadR2Config()
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'R2 config error', 500)
  }

  const key = buildObjectKey(kind, auth.userId, check.ext)
  const privateKind = isPrivateKind(kind)
  const bucket = privateKind ? cfg.privateBucket : cfg.bucket
  const uploadUrl = await presignPut(cfg, bucket, key, check.contentType, size, 300)

  return jsonResponse({
    uploadUrl,
    key,
    contentType: check.contentType,
    contentLength: size,
    expiresIn: 300,
    isPrivate: privateKind,
    publicUrl: privateKind ? null : publicUrlFor(cfg, key),
    entityId: body.entityId || null,
  })
})
