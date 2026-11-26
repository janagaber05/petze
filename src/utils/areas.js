/** Cairo/Giza area display names EN/AR. */

export const AREAS = [
  { id: 'maadi', en: 'Maadi', ar: 'المعادي' },
  { id: 'zahraa-maadi', en: 'Zahraa Maadi', ar: 'زهراء المعادي' },
  { id: 'degla', en: 'Degla', ar: 'دجلة' },
  { id: 'digla', en: 'Digla', ar: 'دجلة' },
  { id: 'basateen', en: 'Basateen', ar: 'البساتين' },
  { id: 'autostrad', en: 'Autostrad', ar: 'الأوتوستراد' },
  { id: 'helwan', en: 'Helwan', ar: 'حلوان' },
  { id: 'new-cairo', en: 'New Cairo', ar: 'القاهرة الجديدة' },
  { id: 'nasr-city', en: 'Nasr City', ar: 'مدينة نصر' },
  { id: 'heliopolis', en: 'Heliopolis', ar: 'مصر الجديدة' },
  { id: 'zamalek', en: 'Zamalek', ar: 'الزمالك' },
  { id: 'mohandessin', en: 'Mohandessin', ar: 'المهندسين' },
  { id: 'dokki', en: 'Dokki', ar: 'الدقي' },
  { id: 'giza', en: 'Giza', ar: 'الجيزة' },
  { id: '6th-of-october', en: '6th of October', ar: '6 أكتوبر' },
  { id: 'sheikh-zayed', en: 'Sheikh Zayed', ar: 'الشيخ زايد' },
  { id: 'cairo', en: 'Cairo', ar: 'القاهرة' },
  { id: 'new-maadi', en: 'New Maadi', ar: 'المعادي الجديدة' },
]

/** Longest EN label first so "Zahraa Maadi" wins over "Maadi". */
const BY_EN_LEN = [...AREAS].sort((a, b) => b.en.length - a.en.length)

function matchArea(value) {
  const raw = String(value || '').trim()
  if (!raw) return null
  const lower = raw.toLowerCase()
  const slug = lower.replace(/\s+/g, '-')
  return (
    AREAS.find(
      (a) =>
        a.id === lower ||
        a.id === slug ||
        a.en.toLowerCase() === lower ||
        a.ar === raw,
    ) || null
  )
}

/** Localize an area name; falls back to i18n `areas.*` via tOr when provided. */
export function formatArea(value, locale = 'en', tOr) {
  const raw = String(value || '').trim()
  if (!raw) return ''

  const exact = matchArea(raw)
  if (exact) return locale === 'ar' ? exact.ar : exact.en

  if (locale === 'ar') {
    let out = raw
    for (const a of BY_EN_LEN) {
      const re = new RegExp(a.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
      out = out.replace(re, a.ar)
    }
    if (out !== raw) return out
  }

  if (typeof tOr === 'function') return tOr(`areas.${raw}`, raw)
  return raw
}

export function areaOptions(locale = 'en') {
  const seen = new Set()
  return AREAS.filter((a) => {
    if (a.id === 'digla') return false
    if (seen.has(a.en)) return false
    seen.add(a.en)
    return true
  }).map((a) => ({ id: a.id, label: locale === 'ar' ? a.ar : a.en, en: a.en }))
}
