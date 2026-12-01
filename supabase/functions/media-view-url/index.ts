import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { requireActiveUser } from '../_shared/auth.ts'
import { isPrivateKind } from '../_shared/media.ts'
import { loadR2Config, presignGet, publicUrlFor } from '../_shared/r2.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return errorResponse('method not allowed', 405)
  }

  const auth = await requireActiveUser(req)
  if ('error' in auth) return errorResponse(auth.error, auth.status)

  let body: { kind?: string; key?: string; entityId?: string | null }
  try {
    body = await req.json()
  } catch {
    return errorResponse('invalid json')
  }

  const kind = String(body.kind || '')
  const key = String(body.key || '')
  if (!kind || !key) return errorResponse('kind and key required')
  if (!key.startsWith(`${kind}/`)) {
    return errorResponse('key does not match kind', 400)
  }

  const { data: allowed, error } = await auth.sb.rpc('can_view_media', {
    p_kind: kind,
    p_key: key,
    p_entity_id: body.entityId || null,
  })
  if (error) return errorResponse(error.message, 500)
  if (allowed !== true) return errorResponse('forbidden', 403)

  let cfg
  try {
    cfg = loadR2Config()
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'R2 config error', 500)
  }
  const privateKind = isPrivateKind(kind)
  const bucket = privateKind ? cfg.privateBucket : cfg.bucket

  if (!privateKind) {
    return jsonResponse({
      url: publicUrlFor(cfg, key),
      expiresIn: null,
      isPrivate: false,
    })
  }

  const url = await presignGet(cfg, bucket, key, 120)
  return jsonResponse({
    url,
    expiresIn: 120,
    isPrivate: true,
  })
})

