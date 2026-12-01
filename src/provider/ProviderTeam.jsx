import { useQuery } from '@tanstack/react-query'
import { useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  deleteProviderTeamMember,
  fetchProviderTeam,
  getProviderPanelRevision,
  getProviderTeam,
  providerTeamQueryKey,
  subscribeProviderPanel,
  upsertProviderTeamMember,
} from '../data/providerPanel.js'
import { canManageProviderTeam, providerRolesForActor } from '../data/providerTypes.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

const EMPTY_FORM = {
  id: '',
  name: '',
  role: 'Staff',
  panelRole: 'Staff',
  experience: '',
  certifications: '',
  photo: '/photos/avatar.jpg',
}

function ProviderTeam() {
  const { provider, session } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useQuery({
    queryKey: providerTeamQueryKey(provider?.id),
    queryFn: () => fetchProviderTeam(provider.id),
    enabled: live && Boolean(provider?.id),
  })
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const actorRole = session?.role || 'Owner'
  const canManage = canManageProviderTeam(actorRole)
  const roleOptions = providerRolesForActor(actorRole)

  if (!provider) return null
  const team = getProviderTeam(provider.id)

  function openNew() {
    setForm({ ...EMPTY_FORM })
    setFormOpen(true)
  }

  function openEdit(member) {
    setForm({ ...EMPTY_FORM, ...member })
    setFormOpen(true)
  }

  async function save(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.role.trim()) {
      showToast(t('provider.team.errors.required'))
      return
    }
    try {
      await upsertProviderTeamMember(provider.id, form)
      setFormOpen(false)
      showToast(t('provider.team.toastSaved'))
    } catch (err) {
      showToast(String(err?.message || err))
    }
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.team') }]} />
      <div className="pp-toolbar">
        <p className="muted">{t('provider.team.sub')}</p>
        {canManage ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
            {t('provider.team.add')}
          </button>
        ) : null}
      </div>

      {formOpen && canManage ? (
        <form className="card pp-panel" onSubmit={save}>
          <h3>{form.id ? t('provider.team.edit') : t('provider.team.add')}</h3>
          <div className="pp-form-grid">
            <label>
              {t('provider.team.fields.name')}
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <label>
              {t('provider.team.fields.role')}
              <input
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                placeholder={t('provider.team.fields.rolePh')}
              />
            </label>
            <label>
              {t('provider.team.fields.panelRole')}
              <select
                value={form.panelRole || 'Staff'}
                onChange={(e) => setForm((f) => ({ ...f, panelRole: e.target.value }))}
              >
                {roleOptions.map((r) => (
                  <option key={r} value={r}>
                    {t(`provider.role.${r}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('provider.team.fields.experience')}
              <input
                value={form.experience}
                onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value }))}
                placeholder={t('provider.team.fields.experiencePh')}
              />
            </label>
            <label>
              {t('provider.team.fields.certifications')}
              <input
                value={form.certifications}
                onChange={(e) => setForm((f) => ({ ...f, certifications: e.target.value }))}
              />
            </label>
            <label className="full">
              {t('provider.team.fields.photo')}
              <input
                value={form.photo}
                onChange={(e) => setForm((f) => ({ ...f, photo: e.target.value }))}
              />
            </label>
          </div>
          <div className="pp-toolbar">
            <button type="button" className="btn btn-ghost" onClick={() => setFormOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('common.save')}
            </button>
          </div>
        </form>
      ) : null}

      {team.length === 0 && !formOpen ? (
        <div className="pp-empty card">
          <p>{t('provider.empty.team')}</p>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            {t('provider.team.add')}
          </button>
        </div>
      ) : (
        <div className="pp-team">
          {team.map((m) => (
            <article key={m.id} className="card">
              <img src={m.photo} alt="" />
              <strong>{m.name}</strong>
              <span className="muted">{m.role}</span>
              {m.panelRole ? (
                <em className="muted">{t(`provider.role.${m.panelRole}`)}</em>
              ) : null}
              {m.experience ? <span>{m.experience}</span> : null}
              {m.certifications ? <em className="muted">{m.certifications}</em> : null}
              {canManage ? (
                <div className="pp-toolbar" style={{ marginTop: 8 }}>
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => openEdit(m)}>
                    {t('common.edit')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      deleteProviderTeamMember(provider.id, m.id)
                      showToast(t('provider.team.toastDeleted'))
                    }}
                  >
                    {t('common.delete')}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default ProviderTeam
