// Helpers that localize data labels (hours, product options) via the i18n dictionaries.

// "10 AM – 11 PM" -> "10 ص – 11 م" in Arabic; "Open 24h" / "Closed" use status.*.
export function formatHours(text, { locale, t }) {
  if (!text) return text
  const raw = String(text)
  if (raw === 'Open 24h') return t('status.open24h')
  if (raw === 'Closed') return t('status.closed')
  if (locale !== 'ar') return raw
  return raw.replace(/\bAM\b/g, 'ص').replace(/\bPM\b/g, 'م')
}

// Localizes option labels like "Medium", "3 kg", "12-pack".
export function optionLabel(label, { t, tOr }) {
  const raw = String(label)
  const known = tOr(`store.option.${raw}`, null)
  if (known) return known
  const unit = raw.match(/^(\d+(?:\.\d+)?)\s*(kg|g|ml|pcs|trays)$/i)
  if (unit) return t(`store.unit.${unit[2].toLowerCase()}`, { n: unit[1] })
  const pack = raw.match(/^(\d+)-pack$/i)
  if (pack) return t('store.unit.pack', { n: pack[1] })
  return raw
}

/**
 * Vendor catalog / analytics category label.
 * Pharmacy → pharmacy.cat.*; kitchen/store → vendor.menu.cat.* then store.section.*.
 */
export function menuCategoryLabel(cat, { tOr, vendorType, locale = 'en' } = {}) {
  if (!cat) return '—'
  const id = typeof cat === 'string' ? cat : cat.id
  const fallback =
    (locale === 'ar' && cat?.labelAr) || cat?.label || cat?.title || id || '—'
  if (!id) return fallback
  if (vendorType === 'pharmacy') {
    return tOr(`pharmacy.cat.${id}`, fallback)
  }
  return tOr(`vendor.menu.cat.${id}`, tOr(`store.section.${id}`, fallback))
}

/** "Home visits · Group classes" → localized parts. */
export function formatServiceCaption(caption, tOr) {
  if (!caption) return ''
  return String(caption)
    .split(/\s*·\s*/)
    .map((part) => {
      const p = part.trim()
      return tOr(`services.formatLabel.${p}`, tOr(`services.chip.${p}`, p))
    })
    .join(' · ')
}
