/**
 * Shared helpers for live admin wiring (Phase 4j).
 * Screens call facades synchronously (`res?.ok`), so live mutations apply an optimistic
 * local update, return a thenable (`.ok` now, `await` for the server result), and
 * refetch on failure.
 */
import { useLiveBackend } from '../lib/env.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v) => UUID_RE.test(String(v || ''))

export const egp = (piastres) => (piastres == null ? 0 : Math.round(Number(piastres)) / 100)
export const toPiastres = (amountEgp) => Math.round(Number(amountEgp || 0) * 100)
export const toMs = (iso) => (iso ? new Date(iso).getTime() : 0)

export function formatDay(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export { useLiveBackend }

const hydration = new Map()
const RETRY_MS = 10_000

/** Run `loader` once per key (retry after a failure window). Never throws. */
export function hydrateOnce(key, loader, { force = false } = {}) {
  if (!useLiveBackend()) return Promise.resolve(false)
  const cur = hydration.get(key)
  if (!force && cur) {
    if (cur.pending) return cur.pending
    if (cur.ok || Date.now() - cur.at < RETRY_MS) return Promise.resolve(cur.ok)
  }
  const entry = { at: Date.now(), ok: false, pending: null }
  entry.pending = Promise.resolve()
    .then(loader)
    .then(() => {
      entry.ok = true
    })
    .catch((err) => {
      console.warn(`[petze admin] ${key}:`, err?.message || err)
    })
    .then(() => {
      entry.pending = null
      entry.at = Date.now()
      return entry.ok
    })
  hydration.set(key, entry)
  return entry.pending
}

/**
 * Optimistic mutation result. `value` is what the screen reads synchronously
 * (e.g. `{ ok: true, row }`); the returned promise resolves to `{...value, ok:true}`
 * or `{ ok:false, error }` once `task` settles. `onError` should roll back / refetch.
 */
export function liveResult(value, task, { onError, onDone } = {}) {
  if (value == null) return null
  const base = typeof value === 'object' ? value : { value }
  const promise = Promise.resolve()
    .then(task)
    .then((data) => {
      onDone?.(data)
      return { ...base, ok: true, data }
    })
    .catch((err) => {
      console.warn('[petze admin]', err?.message || err)
      try {
        onError?.(err)
      } catch {
        /* ignore */
      }
      return { ...base, ok: false, error: err?.message || 'failed' }
    })
  return Object.assign(promise, { ok: true, ...base })
}

/** Fire-and-forget live call alongside a local overlay (never throws). */
export function liveFire(task, { onError } = {}) {
  return liveResult({ ok: true }, task, { onError })
}
