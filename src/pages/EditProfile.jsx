import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CameraIcon } from '../components/Icons.jsx'
import {
  avatarPool,
  fullName,
  getProfile,
  profileAreas,
  updateProfile,
} from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import './EditProfile.css'

function EditProfile() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const initial = useRef(getProfile()).current
  const [form, setForm] = useState(() => ({
    firstName: initial.firstName || '',
    lastName: initial.lastName || '',
    email: initial.email || '',
    area: initial.area || 'Maadi',
    avatar: initial.avatar || avatarPool[0],
  }))
  const [toast, setToast] = useState('')
  const [saving, setSaving] = useState(false)
  const avatarCursor = useRef(
    Math.max(
      0,
      avatarPool.findIndex((src) => src === (initial.avatar || avatarPool[0])),
    ),
  )

  const dirty = useMemo(() => {
    return (
      form.firstName.trim() !== (initial.firstName || '') ||
      form.lastName.trim() !== (initial.lastName || '') ||
      form.email.trim() !== (initial.email || '') ||
      form.area !== (initial.area || 'Maadi') ||
      form.avatar !== (initial.avatar || avatarPool[0])
    )
  }, [form, initial])

  const canSave = dirty && form.firstName.trim().length >= 1 && !saving

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function update(patch) {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  function changePhoto() {
    avatarCursor.current = (avatarCursor.current + 1) % avatarPool.length
    update({ avatar: avatarPool[avatarCursor.current] })
  }

  function save() {
    if (!canSave) return
    setSaving(true)
    updateProfile({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      area: form.area,
      avatar: form.avatar,
    })
    setToast(t('editProfile.updated'))
    window.setTimeout(() => {
      goBack()
    }, 800)
  }

  return (
    <div className="ep-page">
      {toast ? (
        <div className="ep-toast" role="status">
          {toast}
        </div>
      ) : null}

      <SubHeader
        title={t('profile.editProfile')}
        onBack={goBack}
      />

      <section className="ep-avatar-block">
        <div className="ep-avatar">
          <img src={form.avatar} alt="" />
          <button type="button" className="ep-avatar-btn" onClick={changePhoto} aria-label={t('editProfile.changePhoto')}>
            <CameraIcon />
          </button>
        </div>
        <p className="caption">{fullName(form)}</p>
      </section>

      <section className="ep-form">
        <div className="ep-two">
          <label className="ep-field">
            <span className="label">{t('editProfile.firstName')}</span>
            <input
              value={form.firstName}
              onChange={(event) => update({ firstName: event.target.value })}
              placeholder="Jana"
              autoComplete="given-name"
            />
          </label>
          <label className="ep-field">
            <span className="label">{t('editProfile.lastName')}</span>
            <input
              value={form.lastName}
              onChange={(event) => update({ lastName: event.target.value })}
              placeholder="Gaber"
              autoComplete="family-name"
            />
          </label>
        </div>

        <div className="ep-field">
          <span className="label">{t('editProfile.phone')}</span>
          <div className="ep-phone-row">
            <input value={initial.phone} readOnly aria-readonly="true" />
            <Link to="/auth/phone" state={{ from: '/profile/edit' }} className="text-link">
              {t('editProfile.change')}
            </Link>
          </div>
        </div>

        <label className="ep-field">
          <span className="label">{t('editProfile.email')}</span>
          <input
            type="email"
            value={form.email}
            onChange={(event) => update({ email: event.target.value })}
            placeholder="you@email.com"
            autoComplete="email"
          />
        </label>

        <label className="ep-field">
          <span className="label">{t('market.area')}</span>
          <select
            value={form.area}
            onChange={(event) => update({ area: event.target.value })}
            aria-label={t('editProfile.areaAria')}
          >
            {profileAreas.map((area) => (
              <option key={area} value={area}>
                {formatArea(area, locale, tOr)}
              </option>
            ))}
          </select>
        </label>
      </section>

      <div className="ep-bar">
        <button type="button" className="btn btn-primary ep-save" disabled={!canSave} onClick={save}>
          {t('common.save')}
        </button>
      </div>
    </div>
  )
}

export default EditProfile
