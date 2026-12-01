import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProviderDirty } from '../context/ProviderDirtyContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { uploadFile } from '../services/storage.service.js'
import { canProviderAct, PROFILE_TAG_OPTS } from '../data/providerTypes.js'
import {
  fetchEditableProfile,
  getEditableProfile,
  getProviderPanelRevision,
  providerProfileQueryKey,
  setEditableProfile,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import ProviderLocationMap from './ProviderLocationMap.jsx'
import './ProviderPanel.css'

const MAX_GALLERY = 10

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function ProviderProfilePage() {
  const { provider, verification } = useOutletContext()
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  const { setDirty, clearDirty } = useProviderDirty()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const profileQuery = useQuery({
    queryKey: providerProfileQueryKey(provider?.id),
    queryFn: () => fetchEditableProfile(provider.id),
    enabled: live && Boolean(provider?.id),
  })
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [dragIndex, setDragIndex] = useState(null)
  const [savedSnap, setSavedSnap] = useState(null)
  const logoRef = useRef(null)
  const coverRef = useRef(null)
  const galleryRef = useRef(null)

  useEffect(() => {
    if (!provider) {
      setForm(null)
      return
    }
    const next = live
      ? profileQuery.data || getEditableProfile(provider.id)
      : getEditableProfile(provider.id)
    setForm(next)
    setSavedSnap(JSON.stringify(next))
    setErrors({})
    clearDirty()
  }, [provider?.id, clearDirty, live, profileQuery.data])

  useEffect(() => {
    if (!form || savedSnap == null) return
    const dirty = JSON.stringify(form) !== savedSnap
    setDirty(dirty)
  }, [form, savedSnap, setDirty])

  if (!provider || !form) return null

  function patch(p) {
    setForm((f) => ({ ...f, ...p }))
  }

  function toggleTag(tag) {
    const tags = form.tags.includes(tag)
      ? form.tags.filter((x) => x !== tag)
      : [...form.tags, tag]
    patch({ tags })
  }

  function onDrop(to) {
    if (dragIndex == null || dragIndex === to) return
    const gallery = [...form.gallery]
    const [item] = gallery.splice(dragIndex, 1)
    gallery.splice(to, 0, item)
    patch({ gallery })
    setDragIndex(null)
  }

  async function onLogo(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      if (live) {
        const uploaded = await uploadFile('provider_photo', file, { entityId: provider?.id })
        patch({ logo: uploaded.url || uploaded.key })
      } else {
        patch({ logo: await readFileAsDataUrl(file) })
      }
    } catch (err) {
      showToast(err?.message || 'Upload failed')
    }
  }

  async function onCover(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      if (live) {
        const uploaded = await uploadFile('provider_photo', file, { entityId: provider?.id })
        patch({ cover: uploaded.url || uploaded.key })
      } else {
        patch({ cover: await readFileAsDataUrl(file) })
      }
    } catch (err) {
      showToast(err?.message || 'Upload failed')
    }
  }

  async function onGalleryAdd(e) {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    const room = MAX_GALLERY - (form.gallery?.length || 0)
    const picked = files.slice(0, Math.max(0, room))
    try {
      const urls = []
      for (const file of picked) {
        if (live) {
          const uploaded = await uploadFile('provider_photo', file, { entityId: provider?.id })
          urls.push(uploaded.url || uploaded.key)
        } else {
          urls.push(await readFileAsDataUrl(file))
        }
      }
      patch({ gallery: [...(form.gallery || []), ...urls].slice(0, MAX_GALLERY) })
    } catch (err) {
      showToast(err?.message || 'Upload failed')
    }
  }

  function removeGallery(i) {
    patch({ gallery: form.gallery.filter((_, idx) => idx !== i) })
  }

  function validate() {
    const next = {}
    if (!form.nameEn.trim()) next.nameEn = t('provider.profile.errors.nameEn')
    if (!form.nameAr.trim()) next.nameAr = t('provider.profile.errors.nameAr')
    if (!String(form.phone || '').replace(/\D/g, '').length) {
      next.phone = t('provider.profile.errors.phone')
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function save() {
    if (!canProviderAct(verification, 'publish-profile')) {
      showToast(t('provider.verify.actionBlocked'))
      return
    }
    if (!validate()) return
    await setEditableProfile(provider.id, form)
    setSavedSnap(JSON.stringify(form))
    clearDirty()
    showToast(t('provider.profile.toastSaved'))
  }

  const previewName = locale === 'ar' ? form.nameAr || form.nameEn : form.nameEn
  const previewDesc =
    locale === 'ar' ? form.descriptionAr || form.description : form.description

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.profile') }]} />
      <div className="pp-toolbar">
        <p className="muted">{t('provider.profile.sub')}</p>
        <div className="pp-toolbar">
          {JSON.stringify(form) !== savedSnap ? (
            <span className="muted">{t('provider.unsaved')}</span>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>

      <div className="pp-grid">
        <section className="card pp-panel">
          <h3>{t('provider.profile.details')}</h3>
          <div className="pp-form-grid">
            <label>
              {t('provider.profile.nameEn')}
              <input value={form.nameEn} onChange={(e) => patch({ nameEn: e.target.value })} />
              {errors.nameEn ? <span className="vs-error">{errors.nameEn}</span> : null}
            </label>
            <label>
              {t('provider.profile.nameAr')}
              <input value={form.nameAr} onChange={(e) => patch({ nameAr: e.target.value })} />
              {errors.nameAr ? <span className="vs-error">{errors.nameAr}</span> : null}
            </label>
            <label className="full">
              {t('provider.profile.description')}
              <textarea
                value={form.description}
                onChange={(e) => patch({ description: e.target.value })}
                rows={3}
              />
            </label>
            <label className="full">
              {t('provider.profile.descriptionAr')}
              <textarea
                value={form.descriptionAr || ''}
                onChange={(e) => patch({ descriptionAr: e.target.value })}
                rows={3}
              />
            </label>
          </div>

          <h3>{t('provider.profile.media')}</h3>
          <div className="pp-form-grid">
            <label>
              {t('provider.profile.logo')}
              <div className="pp-media-row">
                {form.logo ? <img src={form.logo} alt="" className="pp-media-thumb" /> : null}
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => logoRef.current?.click()}>
                  {t('provider.profile.upload')}
                </button>
                <input ref={logoRef} type="file" accept="image/*" hidden onChange={onLogo} />
              </div>
            </label>
            <label>
              {t('provider.profile.cover')}
              <div className="pp-media-row">
                {form.cover ? <img src={form.cover} alt="" className="pp-media-thumb wide" /> : null}
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => coverRef.current?.click()}>
                  {t('provider.profile.upload')}
                </button>
                <input ref={coverRef} type="file" accept="image/*" hidden onChange={onCover} />
              </div>
            </label>
          </div>

          <h3>{t('provider.profile.gallery')}</h3>
          <p className="muted">{t('provider.profile.galleryHint', { max: MAX_GALLERY })}</p>
          <div className="pp-gallery">
            {form.gallery.map((src, i) => (
              <figure
                key={`${i}-${String(src).slice(0, 24)}`}
                draggable
                onDragStart={() => setDragIndex(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDrop(i)}
              >
                <img src={src} alt="" />
                <button type="button" className="pp-gallery-del" onClick={() => removeGallery(i)}>
                  ×
                </button>
              </figure>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={(form.gallery?.length || 0) >= MAX_GALLERY}
            onClick={() => galleryRef.current?.click()}
          >
            {t('provider.profile.addPhotos')}
          </button>
          <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={onGalleryAdd} />

          <h3>{t('provider.profile.tags')}</h3>
          <div className="pp-chip-row">
            {PROFILE_TAG_OPTS.map((tag) => {
              const on = form.tags.includes(tag)
              return (
                <label key={tag} className={`chip-select${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on} onChange={() => toggleTag(tag)} />
                  {t(`provider.profile.tagOpts.${tag}`)}
                </label>
              )
            })}
          </div>

          <h3>{t('provider.profile.contact')}</h3>
          <div className="pp-form-grid">
            <label>
              {t('provider.profile.phone')}
              <input value={form.phone} onChange={(e) => patch({ phone: e.target.value })} />
              {errors.phone ? <span className="vs-error">{errors.phone}</span> : null}
            </label>
            <label>
              {t('provider.profile.whatsapp')}
              <input value={form.whatsapp} onChange={(e) => patch({ whatsapp: e.target.value })} />
            </label>
            <label>
              {t('provider.profile.instagram')}
              <input value={form.instagram} onChange={(e) => patch({ instagram: e.target.value })} />
            </label>
            <label>
              {t('provider.profile.website')}
              <input value={form.website} onChange={(e) => patch({ website: e.target.value })} />
            </label>
            <label className="full">
              {t('provider.profile.area')}
              <input value={form.area} onChange={(e) => patch({ area: e.target.value })} />
            </label>
            <label className="full">
              {t('provider.profile.address')}
              <input
                value={form.address || ''}
                onChange={(e) => patch({ address: e.target.value })}
              />
            </label>
          </div>

          <h3>{t('provider.profile.location')}</h3>
          <p className="muted">{t('provider.profile.locationHint')}</p>
          <ProviderLocationMap
            lat={form.lat}
            lng={form.lng}
            onChange={({ lat, lng }) => patch({ lat, lng })}
          />
        </section>

        <aside className="card pp-panel">
          <h3>{t('provider.profile.livePreview')}</h3>
          <div className="pp-preview">
            <img className="pp-preview-hero" src={form.cover || form.logo} alt="" />
            <div className="pp-preview-body">
              <strong>{previewName}</strong>
              <p className="muted">{form.area}</p>
              <p>{(previewDesc || '').slice(0, 120)}{(previewDesc || '').length > 120 ? '…' : ''}</p>
              <div className="pp-checks">
                {form.tags.slice(0, 3).map((tag) => (
                  <span key={tag} className="chip">
                    {t(`provider.profile.tagOpts.${tag}`)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

export default ProviderProfilePage
