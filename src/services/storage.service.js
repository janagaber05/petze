/**
 * Phase 5 — Cloudflare R2 uploads via Edge Functions.
 * Secrets stay on the server; the client only receives short-lived PUT/GET URLs.
 */
import { getSupabase } from '../lib/supabase.js'
import { useLiveBackend } from '../lib/env.js'

const MAX_EDGE = 1600
const WEBP_QUALITY = 0.8

/**
 * @typedef {'avatar'|'pet_photo'|'pet_document'|'listing_image'|'listing_document'|'lost_found_photo'|'stray_photo'|'prescription'|'review_photo'|'chat_photo'|'product_image'|'store_logo'|'store_cover'|'provider_photo'|'verification_document'} MediaKind
 */

/**
 * Resize/compress images client-side (max 1600px, webp ~0.8).
 * PDFs and non-images pass through unchanged.
 * @param {File|Blob} file
 * @returns {Promise<{ blob: Blob, contentType: string, fileName: string }>}
 */
export async function prepareUploadFile(file) {
  const type = file.type || 'application/octet-stream'
  const name = file.name || 'upload'

  if (type === 'application/pdf') {
    return { blob: file, contentType: type, fileName: name }
  }
  if (!type.startsWith('image/')) {
    return { blob: file, contentType: type, fileName: name }
  }

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()

    const blob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', WEBP_QUALITY)
    })
    if (!blob) {
      return { blob: file, contentType: type, fileName: name }
    }
    return {
      blob,
      contentType: 'image/webp',
      fileName: name.replace(/\.[^.]+$/, '') + '.webp',
    }
  } catch {
    return { blob: file, contentType: type, fileName: name }
  }
}

async function invoke(name, body) {
  const supabase = getSupabase()
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let detail = error.message
    try {
      if (error.context && typeof error.context.json === 'function') {
        const j = await error.context.json()
        if (j?.error) detail = j.error
      }
    } catch {
      /* ignore */
    }
    throw new Error(detail || 'upload failed')
  }
  if (data?.error) throw new Error(data.error)
  return data
}

/**
 * Request a presigned PUT URL, upload the file, return public URL and/or private key.
 * @param {MediaKind} kind
 * @param {File|Blob} file
 * @param {{ entityId?: string|null }} [opts]
 * @returns {Promise<{ url: string|null, key: string, isPrivate: boolean, contentType: string }>}
 */
export async function uploadFile(kind, file, { entityId = null } = {}) {
  if (!useLiveBackend()) {
    // Demo / mock: keep data URLs so the UI still works offline.
    const dataUrl = await readAsDataUrl(file)
    return { url: dataUrl, key: null, isPrivate: false, contentType: file.type || 'image/jpeg' }
  }

  const prepared = await prepareUploadFile(file)
  const meta = await invoke('media-upload-url', {
    kind,
    contentType: prepared.contentType,
    size: prepared.blob.size,
    entityId,
  })

  const contentType = meta.contentType || prepared.contentType
  const contentLength = Number(meta.contentLength ?? prepared.blob.size)
  const putHeaders = {
    'Content-Type': contentType,
    'Content-Length': String(contentLength),
  }
  // Local mock upload URLs hit Kong /functions/v1 and need the anon key.
  if (String(meta.uploadUrl || '').includes('/functions/v1/')) {
    const supabase = getSupabase()
    const anon = supabase?.supabaseKey || import.meta.env.VITE_SUPABASE_ANON_KEY
    if (anon) {
      putHeaders.apikey = anon
      putHeaders.Authorization = `Bearer ${anon}`
    }
  }
  const putRes = await fetch(meta.uploadUrl, {
    method: 'PUT',
    headers: putHeaders,
    body: prepared.blob,
  })
  if (!putRes.ok) {
    throw new Error(`upload put failed (${putRes.status})`)
  }

  if (meta.isPrivate) {
    let viewUrl = null
    try {
      const view = await getViewUrl(kind, meta.key, entityId)
      viewUrl = view.url
    } catch {
      viewUrl = null
    }
    return {
      url: viewUrl,
      key: meta.key,
      isPrivate: true,
      contentType: prepared.contentType,
    }
  }

  return {
    url: meta.publicUrl,
    key: meta.key,
    isPrivate: false,
    contentType: prepared.contentType,
  }
}

/**
 * Short-lived signed GET for private (or public) media.
 * @param {MediaKind} kind
 * @param {string} key
 * @param {string|null} [entityId]
 */
export async function getViewUrl(kind, key, entityId = null) {
  if (!useLiveBackend()) {
    return { url: key, expiresIn: null, isPrivate: false }
  }
  return invoke('media-view-url', { kind, key, entityId })
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(file)
  })
}
