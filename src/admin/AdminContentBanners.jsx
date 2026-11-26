import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAllBanners,
  getBanner,
  reorderBanners,
  saveBanner,
  setBannerEnabled,
} from '../data/adminCms.js'
import AdminDrawer from './AdminDrawer.jsx'
import AdminToggle from './AdminToggle.jsx'
import { formatDate, fromInputDate, movedIds, toInputDate } from './adminDates.js'
import './AdminPanel.css'

const PLACEMENTS = ['home', 'market']
const MODES = ['buy', 'adopt', 'swap']

function BannerForm({ banner, placement, onClose }) {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.content.${k}`, f)
  const [f, setF] = useState(() => ({
    placement,
    image: '/photos/feature-pup.jpg',
    titleEn: '',
    titleAr: '',
    subtitleEn: '',
    subtitleAr: '',
    ctaEn: '',
    ctaAr: '',
    link: '/',
    linkMode: 'buy',
    ...banner,
    startAt: toInputDate(banner?.startAt),
    endAt: toInputDate(banner?.endAt),
  }))
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const text = (k, label, full = false) => (
    <label className={`admin-field${full ? ' full' : ''}`}>
      <span>{label}</span>
      <input type="text" value={f[k] || ''} onChange={set(k)} />
    </label>
  )

  function submit(e) {
    e.preventDefault()
    if (!f.titleEn.trim()) return
    const { startAt, endAt, ...rest } = f
    saveBanner({
      ...rest,
      startAt: fromInputDate(startAt),
      endAt: fromInputDate(endAt, true),
      ...(rest.placement === 'market' ? {} : { linkMode: undefined }),
    })
    showToast(tOr('admin.common.saved', 'Saved'))
    onClose()
  }

  return (
    <AdminDrawer
      title={banner ? f.titleEn || L('banner', 'Banner') : L('newBanner', 'New banner')}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="admin-form-grid">
          {text('titleEn', L('titleEn', 'Title (EN)'))}
          {text('titleAr', L('titleAr', 'Title (AR)'))}
          {text('subtitleEn', L('subtitleEn', 'Subtitle (EN)'))}
          {text('subtitleAr', L('subtitleAr', 'Subtitle (AR)'))}
          {text('ctaEn', L('ctaEn', 'CTA (EN)'))}
          {text('ctaAr', L('ctaAr', 'CTA (AR)'))}
          {text('link', L('link', 'Link'))}
          {text('image', L('image', 'Image URL'))}
          <label className="admin-field">
            <span>{L('placement', 'Placement')}</span>
            <select value={f.placement} onChange={set('placement')} disabled={Boolean(banner)}>
              {PLACEMENTS.map((p) => (
                <option key={p} value={p}>
                  {L(`placements.${p}`, p)}
                </option>
              ))}
            </select>
          </label>
          {f.placement === 'market' ? (
            <label className="admin-field">
              <span>{L('linkMode', 'Opens tab')}</span>
              <select value={f.linkMode || 'buy'} onChange={set('linkMode')}>
                {MODES.map((m) => (
                  <option key={m} value={m}>
                    {L(`modes.${m}`, m)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="admin-field">
            <span>{L('startAt', 'Starts')}</span>
            <input type="date" value={f.startAt} onChange={set('startAt')} />
          </label>
          <label className="admin-field">
            <span>{L('endAt', 'Ends')}</span>
            <input type="date" value={f.endAt} onChange={set('endAt')} />
          </label>
        </div>
        <div className="admin-drawer-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={!f.titleEn.trim()}>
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

export default function AdminContentBanners({ rev }) {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const [placement, setPlacement] = useState('home')
  const L = (k, f) => tOr(`admin.content.${k}`, f)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => getAllBanners().filter((b) => b.placement === placement), [placement, rev])
  const id = params.get('id')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sel = useMemo(() => (id && id !== 'new' ? getBanner(id) : null), [id, rev])

  const open = (next) => setParams({ tab: 'banners', id: next })
  const close = () => setParams({ tab: 'banners' })
  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))
  const move = (bid, dir) => {
    const ids = movedIds(rows, bid, dir)
    if (!ids) return
    reorderBanners(placement, ids)
    saved()
  }
  const now = Date.now()
  const live = (b) => b.enabled && (!b.startAt || b.startAt <= now) && (!b.endAt || b.endAt >= now)

  return (
    <>
      <div className="admin-toolbar">
        <div className="admin-range" role="group" aria-label={L('placement', 'Placement')}>
          {PLACEMENTS.map((p) => (
            <button
              key={p}
              type="button"
              className={placement === p ? 'on' : undefined}
              onClick={() => setPlacement(p)}
            >
              {L(`placements.${p}`, p)}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => open('new')}>
          {L('newBanner', 'New banner')}
        </button>
      </div>

      {rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['image', 'title', 'link', 'schedule', 'status', 'order', 'enabled'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((b, i) => (
                <tr key={b.id} className="admin-row-click" onClick={() => open(b.id)}>
                  <td>
                    <img className="admin-thumb" src={b.image} alt="" />
                  </td>
                  <td className="admin-wrap">
                    <strong>{locale === 'ar' ? b.titleAr || b.titleEn : b.titleEn}</strong>
                    <br />
                    <span className="admin-muted">{locale === 'ar' ? b.subtitleAr : b.subtitleEn}</span>
                  </td>
                  <td className="admin-nowrap">{b.link}</td>
                  <td className="admin-nowrap">
                    {formatDate(b.startAt, locale)} → {formatDate(b.endAt, locale)}
                  </td>
                  <td>
                    <span className={`admin-chip ${live(b) ? 'ok' : 'warn'}`}>
                      {live(b) ? L('live', 'Live') : L('notLive', 'Not live')}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <span className="admin-order-btns">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={i === 0}
                        aria-label={L('moveUp', 'Move up')}
                        onClick={() => move(b.id, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={i === rows.length - 1}
                        aria-label={L('moveDown', 'Move down')}
                        onClick={() => move(b.id, 1)}
                      >
                        ↓
                      </button>
                    </span>
                  </td>
                  <td>
                    <AdminToggle
                      on={b.enabled}
                      label={L('col.enabled', 'Enabled')}
                      onChange={(on) => {
                        setBannerEnabled(b.id, on)
                        saved()
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('emptyBanners', 'No banners')}</div>
      )}

      {id === 'new' ? <BannerForm key="new" placement={placement} onClose={close} /> : null}
      {sel ? <BannerForm key={sel.id} banner={sel} placement={sel.placement} onClose={close} /> : null}
    </>
  )
}
