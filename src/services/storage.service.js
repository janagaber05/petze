/**
 * Cloudflare R2 storage abstraction.
 * Upload flow (Phase 5): request signed URL from Edge Function → PUT to R2 → return public URL.
 * No other module may talk to R2 or Supabase Storage.
 */
import { getSupabase } from '../lib/supabase.js'

/**
 * @typedef {object} SignedUpload
 * @property {string} uploadUrl - Pre-signed PUT URL (R2)
 * @property {string} publicUrl - CDN/public object URL after upload
 * @property {string} [key] - Object key in the bucket
 */

/**
 * Ask the Edge Function for a short-lived R2 upload URL.
 * @param {{ folder?: string, contentType: string, fileName?: string }} input
 * @returns {Promise<SignedUpload>}
 */
export async function createSignedUpload({ folder = 'uploads', contentType, fileName } = {}) {
  if (!contentType) {
    throw new Error('[storage] contentType is required')
  }

  const supabase = getSupabase()
  const { data, error } = await supabase.functions.invoke('r2-sign-upload', {
    body: { folder, contentType, fileName },
  })

  if (error) {
    throw new Error(error.message || '[storage] Failed to create signed upload URL')
  }

  if (!data?.uploadUrl || !data?.publicUrl) {
    throw new Error('[storage] Edge Function returned an incomplete signed upload payload')
  }

  return {
    uploadUrl: data.uploadUrl,
    publicUrl: data.publicUrl,
    key: data.key,
  }
}

/**
 * Upload a File/Blob to R2 using a signed URL, then return the public URL.
 * @param {File | Blob} file
 * @param {{ folder?: string, contentType?: string, fileName?: string }} [opts]
 * @returns {Promise<{ publicUrl: string, key?: string }>}
 */
export async function uploadFile(file, opts = {}) {
  const contentType = opts.contentType || file.type || 'application/octet-stream'
  const fileName = opts.fileName || (file instanceof File ? file.name : undefined)
  const signed = await createSignedUpload({
    folder: opts.folder,
    contentType,
    fileName,
  })

  const res = await fetch(signed.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  })

  if (!res.ok) {
    throw new Error(`[storage] R2 upload failed (${res.status})`)
  }

  return { publicUrl: signed.publicUrl, key: signed.key }
}
