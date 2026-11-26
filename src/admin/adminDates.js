/** Date helpers for admin forms (<input type="date"> ↔ epoch ms). */
import { formatDate as formatDateLocale, intlLocale } from '../utils/localeFormat.js'

export function toInputDate(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function fromInputDate(v, endOfDay = false) {
  if (!v) return null
  const ms = new Date(`${v}T00:00:00`).getTime()
  if (!Number.isFinite(ms)) return null
  return endOfDay ? ms + 86400000 - 1 : ms
}

export function formatDate(ms, locale) {
  return formatDateLocale(ms, locale)
}

export { intlLocale }

/** Ordered ids after moving `id` one step up (-1) or down (+1). */
export function movedIds(list, id, dir) {
  const ids = list.map((x) => x.id)
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return null
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  return ids
}
