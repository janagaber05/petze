/**
 * Shared locale formatters — Western digits (0-9) in both EN and AR.
 * Use intlLocale() with Intl / toLocaleString everywhere for Arabic.
 */

export const AR_LATN = 'ar-EG-u-nu-latn'
export const EN_LOCALE = 'en-GB'

/** Intl locale tag: Arabic with Latin numerals. */
export function intlLocale(locale = 'en') {
  return locale === 'ar' ? AR_LATN : EN_LOCALE
}

export function formatNumber(value, locale = 'en', options) {
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value ?? '')
  return n.toLocaleString(intlLocale(locale), options)
}

export function formatCount(value, locale = 'en') {
  return formatNumber(value, locale, { maximumFractionDigits: 0 })
}

/** Age from months → "2 yrs" / "سنتان", "3 months" / "3 شهور" (Western digits). */
export function formatAge(months, locale = 'en') {
  const m = Math.max(0, Math.round(Number(months) || 0))
  if (locale === 'ar') {
    if (m < 12) {
      if (m === 1) return 'شهر واحد'
      if (m === 2) return 'شهران'
      if (m >= 3 && m <= 10) return `${m} شهور`
      return `${m} شهرًا`
    }
    const y = Math.floor(m / 12)
    const rem = m % 12
    let years
    if (y === 1) years = 'سنة'
    else if (y === 2) years = 'سنتان'
    else if (y >= 3 && y <= 10) years = `${y} سنوات`
    else years = `${y} سنة`
    if (!rem) return years
    return `${years} و${formatAge(rem, 'ar')}`
  }
  if (m < 12) return m === 1 ? '1 month' : `${m} months`
  const y = Math.floor(m / 12)
  const rem = m % 12
  const years = y === 1 ? '1 yr' : `${y} yrs`
  if (!rem) return years
  return `${years} ${rem} mo`
}

/** Male/Female → ذكر/أنثى (also accepts male/female). */
export function formatGender(gender, locale = 'en') {
  const g = String(gender || '').trim().toLowerCase()
  if (g === 'male' || g === 'm' || g === 'ذكر') {
    return locale === 'ar' ? 'ذكر' : 'Male'
  }
  if (g === 'female' || g === 'f' || g === 'أنثى' || g === 'انثى') {
    return locale === 'ar' ? 'أنثى' : 'Female'
  }
  if (g === 'neutered' || g === 'مخصي') {
    return locale === 'ar' ? 'مخصي' : 'Neutered'
  }
  return gender || ''
}

function pluralArHour(n) {
  if (n === 1) return 'ساعة'
  if (n === 2) return 'ساعتين'
  if (n >= 3 && n <= 10) return `${n} ساعات`
  return `${n} ساعة`
}

function pluralArMinute(n) {
  if (n === 1) return 'دقيقة'
  if (n === 2) return 'دقيقتين'
  if (n >= 3 && n <= 10) return `${n} دقائق`
  return `${n} دقيقة`
}

function pluralArDay(n) {
  if (n === 1) return 'يوم'
  if (n === 2) return 'يومين'
  if (n >= 3 && n <= 10) return `${n} أيام`
  return `${n} يومًا`
}

/** Relative time from Date | ms | ISO string. */
export function formatTimeAgo(date, locale = 'en', now = Date.now()) {
  const ms = date instanceof Date ? date.getTime() : typeof date === 'number' ? date : Date.parse(date)
  if (!Number.isFinite(ms)) return ''
  const diff = Math.max(0, now - ms)
  const mins = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (locale === 'ar') {
    if (mins < 1) return 'الآن'
    if (mins < 60) return `منذ ${pluralArMinute(mins)}`
    if (hours < 24) return `منذ ${pluralArHour(hours)}`
    if (days < 7) return `منذ ${pluralArDay(days)}`
    if (days < 14) return 'منذ أسبوع'
    if (days < 30) return `منذ ${Math.floor(days / 7)} أسابيع`
    return new Date(ms).toLocaleDateString(AR_LATN, { day: 'numeric', month: 'short' })
  }

  if (mins < 1) return 'Just now'
  if (mins < 60) return mins === 1 ? '1 min ago' : `${mins} min ago`
  if (hours < 24) return hours === 1 ? '1h ago' : `${hours}h ago`
  if (days === 1) return '1d ago'
  if (days < 7) return `${days}d ago`
  if (days < 14) return '1w ago'
  if (days < 30) return `${Math.floor(days / 7)}w ago`
  return new Date(ms).toLocaleDateString(EN_LOCALE, { day: 'numeric', month: 'short' })
}

export function formatFree(locale = 'en') {
  return locale === 'ar' ? 'مجانًا' : 'Free'
}

export function formatUpdatedRecently(locale = 'en') {
  return locale === 'ar' ? 'تم التحديث مؤخرًا' : 'Updated recently'
}

/** Weekday short for charts: Sat…Fri / سبت…جمعة (JS getDay: 0=Sun). */
const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_AR = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']

export function formatWeekdayShort(dayIndexOrDate, locale = 'en') {
  let idx =
    typeof dayIndexOrDate === 'number'
      ? dayIndexOrDate
      : dayIndexOrDate instanceof Date
        ? dayIndexOrDate.getDay()
        : new Date(dayIndexOrDate).getDay()
  if (!Number.isFinite(idx)) idx = 0
  idx = ((idx % 7) + 7) % 7
  return locale === 'ar' ? WEEKDAY_AR[idx] : WEEKDAY_EN[idx]
}

/** Chart axis order Sat→Fri (Egypt weekend start). */
export function weekdayShortLabels(locale = 'en') {
  const order = [6, 0, 1, 2, 3, 4, 5] // Sat…Fri
  return order.map((i) => formatWeekdayShort(i, locale))
}

/** Parse "2 yrs" / "8 mos" / "3 months" into months for migrating mock strings. */
export function parseAgeToMonths(text) {
  const raw = String(text || '').trim().toLowerCase()
  if (!raw) return 0
  const years = raw.match(/(\d+(?:\.\d+)?)\s*(yrs?|years?|سنة|سنوات|سنتان)/i)
  const months = raw.match(/(\d+(?:\.\d+)?)\s*(mos?|months?|mo\b|شهور|شهر)/i)
  let total = 0
  if (years) total += Math.round(Number(years[1]) * 12)
  if (months) total += Math.round(Number(months[1]))
  if (!years && !months) {
    const n = Number(raw)
    if (Number.isFinite(n)) return Math.round(n)
  }
  return total
}

/** Build "age · gender" detail line. */
export function formatAgeGender(months, gender, locale = 'en', sep = ' · ') {
  const age = formatAge(months, locale)
  const g = formatGender(gender, locale)
  if (age && g) return `${age}${sep}${g}`
  return age || g || ''
}

export function formatDateTime(ms, locale = 'en', options) {
  if (!ms) return '—'
  return new Date(ms).toLocaleString(intlLocale(locale), options || {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDate(ms, locale = 'en', options) {
  if (!ms) return '—'
  return new Date(ms).toLocaleDateString(
    intlLocale(locale),
    options || { day: 'numeric', month: 'short', year: 'numeric' },
  )
}

/** Short day+month e.g. "12 Nov" / "12 نوفمبر" (Western digits). */
export function formatDayMonth(ms, locale = 'en') {
  if (!ms) return '—'
  return new Date(ms).toLocaleDateString(intlLocale(locale), {
    day: 'numeric',
    month: 'short',
  })
}

/** "Usually replies in …" duration from minutes. */
export function formatReplyDuration(minutes, locale = 'en') {
  const m = Math.max(1, Math.round(Number(minutes) || 0))
  if (m < 60) {
    return locale === 'ar' ? `${m} د` : `${m} min`
  }
  const h = Math.round(m / 60)
  if (locale === 'ar') {
    if (h === 1) return 'ساعة'
    if (h === 2) return 'ساعتين'
    if (h >= 3 && h <= 10) return `${h} ساعات`
    return `${h} ساعة`
  }
  return h === 1 ? '1 hour' : `${h} hours`
}

/** Chart axis: weekday short for a Date / dayKey YYYY-MM-DD. */
export function formatChartWeekday(dayOrKey, locale = 'en', { long = false } = {}) {
  const d =
    dayOrKey instanceof Date
      ? dayOrKey
      : typeof dayOrKey === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dayOrKey)
        ? new Date(`${dayOrKey.slice(0, 10)}T12:00:00`)
        : new Date(dayOrKey)
  if (Number.isNaN(d.getTime())) return String(dayOrKey || '')
  if (long) {
    return d.toLocaleDateString(intlLocale(locale), {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
  }
  return formatWeekdayShort(d, locale)
}
