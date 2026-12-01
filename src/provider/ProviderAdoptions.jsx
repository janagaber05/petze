import { useQuery } from '@tanstack/react-query'
import { useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { canProviderAct } from '../data/providerTypes.js'
import {
  fetchAdoptionBundle,
  getAdoptionApplications,
  getAdoptionPets,
  getProviderPanelRevision,
  markPetAdopted,
  providerAdoptionsQueryKey,
  setAdoptionAppStatus,
  subscribeProviderPanel,
  upsertAdoptionPet,
} from '../data/providerPanel.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

const APP_STATUSES = ['new', 'contacted', 'approved', 'declined']

const EMPTY_PET = {
  id: '',
  name: '',
  species: 'Dog',
  breed: '',
  age: '',
  gender: 'Male',
  photos: '/photos/mix.jpg',
  vaccinated: true,
  description: '',
  requirements: '',
}

function ProviderAdoptions() {
  const { provider, verification } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useQuery({
    queryKey: providerAdoptionsQueryKey(provider?.id),
    queryFn: () => fetchAdoptionBundle(provider.id),
    enabled: live && Boolean(provider?.id),
  })
  const [tab, setTab] = useState('pets')
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_PET)

  if (!provider) return null
  const pets = getAdoptionPets(provider.id)
  const apps = getAdoptionApplications(provider.id)

  function openNew() {
    setForm({ ...EMPTY_PET })
    setFormOpen(true)
  }

  function openEdit(pet) {
    setForm({
      ...EMPTY_PET,
      ...pet,
      gender: pet.gender || pet.sex || 'Male',
      photos: (pet.photos || [pet.photo]).filter(Boolean).join('\n'),
      requirements: Array.isArray(pet.requirements)
        ? pet.requirements.join('\n')
        : pet.requirements || '',
    })
    setFormOpen(true)
  }

  async function savePet(e) {
    e.preventDefault()
    if (!canProviderAct(verification, 'publish-adoption')) {
      showToast(t('provider.verify.actionBlocked'))
      return
    }
    if (!form.name.trim()) {
      showToast(t('provider.adoptions.errors.name'))
      return
    }
    await upsertAdoptionPet(provider.id, {
      ...form,
      photos: String(form.photos || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      requirements: form.requirements,
    })
    setFormOpen(false)
    showToast(t('provider.adoptions.toastPetSaved'))
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.adoptions') }]} />
      <div className="pp-tabs" role="tablist">
        <button type="button" className={tab === 'pets' ? 'on' : undefined} onClick={() => setTab('pets')}>
          {t('provider.adoptions.pets')}
        </button>
        <button type="button" className={tab === 'apps' ? 'on' : undefined} onClick={() => setTab('apps')}>
          {t('provider.adoptions.applications')} ({apps.length})
        </button>
      </div>

      {tab === 'pets' ? (
        <>
          <div className="pp-toolbar">
            <p className="muted">{t('provider.adoptions.petsSub')}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
              {t('provider.adoptions.addPet')}
            </button>
          </div>

          {formOpen ? (
            <form className="card pp-panel" onSubmit={savePet}>
              <h3>{form.id ? t('provider.adoptions.editPet') : t('provider.adoptions.addPet')}</h3>
              <div className="pp-form-grid">
                <label>
                  {t('provider.adoptions.fields.name')}
                  <input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </label>
                <label>
                  {t('provider.adoptions.fields.species')}
                  <select
                    value={form.species}
                    onChange={(e) => setForm((f) => ({ ...f, species: e.target.value }))}
                  >
                    {['Dog', 'Cat', 'Bird', 'Other'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('provider.adoptions.fields.breed')}
                  <input
                    value={form.breed}
                    onChange={(e) => setForm((f) => ({ ...f, breed: e.target.value }))}
                  />
                </label>
                <label>
                  {t('provider.adoptions.fields.age')}
                  <input
                    value={form.age}
                    onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))}
                  />
                </label>
                <label>
                  {t('provider.adoptions.fields.gender')}
                  <select
                    value={form.gender}
                    onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                  >
                    <option value="Male">{t('provider.adoptions.gender.male')}</option>
                    <option value="Female">{t('provider.adoptions.gender.female')}</option>
                  </select>
                </label>
                <label>
                  {t('provider.adoptions.fields.vaccinated')}
                  <select
                    value={form.vaccinated ? 'yes' : 'no'}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, vaccinated: e.target.value === 'yes' }))
                    }
                  >
                    <option value="yes">{t('common.yes')}</option>
                    <option value="no">{t('common.no')}</option>
                  </select>
                </label>
                <label className="full">
                  {t('provider.adoptions.fields.photos')}
                  <textarea
                    rows={2}
                    value={form.photos}
                    onChange={(e) => setForm((f) => ({ ...f, photos: e.target.value }))}
                    placeholder={t('provider.adoptions.fields.photosPh')}
                  />
                </label>
                <label className="full">
                  {t('provider.adoptions.fields.description')}
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </label>
                <label className="full">
                  {t('provider.adoptions.fields.requirements')}
                  <textarea
                    rows={2}
                    value={form.requirements}
                    onChange={(e) => setForm((f) => ({ ...f, requirements: e.target.value }))}
                    placeholder={t('provider.adoptions.fields.requirementsPh')}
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

          {pets.length === 0 && !formOpen ? (
            <div className="pp-empty card">
              <p>{t('provider.empty.adoptions')}</p>
              <button type="button" className="btn btn-primary" onClick={openNew}>
                {t('provider.adoptions.addPet')}
              </button>
            </div>
          ) : pets.length > 0 ? (
            <div className="card pp-panel">
              <table className="pp-table">
                <thead>
                  <tr>
                    <th>{t('provider.adoptions.col.pet')}</th>
                    <th>{t('provider.adoptions.col.details')}</th>
                    <th>{t('provider.adoptions.col.status')}</th>
                    <th>{t('provider.adoptions.col.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pets.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <img
                            src={p.photo}
                            alt=""
                            width={40}
                            height={40}
                            style={{ borderRadius: 8, objectFit: 'cover' }}
                          />
                          <strong>{p.name}</strong>
                        </div>
                      </td>
                      <td>
                        {p.species} · {p.breed} · {p.age} · {p.gender || p.sex}
                      </td>
                      <td>
                        {p.adminReason || t(`provider.adoptions.petStatus.${p.status}`)}
                      </td>
                      <td>
                        <div className="pp-toolbar">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => openEdit(p)}
                          >
                            {t('common.edit')}
                          </button>
                          {p.status === 'available' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              onClick={() => {
                                if (!canProviderAct(verification, 'publish-adoption')) {
                                  showToast(t('provider.verify.actionBlocked'))
                                  return
                                }
                                markPetAdopted(provider.id, p.id)
                                showToast(t('provider.adoptions.toastAdopted'))
                              }}
                            >
                              {t('provider.adoptions.markAdopted')}
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}

      {tab === 'apps' ? (
        apps.length === 0 ? (
          <div className="pp-empty card">
            <p>{t('provider.empty.applications')}</p>
          </div>
        ) : (
          <div className="card pp-panel">
            <table className="pp-table">
              <thead>
                <tr>
                  <th>{t('provider.adoptions.col.applicant')}</th>
                  <th>{t('provider.adoptions.col.pet')}</th>
                  <th>{t('provider.adoptions.col.answers')}</th>
                  <th>{t('provider.adoptions.col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.applicant}</strong>
                      <div className="muted">{a.phone}</div>
                    </td>
                    <td>{a.petName}</td>
                    <td>{a.answers}</td>
                    <td>
                      <select
                        value={a.status}
                        onChange={(e) => {
                          Promise.resolve(
                            setAdoptionAppStatus(provider.id, a.id, e.target.value),
                          ).then(() => showToast(t('provider.adoptions.toastStatus')))
                        }}
                      >
                        {APP_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {t(`provider.adoptions.appStatus.${s}`)}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  )
}

export default ProviderAdoptions
