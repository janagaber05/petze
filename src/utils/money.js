import { formatNumber, formatFree, intlLocale } from './localeFormat.js'

export function formatMoney(amount, locale = 'en') {
  const raw =
    typeof amount === 'number'
      ? amount
      : Number(String(amount ?? '').replace(/[^\d.-]/g, ''))
  const value = Number.isFinite(raw) ? raw : 0
  const formatted = formatNumber(value, locale, {
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  })
  return locale === 'ar' ? `${formatted} ج.م` : `${formatted} EGP`
}

export function formatMoneyLabel(label, locale = 'en') {
  if (label == null || label === '') return label
  const text = String(label)
  if (/^free$/i.test(text.trim()) || text.trim() === 'مجانًا' || text.trim() === 'مجاني') {
    return formatFree(locale)
  }
  if (/swap/i.test(text.trim())) return text
  const match = text.match(/([\d,.]+)\s*(EGP|ج\.?م\.?)?/i)
  if (!match) return text
  return formatMoney(match[1].replace(/,/g, ''), locale)
}

export { intlLocale, formatNumber }
