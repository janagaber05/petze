import { useState, useSyncExternalStore } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAdminSession, subscribeAdminAuth } from '../data/adminAuth.js'
import { getAdminTeam, inviteAdmin, setAdminRole, setAdminStatus } from '../data/adminSettings.js'
import AdminConfirm from './AdminConfirm.jsx'
import './AdminPanel.css'

const ROLES = ['super', 'operations', 'support', 'finance']
const TONE = { active: 'ok', invited: 'warn', inactive: 'danger' }
const EMPTY = { name: '', email: '', role: 'support' }

export default function AdminSettingsTeam({ rev }) {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const session = useSyncExternalStore(subscribeAdminAuth, getAdminSession, getAdminSession)
  const [invite, setInvite] = useState(null)
  const [off, setOff] = useState(null)
  const L = (k, f) => tOr(`admin.settings.${k}`, f)
  void rev
  const team = getAdminTeam()
  const roleLabel = (r) => tOr(`admin.roles.${r}`, r)
  const when = (ms) =>
    ms ? new Date(ms).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))

  function submitInvite() {
    const res = inviteAdmin(invite)
    if (!res) return
    if (!res.ok) {
      showToast(L('team.exists', 'That email is already on the team'))
      return
    }
    setInvite(null)
    saved()
  }

  return (
    <>
      <div className="admin-toolbar">
        <span />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setInvite(EMPTY)}>
          {L('team.invite', 'Invite admin')}
        </button>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              {['name', 'email', 'role', 'status', 'lastActive', 'actions'].map((c) => (
                <th key={c}>{L(`col.${c}`, c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {team.map((m) => {
              const self = m.email.toLowerCase() === String(session.email || '').toLowerCase()
              return (
                <tr key={m.id}>
                  <td className="admin-wrap">
                    <strong>{m.name}</strong>
                  </td>
                  <td className="admin-nowrap">{m.email}</td>
                  <td>
                    <select
                      className="admin-inline-input auto"
                      value={m.role}
                      disabled={self}
                      aria-label={L('col.role', 'Role')}
                      onChange={(e) => {
                        setAdminRole(m.id, e.target.value)
                        saved()
                      }}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {roleLabel(r)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span className={`admin-chip ${TONE[m.status] || ''}`}>
                      {L(`team.status.${m.status}`, m.status)}
                    </span>
                  </td>
                  <td className="admin-nowrap">{when(m.lastActive)}</td>
                  <td>
                    {self ? (
                      <span className="admin-muted">{L('team.you', 'You')}</span>
                    ) : m.status === 'inactive' ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setAdminStatus(m.id, 'active')
                          saved()
                        }}
                      >
                        {L('team.activate', 'Reactivate')}
                      </button>
                    ) : (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => setOff(m)}>
                        {L('team.deactivate', 'Deactivate')}
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <AdminConfirm
        open={Boolean(invite)}
        title={L('team.invite', 'Invite admin')}
        confirmLabel={L('team.sendInvite', 'Send invite')}
        disabled={!invite?.name.trim() || !invite?.email.trim()}
        onConfirm={submitInvite}
        onClose={() => setInvite(null)}
      >
        {invite ? (
          <>
            <input
              type="text"
              value={invite.name}
              placeholder={L('col.name', 'Name')}
              onChange={(e) => setInvite({ ...invite, name: e.target.value })}
            />
            <input
              type="email"
              value={invite.email}
              placeholder={L('col.email', 'Email')}
              onChange={(e) => setInvite({ ...invite, email: e.target.value })}
            />
            <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </AdminConfirm>

      <AdminConfirm
        open={Boolean(off)}
        danger
        title={L('team.deactivate', 'Deactivate')}
        confirmLabel={L('team.deactivate', 'Deactivate')}
        onConfirm={() => {
          setAdminStatus(off.id, 'inactive')
          setOff(null)
          saved()
        }}
        onClose={() => setOff(null)}
      >
        <p>{off ? `${off.name} · ${off.email}` : null}</p>
      </AdminConfirm>
    </>
  )
}
