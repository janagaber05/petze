import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import {
  assignStrayPartner,
  getAdminSosRevision,
  getAdminSosVets,
  getAdminStrayPartners,
  getStrayReport,
  getStrayReports,
  refreshAdminSos,
  subscribeAdminSos,
  updateStrayReportStatus,
} from '../data/adminSos.js'
import AdminConfirm from './AdminConfirm.jsx'
import AdminDrawer from './AdminDrawer.jsx'
import AdminFilterSelect from './AdminFilterSelect.jsx'
import AdminSosPartners from './AdminSosPartners.jsx'
import AdminSosVets from './AdminSosVets.jsx'
import './AdminPanel.css'

const TABS = ['vets', 'partners', 'stray']
const STATUSES = ['new', 'assigned', 'picked_up', 'closed']
const TONE = { new: 'danger', assigned: 'warn', picked_up: 'ok' }

function AdminSos() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminSos, getAdminSosRevision, getAdminSosRevision)
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'vets'
  const id = params.get('id')
  const [status, setStatus] = useState('all')
  const [pick, setPick] = useState('')
  const [nextStatus, setNextStatus] = useState(null)

  useEffect(() => {
    if (!live) return undefined
    return subscribeChannel('sos:staff', {
      privateChannel: true,
      broadcastEvent: ['INSERT', 'UPDATE'],
      onBroadcast: () => {
        refreshAdminSos(true)
      },
    })
  }, [live])

  const L = (k, f) => tOr(`admin.sos.${k}`, f)
  const when = (ms) => new Date(ms).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const statusLabel = (s) => L(`status.${s}`, s)
  const chip = (s) => <span className={`admin-chip ${TONE[s] || ''}`}>{statusLabel(s)}</span>

  /* eslint-disable react-hooks/exhaustive-deps */
  const vets = useMemo(() => getAdminSosVets(), [rev])
  const partners = useMemo(() => getAdminStrayPartners(), [rev])
  const reports = useMemo(() => getStrayReports({ status }), [status, rev])
  const sel = useMemo(() => (id ? getStrayReport(id) : null), [id, rev])
  /* eslint-enable react-hooks/exhaustive-deps */
  const partnerName = (pid) => partners.find((p) => p.id === pid)?.name || '—'

  const setTab = (next) => setParams(next === 'vets' ? {} : { tab: next })
  const openRow = (r) => {
    setPick(r.partnerId || '')
    setParams({ tab: 'stray', id: r.id })
  }
  const closeDrawer = () => setParams({ tab: 'stray' })
  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))

  function assign() {
    if (!pick || !sel) return
    assignStrayPartner(sel.id, pick)
    saved()
  }

  function confirmStatus() {
    updateStrayReportStatus(sel.id, nextStatus)
    setNextStatus(null)
    saved()
  }

  return (
    <div className="admin-page">
      <div className="admin-tabs" role="tablist">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'on' : undefined}
            onClick={() => setTab(k)}
          >
            {L(`tab.${k}`, k)}
          </button>
        ))}
      </div>

      {tab === 'vets' ? <AdminSosVets vets={vets} when={when} /> : null}
      {tab === 'partners' ? <AdminSosPartners partners={partners} /> : null}

      {tab === 'stray' ? (
        <>
          <div className="admin-filters">
            <AdminFilterSelect
              label={tOr('admin.common.status', 'Status')}
              value={status}
              onChange={setStatus}
              options={STATUSES.map((k) => [k, statusLabel(k)])}
              allLabel={tOr('admin.filters.allStatuses', 'All statuses')}
            />
          </div>
          {reports.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    {['animal', 'address', 'status', 'partner', 'date'].map((c) => (
                      <th key={c}>{L(`col.${c}`, c)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id} className="admin-row-click" onClick={() => openRow(r)}>
                      <td className="admin-nowrap">{L(`animal.${r.animal}`, r.animal)}</td>
                      <td className="admin-wrap">{r.address}</td>
                      <td>{chip(r.status)}</td>
                      <td className="admin-wrap">{r.partnerId ? partnerName(r.partnerId) : '—'}</td>
                      <td className="admin-nowrap">{when(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="admin-empty">{L('emptyReports', 'No stray reports')}</div>
          )}
        </>
      ) : null}

      {sel && tab === 'stray' ? (
        <AdminDrawer
          title={`${L(`animal.${sel.animal}`, sel.animal)} · ${sel.address}`}
          subtitle={chip(sel.status)}
          onClose={closeDrawer}
          actions={STATUSES.filter((s) => s !== sel.status).map((s) => (
            <button
              key={s}
              type="button"
              className={`btn btn-sm ${s === 'closed' ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => setNextStatus(s)}
            >
              {L(`markAs.${s}`, statusLabel(s))}
            </button>
          ))}
        >
          {sel.photos?.length ? (
            <div className="admin-photo-strip">
              {sel.photos.map((p, i) => (
                <img key={`${p}-${i}`} src={p} alt="" />
              ))}
            </div>
          ) : null}
          <ul className="admin-top-list">
            {[
              ['reporter', sel.reporterName],
              ['date', when(sel.createdAt)],
              ['landmark', sel.landmark || '—'],
              ['coords', `${Number(sel.lat).toFixed(3)}, ${Number(sel.lng).toFixed(3)}`],
              ['consciousness', sel.consciousness || '—'],
            ].map(([k, v]) => (
              <li key={k}>
                <span>{L(`col.${k}`, k)}</span>
                <strong>{v}</strong>
              </li>
            ))}
          </ul>
          {sel.conditions?.length ? (
            <p className="admin-note">{sel.conditions.join(' · ')}</p>
          ) : null}
          {sel.note ? <p className="admin-note">{sel.note}</p> : null}

          <section className="admin-drawer-section">
            <h3>{L('assign', 'Assign partner')}</h3>
            <div className="admin-filters">
              <label className="admin-field">
                <span>{L('col.partner', 'Partner')}</span>
                <select value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">{L('choosePartner', 'Choose partner…')}</option>
                  {partners
                    .filter((p) => p.enabled)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.area}
                      </option>
                    ))}
                </select>
              </label>
              <button type="button" className="btn btn-primary btn-sm" disabled={!pick} onClick={assign}>
                {L('assignBtn', 'Assign')}
              </button>
            </div>
          </section>
        </AdminDrawer>
      ) : null}

      <AdminConfirm
        open={Boolean(nextStatus) && Boolean(sel)}
        title={L('statusTitle', 'Update report status')}
        confirmLabel={nextStatus ? statusLabel(nextStatus) : undefined}
        onConfirm={confirmStatus}
        onClose={() => setNextStatus(null)}
      >
        <p>{L('statusBody', 'The reporter will be notified.')}</p>
      </AdminConfirm>
    </div>
  )
}

export default AdminSos
