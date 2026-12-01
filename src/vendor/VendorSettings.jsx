import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { PlusIcon, TrashIcon } from '../components/Icons.jsx'
import PhotoPicker from '../components/PhotoPicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { uploadFile } from '../services/storage.service.js'
import { useLocale } from '../context/LocaleContext.jsx'
import { useVendorDirty } from '../context/VendorDirtyContext.jsx'
import { getVendorSession, subscribeVendorAuth } from '../data/vendorAuth.js'
import {
  fetchVendorSettings,
  getVendorSettings,
  saveVendorSettings,
  vendorSettingsQueryKey,
} from '../data/vendor.js'
import { getPharmacySettings, setPharmacySettings } from '../data/vendorPharmacy.js'
import { canManageTeam, resolveVendorType } from '../data/vendorTypes.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import VendorMiniMap from './VendorMiniMap.jsx'
import './VendorSettings.css'

const TABS = ['profile', 'hours', 'delivery', 'team', 'notifications', 'documents']
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']
const AREAS = ['Maadi', 'Zamalek', 'New Cairo', 'Heliopolis', 'Dokki', 'Nasr City']
const ROLES = ['Owner', 'Manager', 'Staff']

function VendorSettings() {
  const { store } = useOutletContext()
  const { t, tOr } = useLocale()
  const { showToast } = useToast()
  const { setDirty, clearDirty } = useVendorDirty()
  const live = useLiveBackend()
  const session = useSyncExternalStore(subscribeVendorAuth, getVendorSession, getVendorSession)
  const [tab, setTab] = useState('profile')
  const settingsQuery = useQuery({
    queryKey: vendorSettingsQueryKey(store?.id),
    queryFn: () => fetchVendorSettings(store.id),
    enabled: live && Boolean(store?.id),
  })
  const seed = useMemo(
    () => (live ? settingsQuery.data || getVendorSettings(store?.id) : getVendorSettings(store?.id)),
    [store?.id, live, settingsQuery.data],
  )
  const [form, setForm] = useState(seed)
  const [baseline, setBaseline] = useState(() => JSON.stringify(seed))
  const [inviteOpen, setInviteOpen] = useState(false)
  const [invite, setInvite] = useState({ name: '', role: 'Staff', phone: '' })
  const vendorType = resolveVendorType(store)
  const [pharmacy, setPharmacy] = useState(() => getPharmacySettings(store?.id))
  const teamAllowed = canManageTeam(session.role)
  const visibleTabs = TABS.filter((id) => (id === 'team' ? teamAllowed : true))

  useEffect(() => {
    if (tab === 'team' && !teamAllowed) setTab('profile')
  }, [tab, teamAllowed])

  useEffect(() => {
    const next = live
      ? settingsQuery.data || getVendorSettings(store?.id)
      : getVendorSettings(store?.id)
    setForm(next)
    setBaseline(JSON.stringify(next))
  }, [store?.id, live, settingsQuery.data])

  const dirty = JSON.stringify(form) !== baseline

  useEffect(() => {
    setDirty(dirty)
    return () => clearDirty()
  }, [dirty, setDirty, clearDirty])

  if (!store || !form) return null

  function patch(partial) {
    setForm((f) => ({ ...f, ...partial }))
  }

  function patchHour(day, partial) {
    setForm((f) => ({
      ...f,
      hours: f.hours.map((h) => (h.day === day ? { ...h, ...partial } : h)),
    }))
  }

  function toggleArea(area) {
    setForm((f) => {
      const has = f.deliveryAreas.includes(area)
      return {
        ...f,
        deliveryAreas: has
          ? f.deliveryAreas.filter((a) => a !== area)
          : [...f.deliveryAreas, area],
      }
    })
  }

  async function save() {
    await saveVendorSettings(store.id, form)
    setBaseline(JSON.stringify(form))
    clearDirty()
    showToast(t('vendor.settings.toastSaved'))
  }

  function addInvite(e) {
    e.preventDefault()
    if (!invite.name.trim()) return
    patch({
      team: [
        ...form.team,
        {
          id: `t-${Date.now()}`,
          name: invite.name.trim(),
          role: invite.role,
          phone: invite.phone.trim(),
        },
      ],
    })
    setInvite({ name: '', role: 'Staff', phone: '' })
    setInviteOpen(false)
    showToast(t('vendor.settings.toastInvited'))
  }

  return (
    <div className="vs-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.settings') }]} />
      <div className="vs-tabs" role="tablist">
        {visibleTabs.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={tab === id ? 'on' : undefined}
            onClick={() => setTab(id)}
          >
            {t(`vendor.settings.tab.${id}`)}
          </button>
        ))}
      </div>

      {tab === 'profile' ? (
        <section className="vs-section card">
          <h3>{t('vendor.settings.tab.profile')}</h3>
          <div className="vs-media">
            <label>
              <span>{t('vendor.settings.logo')}</span>
              <PhotoPicker
                photos={form.logo ? [form.logo] : []}
                max={1}
                multiple={false}
                label={t('vendor.settings.uploadLogo')}
                onChange={(photos) => patch({ logo: photos[0] || form.logo })}
                kind="store_logo"
              />
            </label>
            <label>
              <span>{t('vendor.settings.cover')}</span>
              <PhotoPicker
                photos={form.cover ? [form.cover] : []}
                max={1}
                multiple={false}
                label={t('vendor.settings.uploadCover')}
                onChange={(photos) => patch({ cover: photos[0] || form.cover })}
                kind="store_cover"
              />
            </label>
          </div>
          <div className="vs-fields-2">
            <label>
              <span>{t('vendor.settings.nameEn')}</span>
              <input value={form.name} onChange={(e) => patch({ name: e.target.value })} />
            </label>
            <label>
              <span>{t('vendor.settings.nameAr')}</span>
              <input
                value={form.nameAr}
                onChange={(e) => patch({ nameAr: e.target.value })}
                dir="rtl"
              />
            </label>
            <label className="full">
              <span>{t('vendor.settings.descEn')}</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </label>
            <label className="full">
              <span>{t('vendor.settings.descAr')}</span>
              <textarea
                rows={3}
                value={form.descriptionAr}
                onChange={(e) => patch({ descriptionAr: e.target.value })}
                dir="rtl"
              />
            </label>
            <label>
              <span>{t('vendor.settings.category')}</span>
              <select
                value={form.category}
                onChange={(e) => patch({ category: e.target.value })}
              >
                <option value="Pet Kitchen">{tOr('vendor.category.Pet Kitchen', 'Pet Kitchen')}</option>
                <option value="Pet Store">{tOr('vendor.category.Pet Store', 'Pet Store')}</option>
              </select>
            </label>
            <label>
              <span>{t('vendor.settings.phone')}</span>
              <input value={form.phone} onChange={(e) => patch({ phone: e.target.value })} />
            </label>
            <label>
              <span>{t('vendor.settings.whatsapp')}</span>
              <input value={form.whatsapp} onChange={(e) => patch({ whatsapp: e.target.value })} />
            </label>
            <label className="full">
              <span>{t('vendor.settings.address')}</span>
              <input value={form.address} onChange={(e) => patch({ address: e.target.value })} />
            </label>
          </div>
          <VendorMiniMap
            key={form.area}
            order={{ customer: { area: form.area } }}
            label={t('common.viewMap')}
          />
        </section>
      ) : null}

      {tab === 'hours' ? (
        <section className="vs-section card">
          <h3>{t('vendor.settings.tab.hours')}</h3>
          <label className="pp-toggle-label">
            <button
              type="button"
              className={`toggle${form.tempClosed ? ' on' : ''}`}
              role="switch"
              aria-checked={form.tempClosed}
              onClick={() => patch({ tempClosed: !form.tempClosed })}
            >
              <span className="toggle-knob" />
            </button>
            {t('vendor.settings.tempClosed')}
          </label>
          {form.tempClosed ? (
            <label>
              <span>{t('vendor.settings.tempReason')}</span>
              <input
                value={form.tempReason}
                onChange={(e) => patch({ tempReason: e.target.value })}
                placeholder={t('vendor.settings.tempReasonPh')}
              />
            </label>
          ) : null}
          <ul className="vs-hours">
            {DAYS.map((day) => {
              const row = form.hours.find((h) => h.day === day) || {
                day,
                open: '10:00',
                close: '22:00',
                closed: false,
              }
              return (
                <li key={day}>
                  <strong>{t(`vendor.settings.day.${day}`)}</strong>
                  <label className="ds-check">
                    <input
                      type="checkbox"
                      checked={row.closed}
                      onChange={(e) => patchHour(day, { closed: e.target.checked })}
                    />
                    <span className="ds-check-box" aria-hidden="true" />
                    {t('vendor.settings.closed')}
                  </label>
                  <input
                    type="time"
                    value={row.open}
                    disabled={row.closed}
                    onChange={(e) => patchHour(day, { open: e.target.value })}
                  />
                  <span>—</span>
                  <input
                    type="time"
                    value={row.close}
                    disabled={row.closed}
                    onChange={(e) => patchHour(day, { close: e.target.value })}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {tab === 'delivery' ? (
        <section className="vs-section card">
          <h3>{t('vendor.settings.tab.delivery')}</h3>
          <span className="vs-label">{t('vendor.settings.areas')}</span>
          <div className="vs-chips">
            {AREAS.map((area) => (
              <button
                key={area}
                type="button"
                className={`vs-chip${form.deliveryAreas.includes(area) ? ' on' : ''}`}
                onClick={() => toggleArea(area)}
              >
                {tOr(`vendor.area.${area}`, area)}
              </button>
            ))}
          </div>
          <div className="vs-fields-3">
            <label>
              <span>{t('vendor.settings.deliveryFee')}</span>
              <input
                type="number"
                min="0"
                value={form.deliveryFee}
                onChange={(e) => patch({ deliveryFee: Number(e.target.value) || 0 })}
              />
            </label>
            <label>
              <span>{t('vendor.settings.minOrder')}</span>
              <input
                type="number"
                min="0"
                value={form.minOrder}
                onChange={(e) => patch({ minOrder: Number(e.target.value) || 0 })}
              />
            </label>
            <label>
              <span>{t('vendor.settings.prepMin')}</span>
              <input
                type="number"
                min="0"
                value={form.prepMin}
                onChange={(e) => patch({ prepMin: Number(e.target.value) || 0 })}
              />
            </label>
            <label>
              <span>{t('vendor.settings.prepMax')}</span>
              <input
                type="number"
                min="0"
                value={form.prepMax}
                onChange={(e) => patch({ prepMax: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="vs-check">
              <input
                type="checkbox"
                checked={form.pickup}
                onChange={(e) => patch({ pickup: e.target.checked })}
              />
              {t('vendor.settings.pickup')}
            </label>
          </div>
        </section>
      ) : null}

      {tab === 'team' ? (
        <section className="vs-section card">
          <div className="vs-section-head">
            <h3>{t('vendor.settings.tab.team')}</h3>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setInviteOpen(true)}>
              <PlusIcon /> {t('vendor.settings.invite')}
            </button>
          </div>
          <ul className="vs-team">
            {form.team.map((member) => (
              <li key={member.id}>
                <div>
                  <strong>
                    <bdi>{member.name}</bdi>
                  </strong>
                  <span className="muted">
                    {tOr(`vendor.role.${member.role}`, member.role)} · <bdi>{member.phone}</bdi>
                  </span>
                </div>
                {member.role !== 'Owner' ? (
                  <button
                    type="button"
                    className="vm-icon-btn danger"
                    aria-label={t('common.remove')}
                    onClick={() =>
                      patch({ team: form.team.filter((m) => m.id !== member.id) })
                    }
                  >
                    <TrashIcon />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === 'notifications' ? (
        <section className="vs-section card">
          <h3>{t('vendor.settings.tab.notifications')}</h3>
          {[
            {
              key: 'orderSound',
              on: form.notifications.orderSound,
              labelKey: 'vendor.settings.notif.orderSound',
              set: (v) => patch({ notifications: { ...form.notifications, orderSound: v } }),
            },
            {
              key: 'emailSummary',
              on: form.notifications.emailSummary,
              labelKey: 'vendor.settings.notif.emailSummary',
              set: (v) => patch({ notifications: { ...form.notifications, emailSummary: v } }),
            },
            {
              key: 'lowStock',
              on: form.notifications.lowStock,
              labelKey: 'vendor.settings.notif.lowStock',
              set: (v) => patch({ notifications: { ...form.notifications, lowStock: v } }),
            },
            {
              key: 'autoAccept',
              on: Boolean(form.autoAccept),
              labelKey: 'vendor.settings.autoAccept',
              set: (v) => patch({ autoAccept: v }),
            },
          ].map((row) => (
            <label key={row.key} className="pp-toggle-label">
              <button
                type="button"
                className={`toggle${row.on ? ' on' : ''}`}
                role="switch"
                aria-checked={row.on}
                onClick={() => row.set(!row.on)}
              >
                <span className="toggle-knob" />
              </button>
              {t(row.labelKey)}
            </label>
          ))}
        </section>
      ) : null}

      {tab === 'documents' ? (
        <section className="vs-section card">
          <h3>{t('vendor.settings.tab.documents')}</h3>
          <ul className="vs-team">
            {(form.documents || []).map((doc) => (
              <li key={doc.id}>
                <div>
                  <strong>{doc.name}</strong>
                  <span className="muted">
                    {t('vendor.settings.expires')}: {doc.expires} ·{' '}
                    {t(`vendor.settings.docStatus.${doc.status}`)}
                  </span>
                </div>
                <label className="btn btn-sm btn-secondary">
                  {t('vendor.settings.reupload')}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    hidden
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      try {
                        await uploadFile('verification_document', file)
                        showToast(t('vendor.settings.toastDocUploaded'))
                      } catch (err) {
                        showToast(err?.message || 'Upload failed')
                      }
                    }}
                  />
                </label>
              </li>
            ))}
          </ul>
          {vendorType === 'pharmacy' ? (
            <div className="pp-form-grid" style={{ marginBlockStart: 16 }}>
              <h3 className="full">{t('vendor.pharmacy.settingsTitle')}</h3>
              <label>
                {t('vendor.pharmacy.licenseNumber')}
                <input
                  value={pharmacy.licenseNumber}
                  onChange={(e) => setPharmacy((p) => ({ ...p, licenseNumber: e.target.value }))}
                />
              </label>
              <label>
                {t('vendor.pharmacy.licenseExpiry')}
                <input
                  type="date"
                  value={pharmacy.licenseExpiry}
                  onChange={(e) => setPharmacy((p) => ({ ...p, licenseExpiry: e.target.value }))}
                />
              </label>
              <label className="pp-toggle-label full">
                <button
                  type="button"
                  className={`toggle${pharmacy.coldChainDelivery ? ' on' : ''}`}
                  role="switch"
                  aria-checked={pharmacy.coldChainDelivery}
                  onClick={() =>
                    setPharmacy((p) => ({ ...p, coldChainDelivery: !p.coldChainDelivery }))
                  }
                >
                  <span className="toggle-knob" />
                </button>
                {t('vendor.pharmacy.coldChain')}
              </label>
              <label>
                {t('vendor.pharmacy.rxSla')}
                <input
                  type="number"
                  min="5"
                  max="60"
                  value={pharmacy.rxApprovalSlaMin}
                  onChange={(e) =>
                    setPharmacy((p) => ({
                      ...p,
                      rxApprovalSlaMin: Number(e.target.value) || 10,
                    }))
                  }
                />
              </label>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setPharmacySettings(pharmacy)
                  showToast(t('vendor.settings.toastSaved'))
                }}
              >
                {t('vendor.pharmacy.savePharmacySettings')}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {dirty ? (
        <div className="vs-savebar">
          <span className="muted">{t('vendor.settings.unsaved')}</span>
          <button type="button" className="btn btn-primary" onClick={save}>
            {t('common.save')}
          </button>
        </div>
      ) : null}

      {inviteOpen ? (
        <div className="vm-modal" role="dialog" aria-modal="true">
          <form className="vm-modal-card card" onSubmit={addInvite}>
            <h3>{t('vendor.settings.inviteTitle')}</h3>
            <label>
              <span>{t('vendor.settings.inviteName')}</span>
              <input
                required
                value={invite.name}
                onChange={(e) => setInvite((i) => ({ ...i, name: e.target.value }))}
              />
            </label>
            <label>
              <span>{t('vendor.settings.inviteRole')}</span>
              <select
                value={invite.role}
                onChange={(e) => setInvite((i) => ({ ...i, role: e.target.value }))}
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {tOr(`vendor.role.${role}`, role)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('vendor.settings.phone')}</span>
              <input
                value={invite.phone}
                onChange={(e) => setInvite((i) => ({ ...i, phone: e.target.value }))}
              />
            </label>
            <div className="vm-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setInviteOpen(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary">
                {t('vendor.settings.invite')}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}

export default VendorSettings
