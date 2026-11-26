import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getPlatformPromo,
  getPlatformPromos,
  savePlatformPromo,
  setPlatformPromoEnabled,
} from '../data/adminCms.js'
import AdminDrawer from './AdminDrawer.jsx'
import AdminToggle from './AdminToggle.jsx'
import { formatDate, fromInputDate, toInputDate } from './adminDates.js'
import './AdminPanel.css'

const APPLIES = ['all', 'stores', 'vendorTypes']
const VENDOR_TYPES = ['store', 'kitchen', 'pharmacy', 'kennel']

function PromoForm({ promo, onClose }) {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.content.${k}`, f)
  const [f, setF] = useState(() => ({
    code: '',
    type: 'percent',
    value: 10,
    minOrder: 0,
    maxDiscount: '',
    usageLimit: '',
    perUserLimit: 1,
    appliesTo: 'all',
    storeIds: [],
    vendorTypes: [],
    ...promo,
    startAt: toInputDate(promo?.startAt),
    endAt: toInputDate(promo?.endAt),
  }))
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const num = (k, label) => (
    <label className="admin-field">
      <span>{label}</span>
      <input type="number" min="0" value={f[k] ?? ''} onChange={set(k)} />
    </label>
  )
  const toNum = (v) => (v === '' || v == null ? null : Number(v))
  const valid = f.code.trim() && Number(f.value) > 0

  function submit(e) {
    e.preventDefault()
    if (!valid) return
    savePlatformPromo({
      ...f,
      code: f.code.trim().toUpperCase(),
      value: Number(f.value),
      minOrder: Number(f.minOrder) || 0,
      maxDiscount: toNum(f.maxDiscount),
      usageLimit: toNum(f.usageLimit),
      perUserLimit: toNum(f.perUserLimit),
      startAt: fromInputDate(f.startAt),
      endAt: fromInputDate(f.endAt, true),
    })
    showToast(tOr('admin.common.saved', 'Saved'))
    onClose()
  }

  function toggleType(type) {
    setF((s) => ({
      ...s,
      vendorTypes: s.vendorTypes.includes(type)
        ? s.vendorTypes.filter((x) => x !== type)
        : [...s.vendorTypes, type],
    }))
  }

  return (
    <AdminDrawer title={promo ? promo.code : L('newPromo', 'New promo code')} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>{L('col.code', 'Code')}</span>
            <input type="text" value={f.code} onChange={set('code')} />
          </label>
          <label className="admin-field">
            <span>{L('col.type', 'Type')}</span>
            <select value={f.type} onChange={set('type')}>
              <option value="percent">{L('promoType.percent', 'Percent')}</option>
              <option value="fixed">{L('promoType.fixed', 'Fixed (EGP)')}</option>
            </select>
          </label>
          {num('value', L('col.value', 'Value'))}
          {num('minOrder', L('minOrder', 'Min order (EGP)'))}
          {num('maxDiscount', L('maxDiscount', 'Max discount (EGP)'))}
          {num('usageLimit', L('usageLimit', 'Total limit'))}
          {num('perUserLimit', L('perUserLimit', 'Per-user limit'))}
          <label className="admin-field">
            <span>{L('col.appliesTo', 'Applies to')}</span>
            <select value={f.appliesTo} onChange={set('appliesTo')}>
              {APPLIES.map((a) => (
                <option key={a} value={a}>
                  {L(`applies.${a}`, a)}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>{L('startAt', 'Starts')}</span>
            <input type="date" value={f.startAt} onChange={set('startAt')} />
          </label>
          <label className="admin-field">
            <span>{L('endAt', 'Ends')}</span>
            <input type="date" value={f.endAt} onChange={set('endAt')} />
          </label>
          {f.appliesTo === 'stores' ? (
            <label className="admin-field full">
              <span>{L('storeIds', 'Store IDs (comma separated)')}</span>
              <input
                type="text"
                value={(f.storeIds || []).join(', ')}
                onChange={(e) =>
                  setF((s) => ({
                    ...s,
                    storeIds: e.target.value.split(',').map((x) => x.trim()).filter(Boolean),
                  }))
                }
              />
            </label>
          ) : null}
        </div>
        {f.appliesTo === 'vendorTypes' ? (
          <div className="admin-check-list">
            {VENDOR_TYPES.map((type) => (
              <label key={type}>
                <input
                  type="checkbox"
                  checked={f.vendorTypes.includes(type)}
                  onChange={() => toggleType(type)}
                />
                {L(`vendorType.${type}`, type)}
              </label>
            ))}
          </div>
        ) : null}
        <div className="admin-drawer-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={!valid}>
            {tOr('admin.common.save', 'Save')}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            {tOr('admin.common.cancel', 'Cancel')}
          </button>
        </div>
      </form>
    </AdminDrawer>
  )
}

export default function AdminContentPromos({ rev }) {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const L = (k, f) => tOr(`admin.content.${k}`, f)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => getPlatformPromos(), [rev])
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id && id !== 'new' ? getPlatformPromo(id) : null), [id, rev])
  const open = (next) => setParams({ tab: 'promos', id: next })
  const close = () => setParams({ tab: 'promos' })

  return (
    <>
      <div className="admin-toolbar">
        <span />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => open('new')}>
          {L('newPromo', 'New promo code')}
        </button>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['code', 'type', 'value', 'limits', 'dates', 'appliesTo', 'enabled'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="admin-row-click" onClick={() => open(p.id)}>
                  <td className="admin-nowrap">
                    <strong>{p.code}</strong>
                  </td>
                  <td className="admin-nowrap">{L(`promoType.${p.type}`, p.type)}</td>
                  <td className="admin-nowrap">{p.type === 'percent' ? `${p.value}%` : `${p.value} EGP`}</td>
                  <td className="admin-nowrap">
                    {p.used || 0} / {p.usageLimit ?? '∞'}
                    <br />
                    <span className="admin-muted">
                      {L('perUserShort', 'per user')}: {p.perUserLimit ?? '∞'}
                    </span>
                  </td>
                  <td className="admin-nowrap">
                    {formatDate(p.startAt, locale)} → {formatDate(p.endAt, locale)}
                  </td>
                  <td>{L(`applies.${p.appliesTo}`, p.appliesTo)}</td>
                  <td>
                    <AdminToggle
                      on={p.enabled}
                      label={L('col.enabled', 'Enabled')}
                      onChange={(on) => {
                        setPlatformPromoEnabled(p.id, on)
                        showToast(tOr('admin.common.saved', 'Saved'))
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('emptyPromos', 'No promo codes')}</div>
      )}

      {id === 'new' ? <PromoForm key="new" onClose={close} /> : null}
      {sel ? <PromoForm key={sel.id} promo={sel} onClose={close} /> : null}
    </>
  )
}
