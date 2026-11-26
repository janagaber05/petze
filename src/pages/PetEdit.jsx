import { useMemo, useState, useSyncExternalStore } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  BackIcon,
  BirdIcon,
  CameraIcon,
  CatIcon,
  CheckIcon,
  DogIcon,
  PawIcon,
} from '../components/Icons.jsx'
import {
  allergyChips,
  breedSuggestions,
  getAuthDraft,
  getAuthSession,
  isLoggedIn,
  markOnboardingDone,
  petTypeOptions,
  subscribeAuth,
  updateAuthDraft,
} from '../data/auth.js'
import { getPet } from '../data/pets.js'
import PhotoPicker from '../components/PhotoPicker.jsx'
import SubHeader from '../components/SubHeader.jsx'
import './PetEdit.css'
import './Onboarding.css'

const emptyForm = {
  name: '',
  breed: '',
  gender: 'Female',
  birthday: '',
  color: '',
  weight: '',
  microchip: true,
  microchipNo: '',
  neutered: true,
  bio: '',
  photo: '',
}

const emptyOnboarding = {
  type: 'dog',
  name: '',
  photo: '/photos/luna-face.jpg',
  breed: '',
  gender: 'Female',
  birthday: '',
  weight: '',
  vaccinated: 'yes',
  neutered: true,
  microchip: true,
  allergies: [],
}

const petTypeIcons = {
  dog: DogIcon,
  cat: CatIcon,
  bird: BirdIcon,
  other: PawIcon,
}

function getDraftSnap() {
  return getAuthDraft()
}

function PetEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const onboarding = params.get('onboarding') === '1' || Boolean(location.state?.onboarding)
  const draft = useSyncExternalStore(subscribeAuth, getDraftSnap, getDraftSnap)
  const existing = id ? getPet(id) : null
  const isEdit = Boolean(existing)

  const initial = useMemo(() => {
    if (!existing) return emptyForm
    return {
      name: existing.name,
      breed: existing.breed,
      gender: existing.gender,
      birthday: existing.birthday,
      color: existing.color,
      weight: existing.weight.replace(' kg', ''),
      microchip: existing.microchip,
      microchipNo: existing.microchipNo,
      neutered: existing.neutered,
      bio: existing.bio,
      photo: existing.photo,
    }
  }, [existing])

  const [form, setForm] = useState(initial)
  const [obForm, setObForm] = useState(() => ({
    ...emptyOnboarding,
    ...(draft.pet || {}),
  }))
  const [step, setStep] = useState(1)
  const [success, setSuccess] = useState(false)
  const [breedOpen, setBreedOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  if (!isLoggedIn()) {
    return (
      <Navigate
        to="/auth/phone"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function updateOb(field, value) {
    setObForm((prev) => {
      const next = { ...prev, [field]: value }
      updateAuthDraft({ pet: next })
      return next
    })
  }

  function onSubmit(event) {
    event.preventDefault()
    if (isEdit) {
      navigate(`/pets/${id}`, { state: location.state, replace: true })
      return
    }
    navigate('/profile')
  }

  function goBack() {
    if (onboarding) {
      if (success) {
        finishOnboarding()
        return
      }
      if (step > 1) {
        setStep((value) => value - 1)
        return
      }
      navigate('/auth/permissions')
      return
    }
    if (isEdit) {
      navigate(`/pets/${id}`, { state: location.state, replace: true })
      return
    }
    const from = location.state?.from
    navigate(typeof from === 'string' && from ? from : '/profile')
  }

  function skipOnboarding() {
    markOnboardingDone()
    navigate('/', { replace: true })
  }

  function finishOnboarding() {
    markOnboardingDone()
    navigate('/', { replace: true })
  }

  function continueOb() {
    if (step === 1 && !obForm.name.trim()) return
    if (step < 3) {
      setStep((value) => value + 1)
      return
    }
    setLoading(true)
    window.setTimeout(() => {
      updateAuthDraft({ pet: obForm })
      setLoading(false)
      setSuccess(true)
    }, 450)
  }

  function toggleAllergy(chip) {
    const current = obForm.allergies || []
    if (chip === 'None') {
      updateOb('allergies', current.includes('None') ? [] : ['None'])
      return
    }
    const withoutNone = current.filter((item) => item !== 'None')
    updateOb(
      'allergies',
      withoutNone.includes(chip)
        ? withoutNone.filter((item) => item !== chip)
        : [...withoutNone, chip],
    )
  }

  const breeds = breedSuggestions.filter((item) =>
    item.toLowerCase().includes((obForm.breed || '').toLowerCase()),
  )

  if (onboarding && success) {
    const name = obForm.name.trim() || 'your pet'
    const first = getAuthSession().firstName || 'there'
    const typeLabel = petTypeOptions.find((item) => item.id === obForm.type)?.label || 'Pet'
    return (
      <div className="pet-ob-success-page">
        <div className="pet-ob-success-glow" aria-hidden="true" />
        <div className="pet-ob-success-main">
          <div className="pet-ob-success-card">
            <img src={obForm.photo || '/photos/luna-face.jpg'} alt="" />
            <span className="pet-ob-success-badge" aria-hidden="true">
              <CheckIcon />
            </span>
          </div>
          <p className="pet-ob-success-brand">Petze</p>
          <h1>{name} is ready</h1>
          <p className="ob-caption">
            Nice one, {first}. Your pet profile is live — find care, food, and help nearby.
          </p>
          <div className="pet-ob-success-meta">
            <span className="chip chip-info">{typeLabel}</span>
            {obForm.breed ? <span className="chip chip-neutral">{obForm.breed}</span> : null}
            {obForm.gender ? <span className="chip chip-neutral">{obForm.gender}</span> : null}
          </div>
        </div>
        <div className="pet-ob-success-bar">
          <button type="button" className="btn btn-primary" onClick={finishOnboarding}>
            Go to home
          </button>
        </div>
      </div>
    )
  }

  if (onboarding) {
    return (
      <div className="ob-page">
        <div className="ob-shell" style={{ paddingBottom: 0 }}>
        <header className="ob-top pet-ob-top">
          <button type="button" className="icon-button glass-btn ob-back" aria-label="Go back" onClick={goBack}>
            <BackIcon />
          </button>
          <h1>Add pet</h1>
          <button type="button" className="btn btn-sm btn-ghost pet-ob-skip" onClick={skipOnboarding}>
            Skip
          </button>
        </header>

        <div className="pet-ob-steps" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((value) => (
            <span
              key={value}
              className={value === step ? 'on' : value < step ? 'done' : ''}
            />
          ))}
        </div>

        {step === 1 ? (
          <div className="pet-ob-body">
            <header className="pet-ob-intro">
              <h1>Tell us about your pet</h1>
              <p className="ob-caption">Start with the basics — you can add more later</p>
            </header>

            <div className="pet-ob-block">
              <span className="caption">Pet type</span>
              <div className="pet-ob-types" role="group" aria-label="Pet type">
                {petTypeOptions.map((option) => {
                  const Icon = petTypeIcons[option.id] || PawIcon
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`pet-ob-type${obForm.type === option.id ? ' on' : ''}`}
                      aria-pressed={obForm.type === option.id}
                      onClick={() => updateOb('type', option.id)}
                    >
                      <span className="pet-ob-type-icon" aria-hidden="true">
                        <Icon />
                      </span>
                      <span>{option.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="auth-field">
              <span className="caption">Name</span>
              <input
                value={obForm.name}
                onChange={(event) => updateOb('name', event.target.value)}
                placeholder="Luna"
              />
            </label>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="pet-ob-body">
            <header className="pet-ob-intro">
              <h1>Photo & details</h1>
              <p className="ob-caption">A clear face photo helps if they ever go missing</p>
            </header>
            <div className="pet-ob-photo">
              <button
                type="button"
                className="pet-edit-photo"
                aria-label="Change photo"
                onClick={() =>
                  updateOb(
                    'photo',
                    obForm.photo === '/photos/luna-face.jpg'
                      ? '/photos/max.jpg'
                      : '/photos/luna-face.jpg',
                  )
                }
              >
                {obForm.photo ? <img src={obForm.photo} alt="" /> : <CameraIcon />}
                <span>Change photo</span>
              </button>
            </div>
            <label className="auth-field">
              <span className="caption">Breed</span>
              <input
                value={obForm.breed}
                onChange={(event) => {
                  updateOb('breed', event.target.value)
                  setBreedOpen(true)
                }}
                onFocus={() => setBreedOpen(true)}
                placeholder="Search breed"
              />
            </label>
            {breedOpen && breeds.length ? (
              <div className="pet-breed-list" role="listbox">
                {breeds.slice(0, 6).map((breed) => (
                  <button
                    key={breed}
                    type="button"
                    onClick={() => {
                      updateOb('breed', breed)
                      setBreedOpen(false)
                    }}
                  >
                    {breed}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="pet-field">
              <span className="caption">Gender</span>
              <div className="seg-row" role="group" aria-label="Gender">
                {['Female', 'Male'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={obForm.gender === option ? 'on' : ''}
                    onClick={() => updateOb('gender', option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <div className="auth-field-row">
              <label className="auth-field">
                <span className="caption">Birthday or age</span>
                <input
                  value={obForm.birthday}
                  onChange={(event) => updateOb('birthday', event.target.value)}
                  placeholder="2 yrs"
                />
              </label>
              <label className="auth-field">
                <span className="caption">Weight (kg)</span>
                <input
                  inputMode="decimal"
                  value={obForm.weight}
                  onChange={(event) => updateOb('weight', event.target.value)}
                  placeholder="18"
                />
              </label>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="pet-ob-body">
            <header className="pet-ob-intro">
              <h1>Health basics</h1>
              <p className="ob-caption">Helps us remind you about vaccines and care</p>
            </header>
            <div className="pet-field">
              <span className="caption">Vaccinated</span>
              <div className="seg-row" role="group" aria-label="Vaccinated">
                {[
                  { id: 'yes', label: 'Yes' },
                  { id: 'no', label: 'No' },
                  { id: 'unsure', label: 'Not sure' },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={obForm.vaccinated === option.id ? 'on' : ''}
                    onClick={() => updateOb('vaccinated', option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="pet-field">
              <span className="caption">Neutered</span>
              <div className="seg-row" role="group" aria-label="Neutered">
                {[true, false].map((option) => (
                  <button
                    key={String(option)}
                    type="button"
                    className={obForm.neutered === option ? 'on' : ''}
                    onClick={() => updateOb('neutered', option)}
                  >
                    {option ? 'Yes' : 'No'}
                  </button>
                ))}
              </div>
            </div>
            <div className="pet-field">
              <span className="caption">Microchip</span>
              <div className="seg-row" role="group" aria-label="Microchip">
                {[true, false].map((option) => (
                  <button
                    key={String(option)}
                    type="button"
                    className={obForm.microchip === option ? 'on' : ''}
                    onClick={() => updateOb('microchip', option)}
                  >
                    {option ? 'Yes' : 'No'}
                  </button>
                ))}
              </div>
            </div>
            <div className="pet-field">
              <span className="caption">Allergies</span>
              <div className="pet-ob-allergies">
                {allergyChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${(obForm.allergies || []).includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleAllergy(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
        </div>

        <div className="pet-ob-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={(step === 1 && !obForm.name.trim()) || loading}
            onClick={continueOb}
          >
            {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {step === 3 ? 'Save pet' : 'Continue'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={skipOnboarding}>
            Skip for now
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="pet-edit">
      <SubHeader
        title={isEdit ? 'Edit pet' : 'Add pet'}
        onBack={goBack}
      />

      <form className="pet-edit-form" onSubmit={onSubmit}>
        <PhotoPicker
          photos={form.photo ? [form.photo] : []}
          onChange={(photos) => update('photo', photos[0] || '')}
          max={1}
          multiple={false}
          label="Add photo"
        />

        <label className="pet-field">
          <span className="caption">Name</span>
          <input
            required
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder="Luna"
          />
        </label>

        <label className="pet-field">
          <span className="caption">Breed</span>
          <input
            required
            value={form.breed}
            onChange={(e) => update('breed', e.target.value)}
            placeholder="Siberian Husky"
          />
        </label>

        <div className="pet-field">
          <span className="caption">Gender</span>
          <div className="seg-row" role="group" aria-label="Gender">
            {['Female', 'Male'].map((option) => (
              <button
                key={option}
                type="button"
                className={form.gender === option ? 'on' : ''}
                onClick={() => update('gender', option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="pet-field-row">
          <label className="pet-field">
            <span className="caption">Birthday</span>
            <input
              value={form.birthday}
              onChange={(e) => update('birthday', e.target.value)}
              placeholder="12 Mar 2024"
            />
          </label>
          <label className="pet-field">
            <span className="caption">Weight (kg)</span>
            <input
              inputMode="decimal"
              value={form.weight}
              onChange={(e) => update('weight', e.target.value)}
              placeholder="18"
            />
          </label>
        </div>

        <label className="pet-field">
          <span className="caption">Color</span>
          <input
            value={form.color}
            onChange={(e) => update('color', e.target.value)}
            placeholder="Black & white"
          />
        </label>

        <div className="pet-field">
          <span className="caption">Neutered</span>
          <div className="seg-row" role="group" aria-label="Neutered">
            {[true, false].map((option) => (
              <button
                key={String(option)}
                type="button"
                className={form.neutered === option ? 'on' : ''}
                onClick={() => update('neutered', option)}
              >
                {option ? 'Yes' : 'No'}
              </button>
            ))}
          </div>
        </div>

        <div className="pet-field">
          <span className="caption">Microchip</span>
          <div className="seg-row" role="group" aria-label="Microchip">
            {[true, false].map((option) => (
              <button
                key={String(option)}
                type="button"
                className={form.microchip === option ? 'on' : ''}
                onClick={() => update('microchip', option)}
              >
                {option ? 'Yes' : 'No'}
              </button>
            ))}
          </div>
        </div>

        {form.microchip ? (
          <label className="pet-field">
            <span className="caption">Microchip no.</span>
            <input
              value={form.microchipNo}
              onChange={(e) => update('microchipNo', e.target.value)}
              placeholder="985 112 004 567 890"
            />
          </label>
        ) : null}

        <label className="pet-field">
          <span className="caption">About</span>
          <textarea
            rows={4}
            value={form.bio}
            onChange={(e) => update('bio', e.target.value)}
            placeholder="A short bio"
          />
        </label>

        <button type="submit" className="btn btn-primary pet-edit-save">
          {isEdit ? 'Save changes' : 'Add pet'}
        </button>
      </form>
    </div>
  )
}

export default PetEdit
