import {
  CollarIcon,
  DocIcon,
  DropIcon,
  OintmentIcon,
  PillIcon,
  SpotOnIcon,
  SprayIcon,
  SyringeIcon,
  SyrupIcon,
} from './Icons.jsx'

/** Dosage-form / document fallback for pharmacy product & Rx thumbnails (Phosphor icons) */
export function DosageFormIcon({ form, size = 22 }) {
  const f = String(form || '').toLowerCase()
  const props = { size }
  if (f.includes('injection')) return <SyringeIcon {...props} />
  if (f.includes('syrup')) return <SyrupIcon {...props} />
  if (f.includes('drop')) return <DropIcon {...props} />
  if (f.includes('spray')) return <SprayIcon {...props} />
  if (f.includes('ointment') || f.includes('cream') || f.includes('paste')) return <OintmentIcon {...props} />
  if (f.includes('collar')) return <CollarIcon {...props} />
  if (f.includes('spot')) return <SpotOnIcon {...props} />
  // Tablet / default
  return <PillIcon {...props} />
}

export function PharmacyProductThumb({ image, form, alt = '', className = '' }) {
  const hasPhoto = Boolean(image) && !/\/photos\/food/.test(image)
  if (hasPhoto) {
    return <img className={className} src={image} alt={alt} />
  }
  return (
    <span className={`pharm-thumb ${className}`.trim()} aria-hidden={alt ? undefined : true}>
      <DosageFormIcon form={form} />
    </span>
  )
}

export function PharmacyRxThumb({ image, alt = '', className = '' }) {
  const hasPhoto = Boolean(image) && !/\/photos\/food/.test(image)
  if (hasPhoto) {
    return <img className={className} src={image} alt={alt} />
  }
  return (
    <span className={`pharm-thumb pharm-thumb-doc ${className}`.trim()} aria-hidden={alt ? undefined : true}>
      <DocIcon />
    </span>
  )
}
