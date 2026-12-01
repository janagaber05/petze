import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { PencilIcon, TrashIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { getProviderProfile } from '../data/providerProfiles.js'
import {
  deleteProviderService,
  fetchProviderServices,
  getProviderPanelRevision,
  getProviderServicesGuide,
  providerServicesQueryKey,
  subscribeProviderPanel,
  upsertProviderService,
} from '../data/providerPanel.js'
import { SHELTER_HELP_OPTS } from '../data/providerTypes.js'
import { formatMoney } from '../utils/money.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

function defaultGroupId(providerType) {
  if (providerType === 'vet') return 'services'
  if (providerType === 'groomer') return 'packages'
  if (providerType === 'boarding') return 'rooms'
  if (providerType === 'trainer') return 'programs'
  return 'help'
}

function emptyItem(providerType) {
  const base = {
    id: '',
    name: '',
    description: '',
    fromEgp: '',
    contact: '',
    duration: '',
    formats: '',
    capacity: '',
    photo: '',
    beforePhoto: '',
    afterPhoto: '',
    nameKey: '',
  }
  if (providerType === 'shelter') base.nameKey = 'volunteer'
  return base
}

function ProviderServices() {
  const { provider, providerType } = useOutletContext()
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useQuery({
    queryKey: providerServicesQueryKey(provider?.id),
    queryFn: () => fetchProviderServices(provider.id),
    enabled: live && Boolean(provider?.id),
  })
  const [formOpen, setFormOpen] = useState(false)
  const [groupId, setGroupId] = useState(defaultGroupId(providerType))
  const [groupTitle, setGroupTitle] = useState('')
  const [form, setForm] = useState(emptyItem(providerType))

  const groups = provider ? getProviderServicesGuide(provider.id) : []
  const profile = provider ? getProviderProfile(provider.id) : null
  const groupOptions = useMemo(() => {
    const ids = groups.map((g) => ({ id: g.id, title: g.title }))
    if (!ids.find((g) => g.id === defaultGroupId(providerType))) {
      ids.push({ id: defaultGroupId(providerType), title: t('provider.services.defaultGroup') })
    }
    return ids
  }, [groups, providerType, t])

  if (!provider) return null

  function openNew() {
    setForm(emptyItem(providerType))
    setGroupId(defaultGroupId(providerType))
    setGroupTitle('')
    setFormOpen(true)
  }

  function openEdit(gId, item) {
    setGroupId(gId)
    setForm({
      ...emptyItem(providerType),
      ...item,
      fromEgp: item.fromEgp != null ? String(item.fromEgp) : '',
      formats: Array.isArray(item.formats) ? item.formats.join(', ') : item.formats || '',
    })
    setFormOpen(true)
  }

  async function save(e) {
    e.preventDefault()
    const name =
      providerType === 'shelter' && form.nameKey
        ? t(`provider.services.help.${form.nameKey}`)
        : form.name.trim()
    if (!name) {
      showToast(t('provider.services.errors.name'))
      return
    }
    const payload = {
      ...form,
      name,
      fromEgp: form.fromEgp === '' ? undefined : Number(form.fromEgp) || 0,
      formats: form.formats
        ? String(form.formats)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
    }
    await upsertProviderService(
      provider.id,
      groupId || defaultGroupId(providerType),
      payload,
      groupTitle || undefined,
    )
    setFormOpen(false)
    showToast(t('provider.services.toastSaved'))
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.services') }]} />
      <div className="pp-toolbar">
        <p className="muted">{t('provider.services.sub')}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
          {t('provider.services.add')}
        </button>
      </div>

      {providerType === 'vet' ? (
        <section className="card pp-panel">
          <h3>{t('provider.services.petsTreated')}</h3>
          <div className="pp-checks">
            {(provider.petTypes || []).map((p) => (
              <span key={p} className="chip">
                {p}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {providerType === 'groomer' && profile?.beforeAfter?.length ? (
        <section className="card pp-panel">
          <h3>{t('provider.services.beforeAfter')}</h3>
          <div className="pp-gallery">
            {profile.beforeAfter.map((item, i) => (
              <figure key={i}>
                <img src={item.after || item.before || item} alt="" />
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {providerType === 'boarding' ? (
        <section className="card pp-panel">
          <h3>{t('provider.services.amenities')}</h3>
          <div className="pp-checks">
            {(profile?.included?.length
              ? profile.included
              : ['Walks', 'Feeding', 'Webcam', 'AC']
            ).map((a) => (
              <span key={a} className="chip">
                {a}
              </span>
            ))}
          </div>
          <p className="muted">{t('provider.services.requirements')}</p>
        </section>
      ) : null}

      {providerType === 'trainer' ? (
        <section className="card pp-panel">
          <h3>{t('provider.services.formats')}</h3>
          <div className="pp-checks">
            {(provider.formats || ['Home', 'Center', 'Online', 'Group']).map((f) => (
              <span key={f} className="chip">
                {f}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {formOpen ? (
        <form className="card pp-panel" onSubmit={save}>
          <h3>{form.id ? t('provider.services.edit') : t('provider.services.add')}</h3>
          <div className="pp-form-grid">
            <label>
              {t('provider.services.fields.group')}
              <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                {groupOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('provider.services.fields.groupTitle')}
              <input
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder={t('provider.services.fields.groupTitlePh')}
              />
            </label>

            {providerType === 'shelter' ? (
              <label className="full">
                {t('provider.services.fields.helpOption')}
                <select
                  value={form.nameKey || 'volunteer'}
                  onChange={(e) => setForm((f) => ({ ...f, nameKey: e.target.value }))}
                >
                  {SHELTER_HELP_OPTS.map((opt) => (
                    <option key={opt} value={opt}>
                      {t(`provider.services.help.${opt}`)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="full">
                {t('provider.services.fields.name')}
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </label>
            )}

            <label className="full">
              {t('provider.services.fields.description')}
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>

            {providerType !== 'shelter' ? (
              <label>
                {t('provider.services.fields.price')}
                <input
                  type="number"
                  min="0"
                  value={form.fromEgp}
                  onChange={(e) => setForm((f) => ({ ...f, fromEgp: e.target.value }))}
                />
              </label>
            ) : (
              <label className="full">
                {t('provider.services.fields.contact')}
                <input
                  value={form.contact}
                  onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
                />
              </label>
            )}

            {providerType === 'trainer' ? (
              <>
                <label>
                  {t('provider.services.fields.sessions')}
                  <input
                    value={form.duration}
                    onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                    placeholder={t('provider.services.fields.sessionsPh')}
                  />
                </label>
                <label>
                  {t('provider.services.fields.formats')}
                  <input
                    value={form.formats}
                    onChange={(e) => setForm((f) => ({ ...f, formats: e.target.value }))}
                    placeholder={t('provider.services.fields.formatsPh')}
                  />
                </label>
              </>
            ) : null}

            {providerType === 'boarding' ? (
              <>
                <label>
                  {t('provider.services.fields.capacity')}
                  <input
                    value={form.capacity}
                    onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
                  />
                </label>
                <label>
                  {t('provider.services.fields.photo')}
                  <input
                    value={form.photo}
                    onChange={(e) => setForm((f) => ({ ...f, photo: e.target.value }))}
                  />
                </label>
              </>
            ) : null}

            {providerType === 'groomer' ? (
              <>
                <label>
                  {t('provider.services.fields.beforePhoto')}
                  <input
                    value={form.beforePhoto}
                    onChange={(e) => setForm((f) => ({ ...f, beforePhoto: e.target.value }))}
                  />
                </label>
                <label>
                  {t('provider.services.fields.afterPhoto')}
                  <input
                    value={form.afterPhoto}
                    onChange={(e) => setForm((f) => ({ ...f, afterPhoto: e.target.value }))}
                  />
                </label>
              </>
            ) : null}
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

      {groups.map((group) => (
        <section key={group.id} className="card pp-panel">
          <h3>{group.title}</h3>
          <div className="pp-svc-group">
            {group.items.map((item) => (
              <div key={item.id || item.name} className="pp-svc-item">
                <div>
                  <strong>
                    {item.nameKey
                      ? t(`provider.services.help.${item.nameKey}`)
                      : item.name}
                  </strong>
                  <p className="muted">{item.description}</p>
                  {item.duration ? <p className="muted">{item.duration}</p> : null}
                  {item.formats?.length ? (
                    <p className="muted">{item.formats.join(' · ')}</p>
                  ) : null}
                </div>
                <div className="pp-svc-actions">
                  {item.fromEgp != null ? (
                    <em>
                      {t('provider.services.from')} {formatMoney(item.fromEgp, locale)}
                      {item.capacity ? ` · ${item.capacity}` : null}
                    </em>
                  ) : null}
                  <div className="pp-svc-icon-row">
                    <button
                      type="button"
                      className="vendor-icon-btn pp-svc-icon-btn"
                      aria-label={t('common.edit')}
                      onClick={() => openEdit(group.id, item)}
                    >
                      <PencilIcon />
                    </button>
                    <button
                      type="button"
                      className="vendor-icon-btn pp-svc-icon-btn"
                      aria-label={t('common.delete')}
                      onClick={() => {
                        deleteProviderService(provider.id, group.id, item.id)
                        showToast(t('provider.services.toastDeleted'))
                      }}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {groups.length === 0 && !formOpen ? (
        <div className="pp-empty card">
          <p>{t('provider.empty.services')}</p>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            {t('provider.services.add')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default ProviderServices
