import { useMemo, useState, useSyncExternalStore } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  BROADCAST_AUDIENCES,
  getAdminBroadcastsRevision,
  getBroadcastHistory,
  previewBroadcastAudience,
  sendBroadcast,
  subscribeAdminBroadcasts,
} from '../data/adminBroadcasts.js'
import AdminConfirm from './AdminConfirm.jsx'
import './AdminPanel.css'

const EMPTY = { titleEn: '', titleAr: '', messageEn: '', messageAr: '', link: '', urgent: false }

function AdminBroadcasts() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const rev = useSyncExternalStore(
    subscribeAdminBroadcasts,
    getAdminBroadcastsRevision,
    getAdminBroadcastsRevision,
  )
  const [audience, setAudience] = useState('all_users')
  const [f, setF] = useState(EMPTY)
  const [confirm, setConfirm] = useState(false)

  const L = (k, f2) => tOr(`admin.broadcasts.${k}`, f2)
  const audLabel = (id, fallback) => L(`audience.${id}`, fallback)
  const num = (n) => Number(n).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US')
  const when = (ms) =>
    new Date(ms).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  const preview = useMemo(() => previewBroadcastAudience(audience), [audience])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const history = useMemo(() => getBroadcastHistory(), [rev])
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const valid = f.titleEn.trim() && f.messageEn.trim()

  function send() {
    const row = sendBroadcast({ ...f, audience })
    setConfirm(false)
    if (row) {
      setF(EMPTY)
      showToast(L('sent', 'Broadcast sent'))
    }
  }

  return (
    <div className="admin-page">
      <form
        className="admin-card"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) setConfirm(true)
        }}
      >
        <h2>{L('compose', 'Compose broadcast')}</h2>
        <div className="admin-form-grid">
          <label className="admin-field full">
            <span>{L('audience.label', 'Audience')}</span>
            <select value={audience} onChange={(e) => setAudience(e.target.value)}>
              {['customer', 'vendor', 'provider'].map((kind) => (
                <optgroup key={kind} label={L(`kind.${kind}`, kind)}>
                  {BROADCAST_AUDIENCES.filter((a) => a.kind === kind).map((a) => (
                    <option key={a.id} value={a.id}>
                      {audLabel(a.id, a.label)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <p className="admin-note full">
            {L('reach', 'Estimated reach')}: <strong>{num(preview.size)}</strong>
          </p>
          <label className="admin-field">
            <span>{L('titleEn', 'Title (EN)')}</span>
            <input type="text" value={f.titleEn} onChange={set('titleEn')} />
          </label>
          <label className="admin-field">
            <span>{L('titleAr', 'Title (AR)')}</span>
            <input type="text" dir="rtl" value={f.titleAr} onChange={set('titleAr')} />
          </label>
          <label className="admin-field">
            <span>{L('messageEn', 'Message (EN)')}</span>
            <textarea rows={4} value={f.messageEn} onChange={set('messageEn')} />
          </label>
          <label className="admin-field">
            <span>{L('messageAr', 'Message (AR)')}</span>
            <textarea rows={4} dir="rtl" value={f.messageAr} onChange={set('messageAr')} />
          </label>
          <label className="admin-field">
            <span>{L('link', 'Link (optional)')}</span>
            <input type="text" value={f.link} placeholder="/orders" onChange={set('link')} />
          </label>
          {preview.kind === 'customer' ? (
            <div className="admin-check-list">
              <label>
                <input
                  type="checkbox"
                  checked={f.urgent}
                  onChange={(e) => setF((s) => ({ ...s, urgent: e.target.checked }))}
                />
                {L('urgent', 'Mark as urgent')}
              </label>
            </div>
          ) : null}
        </div>
        <div className="admin-drawer-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={!valid}>
            {L('sendNow', 'Send now')}
          </button>
        </div>
      </form>

      <h2 className="admin-page-title">{L('history', 'History')}</h2>
      {history.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['title', 'audience', 'size', 'link', 'status', 'sent'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="admin-wrap">
                    <strong>{locale === 'ar' ? h.titleAr || h.titleEn : h.titleEn}</strong>
                    <br />
                    <span className="admin-muted">{locale === 'ar' ? h.messageAr : h.messageEn}</span>
                  </td>
                  <td className="admin-wrap">{audLabel(h.audience, h.audienceLabel)}</td>
                  <td className="admin-nowrap">{num(h.audienceSize)}</td>
                  <td className="admin-nowrap">{h.link || '—'}</td>
                  <td>
                    <span className="admin-chip ok">{L('status.sent', 'Sent')}</span>
                  </td>
                  <td className="admin-nowrap">{when(h.sentAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('empty', 'No broadcasts yet')}</div>
      )}

      <AdminConfirm
        open={confirm}
        title={L('confirmTitle', 'Send broadcast?')}
        confirmLabel={L('sendNow', 'Send now')}
        onConfirm={send}
        onClose={() => setConfirm(false)}
      >
        <p>
          {audLabel(audience, preview.label)} · {num(preview.size)}
        </p>
      </AdminConfirm>
    </div>
  )
}

export default AdminBroadcasts
