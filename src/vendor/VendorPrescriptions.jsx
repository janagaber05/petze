import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { PharmacyRxThumb } from '../components/PharmacyThumb.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import { getVendorRevision, subscribeVendor } from '../data/vendor.js'
import {
  canApprovePrescriptions,
  fetchCanApprovePrescriptions,
  fetchVendorPrescriptions,
  getPharmacyMedication,
  getRxSlaLabel,
  getVendorPrescription,
  getVendorPrescriptions,
  isPharmacistOnShift,
  RX_REJECT_REASONS,
  setPrescriptionStatus,
  syncRxPausedWithShift,
  updatePrescriptionChecklist,
  vendorCanApproveRxQueryKey,
  vendorPrescriptionsQueryKey,
} from '../data/vendorPharmacy.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorPharmacy.css'

function VendorPrescriptions() {
  const { store } = useOutletContext()
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [now, setNow] = useState(Date.now())
  const [zoom, setZoom] = useState(1)
  const [rotate, setRotate] = useState(0)
  const [page, setPage] = useState(0)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [infoMsg, setInfoMsg] = useState('')
  const [subFrom, setSubFrom] = useState('')
  const [subTo, setSubTo] = useState('')

  const live = useLiveBackend()
  const storeId = store?.id
  const selectedId = params.get('id')
  const onShift = storeId ? isPharmacistOnShift(storeId) : false
  const paused = storeId ? syncRxPausedWithShift(storeId) : false

  useQuery({
    queryKey: vendorPrescriptionsQueryKey(storeId),
    queryFn: () => fetchVendorPrescriptions(storeId),
    enabled: live && Boolean(storeId),
    refetchInterval: live ? 60_000 : false,
  })
  useQuery({
    queryKey: vendorCanApproveRxQueryKey(storeId),
    queryFn: () => fetchCanApprovePrescriptions(storeId),
    enabled: live && Boolean(storeId),
  })

  useEffect(() => {
    if (!live || !storeId) return undefined
    return subscribeChannel(`rx:${storeId}`, {
      privateChannel: true,
      broadcastEvent: ['INSERT', 'UPDATE'],
      invalidateKeys: [vendorPrescriptionsQueryKey(storeId), ['vendor-orders']],
      onBroadcast: (_payload, meta) => {
        if (meta?.event === 'INSERT') {
          showToast(t('vendor.pharmacy.newRxToast') || 'New prescription')
        }
      },
    })
  }, [live, storeId, showToast, t])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const list = useMemo(
    () => (storeId ? getVendorPrescriptions(storeId) : []),
    [storeId, now, live],
  )
  const selected = selectedId ? getVendorPrescription(selectedId) : null
  const canApprove = storeId ? canApprovePrescriptions(storeId) : false

  useEffect(() => {
    setZoom(1)
    setRotate(0)
    setPage(0)
    setRejectOpen(false)
    setInfoOpen(false)
  }, [selectedId])

  if (!store) return null

  function openRx(id) {
    setParams(id ? { id } : {})
  }

  async function act(status, extra = {}) {
    if (!selected) return
    if (status === 'approved' && !canApprove) {
      showToast(t('vendor.pharmacy.approvePharmacistOnly'))
      return
    }
    if (!onShift && !live) {
      showToast(t('vendor.pharmacy.noPharmacistToast'))
      return
    }
    const result = await setPrescriptionStatus(selected.id, status, extra)
    if (!result?.ok) {
      const msg = String(result?.error || '')
      showToast(
        status === 'approved' || /verified licensed pharmacist/i.test(msg)
          ? t('vendor.pharmacy.approvePharmacistOnly')
          : t('vendor.pharmacy.noPharmacistToast'),
      )
      return
    }
    showToast(t(`vendor.pharmacy.toast.${status}`))
    setRejectOpen(false)
    setInfoOpen(false)
  }

  if (selected) {
    const img = selected.images?.[page] || selected.images?.[0]
    return (
      <div className="vph-page">
        <VendorBreadcrumbs
          items={[
            { label: t('vendor.nav.prescriptions'), to: '/vendor/prescriptions' },
            { label: selected.orderNumber },
          ]}
        />
        <div className="vph-toolbar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openRx('')}>
            {t('common.back')}
          </button>
          <span className={`vph-status ${selected.status}`}>
            {t(`vendor.pharmacy.rxStatus.${selected.status}`)}
          </span>
        </div>

        <div className="vph-review">
          <section className="card vph-viewer">
            <div className="vph-viewer-tools">
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
                {t('vendor.pharmacy.zoomIn')}
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
                {t('vendor.pharmacy.zoomOut')}
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setRotate((r) => r + 90)}>
                {t('vendor.pharmacy.rotate')}
              </button>
            </div>
            <div className="vph-viewer-stage">
              {img ? (
                <img
                  src={img}
                  alt=""
                  style={{ transform: `scale(${zoom}) rotate(${rotate}deg)` }}
                />
              ) : (
                <div className="vph-rx-empty">
                  <PharmacyRxThumb />
                  <p className="muted">{t('vendor.pharmacy.waitingUpload')}</p>
                </div>
              )}
            </div>
            {selected.images?.length > 1 ? (
              <div className="vph-pages">
                {selected.images.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    className={page === i ? 'on' : undefined}
                    onClick={() => setPage(i)}
                  >
                    <PharmacyRxThumb image={src} />
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <div className="vph-side">
            <section className="card" style={{ padding: 16 }}>
              <h3>{selected.orderNumber}</h3>
              <p>
                <strong>{selected.customer}</strong>
              </p>
              <p className="muted">
                {selected.pet.name} · {selected.pet.species} · {selected.pet.weightKg} kg
              </p>
              <p>
                {t('vendor.pharmacy.vet')}: {selected.vetName || '—'}
                {selected.vetClinic ? ` · ${selected.vetClinic}` : ''}
              </p>
              <p className="muted">{selected.notes}</p>
              <ul>
                {selected.items.map((it) => (
                  <li key={it.productId}>
                    {it.name} × {it.qty}
                    {it.requiresRx ? <span className="vph-tag">{t('vendor.pharmacy.rxTag')}</span> : null}
                    {it.substituted ? <span className="muted"> · {t('vendor.pharmacy.substituted')}</span> : null}
                  </li>
                ))}
              </ul>
            </section>

            <section className="card" style={{ padding: 16 }}>
              <h3>{t('vendor.pharmacy.checklist')}</h3>
              <div className="vph-check">
                {['vetName', 'dateValid', 'dosageMatch', 'speciesMatch'].map((key) => (
                  <label key={key} className="ds-check">
                    <input
                      type="checkbox"
                      checked={Boolean(selected.checklist?.[key])}
                      onChange={(e) =>
                        updatePrescriptionChecklist(selected.id, { [key]: e.target.checked })
                      }
                    />
                    <span className="ds-check-box" aria-hidden="true" />
                    {t(`vendor.pharmacy.check.${key}`)}
                  </label>
                ))}
              </div>
            </section>

            <section className="card" style={{ padding: 16 }}>
              <h3>{t('vendor.pharmacy.actions')}</h3>
              {!canApprove ? (
                <p className="muted" style={{ marginBlockEnd: 10 }}>
                  {t('vendor.pharmacy.approvePharmacistOnly')}
                </p>
              ) : null}
              <div className="vph-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canApprove}
                  onClick={() => act('approved')}
                >
                  {t('vendor.pharmacy.approve')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setRejectOpen((o) => !o)}>
                  {t('vendor.pharmacy.reject')}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setInfoOpen((o) => !o)}>
                  {t('vendor.pharmacy.requestInfo')}
                </button>
              </div>

              {rejectOpen ? (
                <div className="vph-actions" style={{ marginBlockStart: 10 }}>
                  {RX_REJECT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => act('rejected', { rejectReason: reason })}
                    >
                      {t(`vendor.pharmacy.rejectReason.${reason}`)}
                    </button>
                  ))}
                </div>
              ) : null}

              {infoOpen ? (
                <div style={{ marginBlockStart: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <textarea
                    rows={3}
                    value={infoMsg}
                    onChange={(e) => setInfoMsg(e.target.value)}
                    placeholder={t('vendor.pharmacy.infoPlaceholder')}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => act('needs_info', { requestInfo: infoMsg })}
                  >
                    {t('vendor.pharmacy.sendInfo')}
                  </button>
                </div>
              ) : null}

              <div style={{ marginBlockStart: 12 }}>
                <h4>{t('vendor.pharmacy.substitute')}</h4>
                <div className="vph-actions">
                  <select value={subFrom} onChange={(e) => setSubFrom(e.target.value)}>
                    <option value="">{t('vendor.pharmacy.item')}</option>
                    {selected.items.map((it) => (
                      <option key={it.productId} value={it.productId}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  <select value={subTo} onChange={(e) => setSubTo(e.target.value)}>
                    <option value="">{t('vendor.pharmacy.equivalent')}</option>
                    {(getPharmacyMedication(subFrom)?.equivalents || []).map((id) => {
                      const m = getPharmacyMedication(id)
                      return (
                        <option key={id} value={id}>
                          {m?.name || id}
                        </option>
                      )
                    })}
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    disabled={!subFrom || !subTo}
                    onClick={() => {
                      act('pending', { substitute: { from: subFrom, to: subTo }, note: 'Substitution suggested' })
                      showToast(t('vendor.pharmacy.toast.substitute'))
                    }}
                  >
                    {t('vendor.pharmacy.applySub')}
                  </button>
                </div>
              </div>
            </section>

            <section className="card" style={{ padding: 16 }}>
              <h3>{t('vendor.pharmacy.approvalLog')}</h3>
              <ul className="vph-log">
                {(selected.log || []).length === 0 ? (
                  <li className="muted">{t('vendor.pharmacy.noLog')}</li>
                ) : (
                  selected.log.map((entry, i) => (
                    <li key={`${entry.at}-${i}`}>
                      <strong>{entry.pharmacistName}</strong> · {entry.action}
                      <div className="muted">
                        {new Date(entry.at).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="vph-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.prescriptions') }]} />
      {!onShift || paused ? (
        <div className="vph-banner" role="status">
          <div>
            <strong>{t('vendor.pharmacy.pausedTitle')}</strong>
            <p className="muted">{t('vendor.pharmacy.pausedText')}</p>
          </div>
        </div>
      ) : null}

      <section className="card" style={{ padding: 12, overflow: 'auto' }}>
        <table className="vph-table">
          <thead>
            <tr>
              <th>{t('vendor.pharmacy.col.order')}</th>
              <th>{t('vendor.pharmacy.col.customer')}</th>
              <th>{t('vendor.pharmacy.col.pet')}</th>
              <th>{t('vendor.pharmacy.col.items')}</th>
              <th>{t('vendor.pharmacy.col.uploaded')}</th>
              <th>{t('vendor.pharmacy.col.status')}</th>
              <th>{t('vendor.pharmacy.col.sla')}</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  {t('vendor.pharmacy.emptyRx')}
                </td>
              </tr>
            ) : (
              list.map((rx) => {
                const sla = getRxSlaLabel(rx, now)
                const overdue = sla === 'Overdue'
                return (
                  <tr key={rx.id} style={{ cursor: 'pointer' }} onClick={() => openRx(rx.id)}>
                    <td>
                      <strong>{rx.orderNumber}</strong>
                    </td>
                    <td>{rx.customer}</td>
                    <td>
                      {rx.pet.name}
                      <div className="muted">
                        {rx.pet.species} · {rx.pet.weightKg} kg
                      </div>
                    </td>
                    <td>{rx.items.filter((i) => i.requiresRx).map((i) => i.name).join(', ')}</td>
                    <td>
                      {new Date(rx.uploadedAtMs).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </td>
                    <td>
                      <span className={`vph-status ${rx.status}`}>
                        {t(`vendor.pharmacy.rxStatus.${rx.status}`)}
                      </span>
                    </td>
                    <td>
                      <span className={`vph-sla${overdue ? ' overdue' : ''}`}>{sla}</span>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}

export default VendorPrescriptions
