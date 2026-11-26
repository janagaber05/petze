import { useMemo, useState, useSyncExternalStore } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  exportFinanceCsv,
  getAdminFinanceRevision,
  getFeeSettings,
  getFinanceKpis,
  getRevenueByCategory,
  getRevenueByVendor,
  saveFeeSettings,
  setTypeCommission,
  setVendorCommission,
  subscribeAdminFinance,
} from '../data/adminFinance.js'
import { formatMoney } from '../utils/money.js'
import AdminVendorName from './AdminVendorName.jsx'
import './AdminPanel.css'

const RANGES = [7, 30, 90]
const TYPES = ['store', 'kitchen', 'pharmacy', 'kennel']
const DAY = 86400000

function dateMs(v, endOfDay = false) {
  if (!v) return null
  const ms = new Date(`${v}T00:00:00`).getTime()
  return Number.isFinite(ms) ? ms + (endOfDay ? DAY - 1 : 0) : null
}

function AdminFinance() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const rev = useSyncExternalStore(subscribeAdminFinance, getAdminFinanceRevision, getAdminFinanceRevision)
  const [days, setDays] = useState(30)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [fees, setFees] = useState(() => getFeeSettings())

  const L = (k, f) => tOr(`admin.finance.${k}`, f)
  const money = (v) => formatMoney(v, locale)

  const fromMs = dateMs(from)
  const toMs = dateMs(to, true)

  /* eslint-disable react-hooks/exhaustive-deps */
  const range = fromMs || toMs ? { days, from: fromMs, to: toMs } : { days }
  const kpis = useMemo(() => getFinanceKpis(range), [days, fromMs, toMs, rev])
  const vendors = useMemo(() => getRevenueByVendor(range), [days, fromMs, toMs, rev])
  const cats = useMemo(() => getRevenueByCategory(range), [days, fromMs, toMs, rev])
  /* eslint-enable react-hooks/exhaustive-deps */

  const pickRange = (d) => {
    setDays(d)
    setFrom('')
    setTo('')
  }

  const setNum = (key, v) => setFees((f) => ({ ...f, [key]: v }))
  const setType = (type, v) =>
    setFees((f) => ({ ...f, commissionByType: { ...f.commissionByType, [type]: v } }))

  function saveFees(e) {
    e.preventDefault()
    const current = getFeeSettings()
    saveFeeSettings({
      serviceFeeEgp: Math.max(0, Number(fees.serviceFeeEgp) || 0),
      deliveryFeeDefault: Math.max(0, Number(fees.deliveryFeeDefault) || 0),
    })
    TYPES.forEach((type) => {
      const next = Number(fees.commissionByType[type])
      if (Number.isFinite(next) && next !== Number(current.commissionByType[type])) {
        setTypeCommission(type, next)
      }
    })
    setFees(getFeeSettings())
    showToast(tOr('admin.common.saved', 'Saved'))
  }

  function exportCsv() {
    const blob = new Blob([exportFinanceCsv(range)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `petze-finance-${days}d.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const typeLabel = (k) => L(`type.${k}`, k[0].toUpperCase() + k.slice(1))

  return (
    <div className="admin-page">
      <div className="admin-toolbar">
        <div className="admin-filters">
          <div className="admin-range" role="group" aria-label={L('range', 'Range')}>
            {RANGES.map((d) => (
              <button
                key={d}
                type="button"
                className={!from && !to && days === d ? 'on' : undefined}
                onClick={() => pickRange(d)}
              >
                {L('days', '{n}d').replace('{n}', d)}
              </button>
            ))}
          </div>
          <label className="admin-field">
            <span>{L('from', 'From')}</span>
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="admin-field">
            <span>{L('to', 'To')}</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}>
          {L('export', 'Export CSV')}
        </button>
      </div>

      <div className="admin-kpis">
        {[
          ['gmv', kpis.gmv],
          ['revenue', kpis.revenue],
          ['refunds', kpis.refunds],
          ['net', kpis.net],
        ].map(([k, v]) => (
          <div key={k} className="admin-kpi">
            <span>{L(`kpi.${k}`, k.toUpperCase())}</span>
            <strong>{money(v)}</strong>
          </div>
        ))}
      </div>

      <div className="admin-grid-2">
        <form className="admin-card" onSubmit={saveFees}>
          <h2>{L('fees', 'Fees & commission')}</h2>
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>{L('serviceFee', 'Service fee (EGP)')}</span>
              <input
                type="number"
                min="0"
                value={fees.serviceFeeEgp}
                onChange={(e) => setNum('serviceFeeEgp', e.target.value)}
              />
            </label>
            <label className="admin-field">
              <span>{L('deliveryFee', 'Default delivery fee (EGP)')}</span>
              <input
                type="number"
                min="0"
                value={fees.deliveryFeeDefault}
                onChange={(e) => setNum('deliveryFeeDefault', e.target.value)}
              />
            </label>
            {TYPES.map((type) => (
              <label key={type} className="admin-field">
                <span>
                  {L('commission', 'Commission')} · {typeLabel(type)} (%)
                </span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={fees.commissionByType[type]}
                  onChange={(e) => setType(type, e.target.value)}
                />
              </label>
            ))}
          </div>
          <div className="admin-drawer-actions">
            <button type="submit" className="btn btn-primary btn-sm">
              {tOr('admin.common.save', 'Save')}
            </button>
          </div>
        </form>

        <div className="admin-card">
          <h2>{L('categoryShare', 'Revenue by category')}</h2>
          <div className="admin-bars">
            {cats.map((c) => (
              <div key={c.id} className="admin-bar-row">
                <span>
                  {c.id === 'marketplace_fees'
                    ? L('marketplaceFees', c.label || 'Marketplace listing fees')
                    : typeLabel(c.id)}
                </span>
                <span className="admin-bar-track">
                  <span className="admin-bar-fill" style={{ width: `${c.share}%` }} />
                </span>
                <span>{c.id === 'marketplace_fees' ? money(c.gmv) : `${c.share}%`}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <h2 className="admin-page-title">{L('byVendor', 'Revenue by vendor')}</h2>
      {vendors.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['vendor', 'type', 'orders', 'gmv', 'commission', 'rate'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vendors.map((r) => (
                <tr key={r.storeId}>
                  <td className="admin-wrap">
                    <AdminVendorName storeId={r.storeId} name={r.name} />
                  </td>
                  <td className="admin-nowrap">{typeLabel(r.type)}</td>
                  <td className="admin-nowrap">{r.orders}</td>
                  <td className="admin-nowrap">{money(r.gmv)}</td>
                  <td className="admin-nowrap">{money(r.commission)}</td>
                  <td>
                    <div className="admin-cell-actions">
                      <input
                        className="admin-inline-input"
                        type="number"
                        min="0"
                        max="100"
                        aria-label={L('col.rate', 'Rate')}
                        defaultValue={r.rate}
                        key={`${r.storeId}-${r.rate}`}
                        onBlur={(e) => {
                          const v = Number(e.target.value)
                          if (Number.isFinite(v) && v !== r.rate) {
                            setVendorCommission(r.storeId, Math.min(100, Math.max(0, v)))
                            showToast(tOr('admin.common.saved', 'Saved'))
                          }
                        }}
                      />
                      <span className="admin-muted">%</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setVendorCommission(r.storeId, '')
                          showToast(tOr('admin.common.saved', 'Saved'))
                        }}
                      >
                        {L('resetRate', 'Default')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{tOr('admin.common.empty', 'Nothing here yet')}</div>
      )}
    </div>
  )
}

export default AdminFinance
