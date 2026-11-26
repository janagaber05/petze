import { DocIcon, PillIcon } from './Icons.jsx'

/** Dosage-form / document fallback for pharmacy product & Rx thumbnails */
export function DosageFormIcon({ form, size = 22 }) {
  const f = String(form || '').toLowerCase()
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  if (f.includes('syrup') || f.includes('injection')) {
    return (
      <svg {...common}>
        <path d="M9 3h6" />
        <path d="M10 3v3.2L7.5 9.5v8.2A2.3 2.3 0 0 0 9.8 20h4.4a2.3 2.3 0 0 0 2.3-2.3V9.5L14 6.2V3" />
        <path d="M9.5 12.5h5" />
      </svg>
    )
  }
  if (f.includes('drop')) {
    return (
      <svg {...common}>
        <path d="M12 3.5c3.2 4.2 5 6.8 5 9.2a5 5 0 0 1-10 0c0-2.4 1.8-5 5-9.2Z" />
      </svg>
    )
  }
  if (f.includes('spray')) {
    return (
      <svg {...common}>
        <rect x="8" y="8" width="8" height="12" rx="2" />
        <path d="M12 8V5.5M10 4.5h4M14.5 6.5l2-1.5M14.5 8.5l2.2.4" />
      </svg>
    )
  }
  if (f.includes('ointment') || f.includes('cream') || f.includes('paste')) {
    return (
      <svg {...common}>
        <path d="M8 9.5h8l1.2 10.2a1.6 1.6 0 0 1-1.6 1.8H8.4a1.6 1.6 0 0 1-1.6-1.8L8 9.5Z" />
        <path d="M10 9.5V7.8a2 2 0 0 1 4 0V9.5" />
      </svg>
    )
  }
  if (f.includes('collar')) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="6.5" />
        <circle cx="12" cy="12" r="2.2" />
        <path d="M12 5.5V3.8M18.5 12h1.7M12 18.5v1.7M3.8 12H5.5" />
      </svg>
    )
  }
  if (f.includes('spot')) {
    return (
      <svg {...common}>
        <path d="M12 4v7" />
        <circle cx="12" cy="15.5" r="3.2" />
        <path d="M9.2 7.2 12 4l2.8 3.2" />
      </svg>
    )
  }
  // Tablet / default
  return (
    <span className="pharm-thumb-svg" style={{ width: size, height: size, display: 'inline-flex' }}>
      <PillIcon />
    </span>
  )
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
