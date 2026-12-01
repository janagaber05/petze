import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProviderDirty } from '../context/ProviderDirtyContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  fetchProviderHours,
  getProviderHours,
  getProviderPanelRevision,
  isEmergencyAvailable,
  providerHoursQueryKey,
  setEmergencyAvailable,
  setProviderHours,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import { canProviderAct } from '../data/providerTypes.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

function parseHoursRange(raw) {
  const m = String(raw || '').match(/(\d{1,2}:\d{2})\s*[–\-]\s*(\d{1,2}:\d{2})/)
  if (!m) return { open: '09:00', close: '22:00' }
  return { open: m[1].padStart(5, '0'), close: m[2].padStart(5, '0') }
}

function parseBreak(raw) {
  const m = String(raw || '').match(/(\d{1,2}:\d{2})\s*[–\-]\s*(\d{1,2}:\d{2})/)
  if (!m) return { start: '', end: '' }
  return { start: m[1].padStart(5, '0'), end: m[2].padStart(5, '0') }
}

function toMinutes(hhmm) {
  if (!hhmm) return null
  const [h, m] = String(hhmm).split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return null
  return h * 60 + m
}

function formatRange(open, close) {
  if (!open || !close) return ''
  return `${open} – ${close}`
}

function normalizeDay(d) {
  const range = d.openTime && d.closeTime ? { open: d.openTime, close: d.closeTime } : parseHoursRange(d.hours)
  const br =
    d.breakStart != null || d.breakEnd != null
      ? { start: d.breakStart || '', end: d.breakEnd || '' }
      : parseBreak(d.break)
  return {
    ...d,
    openTime: range.open,
    closeTime: range.close,
    breakStart: br.start,
    breakEnd: br.end,
    hours: formatRange(range.open, range.close),
    break: br.start && br.end ? formatRange(br.start, br.end) : d.break || '',
  }
}

function clone(v) {
  return JSON.parse(JSON.stringify(v))
}

function ProviderHours() {
  const { provider, providerType, verification } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const { setDirty, clearDirty } = useProviderDirty()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const hoursQuery = useQuery({
    queryKey: providerHoursQueryKey(provider?.id),
    queryFn: () => fetchProviderHours(provider.id),
    enabled: live && Boolean(provider?.id),
  })
  const [form, setForm] = useState(null)
  const [savedSnap, setSavedSnap] = useState(null)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (!provider) {
      setForm(null)
      return
    }
    const raw = clone(
      live ? hoursQuery.data || getProviderHours(provider.id) : getProviderHours(provider.id),
    )
    const next = {
      ...raw,
      week: (raw.week || []).map(normalizeDay),
    }
    setForm(next)
    setSavedSnap(JSON.stringify(next))
    setErrors({})
    clearDirty()
  }, [provider?.id, clearDirty, live, hoursQuery.data])

  const dirty = useMemo(
    () => form && savedSnap != null && JSON.stringify(form) !== savedSnap,
    [form, savedSnap],
  )

  useEffect(() => {
    setDirty(Boolean(dirty))
  }, [dirty, setDirty])

  if (!provider || !form) return null

  function patch(p) {
    setForm((f) => ({ ...f, ...p }))
  }

  function patchDay(i, p) {
    const week = form.week.map((d, idx) => {
      if (idx !== i) return d
      const next = { ...d, ...p }
      if ('openTime' in p || 'closeTime' in p) {
        next.hours = formatRange(next.openTime, next.closeTime)
      }
      if ('breakStart' in p || 'breakEnd' in p) {
        next.break =
          next.breakStart && next.breakEnd ? formatRange(next.breakStart, next.breakEnd) : ''
      }
      return next
    })
    patch({ week })
  }

  function validate() {
    const next = {}
    if (!form.open24h) {
      form.week.forEach((d, i) => {
        if (!d.open) return
        const a = toMinutes(d.openTime)
        const b = toMinutes(d.closeTime)
        if (a == null || b == null || a >= b) next[`day-${i}`] = t('provider.hours.errors.openClose')
        if (d.breakStart || d.breakEnd) {
          const bs = toMinutes(d.breakStart)
          const be = toMinutes(d.breakEnd)
          if (bs == null || be == null || bs >= be || bs < a || be > b) {
            next[`day-${i}`] = t('provider.hours.errors.openClose')
          }
        }
      })
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function save() {
    if (!validate()) {
      showToast(t('provider.hours.errors.fix'))
      return
    }
    await setProviderHours(provider.id, form)
    setSavedSnap(JSON.stringify(form))
    clearDirty()
    showToast(t('provider.hours.toastSaved'))
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.hours') }]} />
      <div className="pp-toolbar">
        <p className="muted">{t('provider.hours.sub')}</p>
        <div className="pp-toolbar">
          {dirty ? <span className="muted">{t('provider.unsaved')}</span> : null}
          <button type="button" className="btn btn-primary" disabled={!dirty} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>

      <section className="card pp-panel">
        {providerType === 'vet' ? (
          <div className="pp-toggle-row">
            <label className="pp-toggle-label">
              <button
                type="button"
                className={`toggle${form.open24h ? ' on' : ''}`}
                role="switch"
                aria-checked={form.open24h}
                onClick={() => patch({ open24h: !form.open24h })}
              >
                <span className="toggle-knob" />
              </button>
              {t('provider.hours.open24h')}
            </label>
            <label className="pp-toggle-label">
              <button
                type="button"
                className={`toggle${isEmergencyAvailable(provider.id) ? ' on' : ''}`}
                role="switch"
                aria-checked={isEmergencyAvailable(provider.id)}
                onClick={() => {
                  if (!canProviderAct(verification, 'toggle-emergency')) {
                    showToast(t('provider.verify.actionBlocked'))
                    return
                  }
                  const next = !isEmergencyAvailable(provider.id)
                  Promise.resolve(setEmergencyAvailable(provider.id, next)).then(() => {
                    showToast(next ? t('provider.dash.emergencyOn') : t('provider.dash.emergencyOff'))
                  })
                }}
              >
                <span className="toggle-knob" />
              </button>
              {t('provider.hours.emergencyNow')}
            </label>
          </div>
        ) : null}

        {form.open24h ? (
          <p className="pp-hours-247">{t('provider.hours.open247')}</p>
        ) : (
          form.week.map((d, i) => (
            <div key={d.day} className="pp-hours-row pp-hours-row-pickers">
              <strong>{d.day}</strong>
              <label className="ds-check">
                <input
                  type="checkbox"
                  checked={d.open}
                  onChange={(e) => patchDay(i, { open: e.target.checked })}
                />
                <span className="ds-check-box" aria-hidden="true" />
                {t('provider.hours.open')}
              </label>
              <div className="pp-hours-times">
                <label>
                  <span className="visually-hidden">{t('provider.hours.open')}</span>
                  <input
                    type="time"
                    value={d.openTime || '09:00'}
                    disabled={!d.open}
                    onChange={(e) => patchDay(i, { openTime: e.target.value })}
                  />
                </label>
                <span aria-hidden="true">–</span>
                <label>
                  <span className="visually-hidden">{t('provider.hours.close')}</span>
                  <input
                    type="time"
                    value={d.closeTime || '22:00'}
                    disabled={!d.open}
                    onChange={(e) => patchDay(i, { closeTime: e.target.value })}
                  />
                </label>
              </div>
              <div className="pp-hours-break">
                <span className="muted">{t('provider.hours.break')}</span>
                <input
                  type="time"
                  value={d.breakStart || ''}
                  disabled={!d.open}
                  onChange={(e) => patchDay(i, { breakStart: e.target.value })}
                  aria-label={t('provider.hours.break')}
                />
                <span aria-hidden="true">–</span>
                <input
                  type="time"
                  value={d.breakEnd || ''}
                  disabled={!d.open}
                  onChange={(e) => patchDay(i, { breakEnd: e.target.value })}
                />
              </div>
              {errors[`day-${i}`] ? <span className="vs-error">{errors[`day-${i}`]}</span> : null}
            </div>
          ))
        )}
      </section>

      <section className="card pp-panel">
        <h3>{t('provider.hours.tempClose')}</h3>
        <div className="pp-toggle-row">
          <label className="pp-toggle-label">
            <button
              type="button"
              className={`toggle${form.tempClosed ? ' on' : ''}`}
              role="switch"
              aria-checked={form.tempClosed}
              onClick={() => patch({ tempClosed: !form.tempClosed })}
            >
              <span className="toggle-knob" />
            </button>
            {t('provider.hours.tempClosed')}
          </label>
        </div>
        <div className="pp-form-grid">
          <label>
            {t('provider.hours.returnDate')}
            <input
              type="date"
              value={form.tempUntil || ''}
              onChange={(e) => patch({ tempUntil: e.target.value })}
            />
          </label>
          <label>
            {t('provider.hours.reason')}
            <input
              value={form.tempReason || ''}
              onChange={(e) => patch({ tempReason: e.target.value })}
            />
          </label>
        </div>
      </section>
    </div>
  )
}

export default ProviderHours
