export const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const PDF_TYPE = 'application/pdf'

export const PRIVATE_KINDS = new Set([
  'prescription',
  'verification_document',
  'pet_document',
  'listing_document',
])

/** Kinds that may upload PDF (and images). */
export const DOCUMENT_KINDS = new Set([
  'pet_document',
  'listing_document',
  'prescription',
  'verification_document',
])

export const ALL_KINDS = new Set([
  'avatar',
  'pet_photo',
  'pet_document',
  'listing_image',
  'listing_document',
  'lost_found_photo',
  'stray_photo',
  'prescription',
  'review_photo',
  'chat_photo',
  'product_image',
  'store_logo',
  'store_cover',
  'provider_photo',
  'verification_document',
])

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_PDF_BYTES = 10 * 1024 * 1024

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

export function isPrivateKind(kind: string) {
  return PRIVATE_KINDS.has(kind)
}

export function validateUpload(kind: string, contentType: string, size: number) {
  if (!ALL_KINDS.has(kind)) {
    return { ok: false as const, error: 'invalid kind' }
  }
  const type = String(contentType || '').toLowerCase().trim()
  const allowPdf = DOCUMENT_KINDS.has(kind)
  if (IMAGE_TYPES.has(type)) {
    if (size > MAX_IMAGE_BYTES) {
      return { ok: false as const, error: 'file too large (max 5 MB for images)' }
    }
  } else if (allowPdf && type === PDF_TYPE) {
    if (size > MAX_PDF_BYTES) {
      return { ok: false as const, error: 'file too large (max 10 MB for PDF)' }
    }
  } else {
    return { ok: false as const, error: 'unsupported content-type' }
  }
  const ext = EXT_BY_TYPE[type]
  if (!ext) return { ok: false as const, error: 'unsupported content-type' }
  return { ok: true as const, contentType: type, ext }
}

export function buildObjectKey(kind: string, userId: string, ext: string) {
  return `${kind}/${userId}/${crypto.randomUUID()}.${ext}`
}
