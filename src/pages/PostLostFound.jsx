import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  PinIcon,
  PlusIcon,
  SearchIcon,
} from '../components/Icons.jsx'
import {
  ageRangeChips,
  breedSuggestions,
  clearDraft,
  colorChips,
  conditionChips,
  createLostFoundPost,
  emptyDraft,
  foundTypeChips,
  genderChips,
  loadDraft,
  saveDraft,
  sizeChips,
  whenChips,
} from '../data/lostFound.js'
import { canCustomerPost } from '../data/adminUsers.js'
import { getPet, getPetSummaries } from '../data/pets.js'
import CustomerRestrictedNotice from '../components/CustomerRestrictedNotice.jsx'
import MapPinSheet, { mapCenterFromCity } from '../components/MapPinSheet.jsx'
import { getProfile } from '../data/profile.js'
import PhotoPicker from '../components/PhotoPicker.jsx'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatColor } from '../data/breeds.js'
import './PostLostFound.css'

const STEPS = [
  { id: 1, label: 'Pet' },
  { id: 2, label: 'Details' },
  { id: 3, label: 'Location' },
  { id: 4, label: 'Post' },
]

function applyPetToDraft(draft, petId) {
  const pet = getPet(petId)
  if (!pet) return { ...draft, petId, anotherPet: false }
  return {
    ...draft,
    petId,
    anotherPet: false,
    name: pet.name,
    breed: pet.breed,
    color: pet.color || '',
    gender: pet.gender || '',
    ageRange: pet.age?.includes('yr') ? 'Adult' : 'Young',
    photos: [pet.photo, pet.avatar].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i),
  }
}

function stepValid(draft, step) {
  if (step === 1) {
    if (draft.type === 'lost') return Boolean(draft.petId) || draft.anotherPet
    return Boolean(draft.foundType)
  }
  if (step === 2) {
    if (!draft.photos.length) return false
    if (draft.type === 'lost' && !draft.name.trim()) return false
    if (!draft.breed.trim()) return false
    if (!draft.color) return false
    if (!draft.gender) return false
    return true
  }
  if (step === 3) {
    return (
      Boolean(draft.area.trim()) &&
      Boolean(draft.when) &&
      draft.lat != null &&
      draft.lng != null &&
      Boolean(draft.locationSource)
    )
  }
  if (step === 4) {
    return draft.description.trim().length >= 10 && draft.contactViaPetze
  }
  return false
}

function PostLostFound() {
  const navigate = useNavigate()
  const { locale } = useLocale()
  const [params] = useSearchParams()
  const typeParam = params.get('type') === 'found' ? 'found' : 'lost'
  const petParam = params.get('pet')
  const userPets = getPetSummaries()

  const [draft, setDraft] = useState(() => {
    const base = loadDraft(typeParam)
    if (petParam && typeParam === 'lost') return applyPetToDraft(base, petParam)
    return { ...base, type: typeParam }
  })
  const [discardOpen, setDiscardOpen] = useState(false)
  const [breedOpen, setBreedOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)

  useEffect(() => {
    saveDraft(draft)
  }, [draft])

  useEffect(() => {
    setDraft((prev) => {
      if (prev.type === typeParam) return prev
      return emptyDraft(typeParam)
    })
  }, [typeParam])

  const step = draft.step || 1
  const canContinue = stepValid(draft, step)
  const progress = ((step - 1) / (STEPS.length - 1)) * 100
  const accent = draft.type === 'found' ? 'found' : 'lost'
  const title = draft.type === 'found' ? 'Report found pet' : 'Report lost pet'

  const breedMatches = useMemo(() => {
    const q = draft.breed.trim().toLowerCase()
    if (!q) return breedSuggestions.slice(0, 6)
    return breedSuggestions.filter((b) => b.toLowerCase().includes(q)).slice(0, 6)
  }, [draft.breed])

  if (params.get('type') && params.get('type') !== 'lost' && params.get('type') !== 'found') {
    return <Navigate to="/lost-found/new?type=lost" replace />
  }

  function update(patch) {
    setDraft((prev) => ({ ...prev, ...patch }))
  }

  function requestClose() {
    setDiscardOpen(true)
  }

  function discard() {
    clearDraft()
    setDiscardOpen(false)
    navigate('/lost-found')
  }

  function goBack() {
    if (step <= 1) {
      requestClose()
      return
    }
    update({ step: step - 1 })
  }

  async function goNext() {
    if (!canContinue || !canCustomerPost()) return
    if (step >= 4) {
      try {
        const post = await createLostFoundPost(draft)
        if (!post || post.error === 'restricted' || post.error === 'location_required') return
        navigate(`/lost-found/${post.id}`, { replace: true })
      } catch (err) {
        console.warn('[petze] lost/found post failed', err)
      }
      return
    }
    update({ step: step + 1 })
  }

  function pickPet(petId) {
    setDraft((prev) => applyPetToDraft(prev, petId))
  }

  function pickAnother() {
    update({
      petId: null,
      anotherPet: true,
      name: '',
      breed: '',
      color: '',
      gender: '',
      photos: [],
    })
  }

  function toggleCondition(chip) {
    const list = draft.conditions.includes(chip)
      ? draft.conditions.filter((c) => c !== chip)
      : [...draft.conditions, chip]
    update({ conditions: list })
  }

  if (!canCustomerPost()) {
    return (
      <div className={`plf-page accent-${accent}`}>
        <SubHeader title={title} onBack={requestClose} />
        <CustomerRestrictedNotice actionKey="admin.restrict.lostFound" />
      </div>
    )
  }

  return (
    <div className={`plf-page accent-${accent}`}>
      <SubHeader
        title={title}
        onBack={requestClose}
      />

      <div className="plf-steps" aria-label={`Step ${step} of ${STEPS.length}`}>
        <div className="plf-steps-labels">
          {STEPS.map((item) => (
            <span key={item.id} className={item.id === step ? 'on' : item.id < step ? 'done' : ''}>
              {item.label}
            </span>
          ))}
        </div>
        <div className="plf-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="plf-body">
        {step === 1 ? (
          <StepPet
            draft={draft}
            userPets={userPets}
            onPickPet={pickPet}
            onAnother={pickAnother}
            onFoundType={(foundType) => update({ foundType })}
            onToggleCondition={toggleCondition}
          />
        ) : null}

        {step === 2 ? (
          <StepDetails
            draft={draft}
            breedMatches={breedMatches}
            breedOpen={breedOpen}
            setBreedOpen={setBreedOpen}
            onUpdate={update}
            locale={locale}
          />
        ) : null}

        {step === 3 ? <StepLocation draft={draft} onUpdate={update} onOpenPin={() => setPinOpen(true)} /> : null}

        {step === 4 ? <StepReview draft={draft} onUpdate={update} /> : null}
      </div>

      <div className="plf-bar">
        {step > 1 ? (
          <button type="button" className="btn btn-ghost" onClick={goBack}>
            Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="btn btn-primary plf-continue"
          disabled={!canContinue}
          onClick={goNext}
        >
          {step === 4 ? 'Post' : 'Continue'}
        </button>
      </div>

      <BottomSheet open={discardOpen} title="Discard draft?" onClose={() => setDiscardOpen(false)}>
        <p className="caption plf-discard-copy">
          Your progress is saved on this device. Leave anyway and keep the draft, or discard it.
        </p>
        <div className="sheet-actions-row">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setDiscardOpen(false)
              navigate('/lost-found')
            }}
          >
            Keep draft
          </button>
          <button type="button" className="btn btn-danger" onClick={discard}>
            Discard
          </button>
        </div>
      </BottomSheet>

      <MapPinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={({ lat, lng }) => update({ lat, lng, locationSource: 'pin' })}
        title={draft.type === 'lost' ? 'Last seen location' : 'Where did you find them?'}
        initialCenter={
          draft.lat != null && draft.lng != null
            ? [draft.lat, draft.lng]
            : mapCenterFromCity(getProfile()?.area) || undefined
        }
      />
    </div>
  )
}

function StepPet({ draft, userPets, onPickPet, onAnother, onFoundType, onToggleCondition }) {
  if (draft.type === 'lost') {
    return (
      <section className="plf-section">
        <h2>Which pet is missing?</h2>
        <p className="caption">We&apos;ll fill details from their Petze profile — you can edit next.</p>
        <div className="plf-pet-grid">
          {userPets.map((pet) => (
            <button
              key={pet.id}
              type="button"
              className={`card plf-pet-card${draft.petId === pet.id ? ' on' : ''}`}
              onClick={() => onPickPet(pet.id)}
            >
              <img src={pet.photo} alt="" />
              <strong>{pet.name}</strong>
              <span className="caption">{pet.breed}</span>
            </button>
          ))}
          <button
            type="button"
            className={`card plf-pet-card another${draft.anotherPet ? ' on' : ''}`}
            onClick={onAnother}
          >
            <span className="plf-another-icon" aria-hidden="true">
              <PlusIcon />
            </span>
            <strong>Another pet</strong>
            <span className="caption">Not in your profiles</span>
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="plf-section">
      <h2>What did you find?</h2>
      <div className="plf-chip-row">
        {foundTypeChips.map((chip) => (
          <button
            key={chip}
            type="button"
            className={`chip${draft.foundType === chip ? ' on' : ''}`}
            onClick={() => onFoundType(chip)}
          >
            {chip}
          </button>
        ))}
      </div>

      <h3 className="plf-subhead">Condition</h3>
      <div className="plf-chip-row">
        {conditionChips.map((chip) => (
          <button
            key={chip}
            type="button"
            className={`chip${draft.conditions.includes(chip) ? ' on' : ''}`}
            onClick={() => onToggleCondition(chip)}
          >
            {chip}
          </button>
        ))}
      </div>

      {draft.conditions.includes('Injured') ? (
        <div className="plf-urgent" role="status">
          <div>
            <strong>Needs urgent care?</strong>
            <p className="caption">If they&apos;re hurt, get help first — then finish this post.</p>
          </div>
          <Link to="/sos" className="text-link">
            Go to SOS
          </Link>
        </div>
      ) : null}
    </section>
  )
}

function StepDetails({
  draft,
  breedMatches,
  breedOpen,
  setBreedOpen,
  onUpdate,
  locale = 'en',
}) {
  return (
    <section className="plf-section">
      <h2>Photos & details</h2>
      <p className="caption">First photo is the cover.</p>

      <PhotoPicker
        photos={draft.photos}
        onChange={(photos) => onUpdate({ photos })}
        max={6}
        label="Add photo"
        kind="lost_found_photo"
      />

      {draft.type === 'lost' ? (
        <label className="plf-field">
          <span className="label">Name</span>
          <input
            value={draft.name}
            onChange={(event) => onUpdate({ name: event.target.value })}
            placeholder="Pet name"
          />
        </label>
      ) : null}

      <label className="plf-field">
        <span className="label">Breed</span>
        <div className="plf-breed-wrap">
          <SearchIcon />
          <input
            value={draft.breed}
            onChange={(event) => {
              onUpdate({ breed: event.target.value })
              setBreedOpen(true)
            }}
            onFocus={() => setBreedOpen(true)}
            placeholder="Search breed"
            autoComplete="off"
          />
        </div>
        {breedOpen && breedMatches.length ? (
          <ul className="plf-breed-list">
            {breedMatches.map((breed) => (
              <li key={breed}>
                <button
                  type="button"
                  onClick={() => {
                    onUpdate({ breed })
                    setBreedOpen(false)
                  }}
                >
                  {breed}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </label>

      <div className="plf-field">
        <span className="label">Color</span>
        <div className="plf-chip-row">
          {colorChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={`chip${draft.color === chip ? ' on' : ''}`}
              onClick={() => onUpdate({ color: chip })}
            >
              {formatColor(chip, locale)}
            </button>
          ))}
        </div>
      </div>

      <div className="plf-field">
        <span className="label">Gender</span>
        <div className="segment plf-segment" role="group" aria-label="Gender">
          {genderChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={draft.gender === chip ? 'on' : ''}
              onClick={() => onUpdate({ gender: chip })}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <div className="plf-field">
        <span className="label">Size</span>
        <div className="segment plf-segment" role="group" aria-label="Size">
          {sizeChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={draft.size === chip ? 'on' : ''}
              onClick={() => onUpdate({ size: chip })}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <div className="plf-field">
        <span className="label">Age range</span>
        <div className="plf-chip-row">
          {ageRangeChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={`chip${draft.ageRange === chip ? ' on' : ''}`}
              onClick={() => onUpdate({ ageRange: chip })}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function StepLocation({ draft, onUpdate, onOpenPin }) {
  return (
    <section className="plf-section">
      <h2>{draft.type === 'lost' ? 'Last seen' : 'Where did you find them?'}</h2>
      <p className="caption">A clear area helps the community search nearby.</p>

      <button type="button" className="card plf-map-card" aria-label="Adjust pin on map" onClick={onOpenPin}>
        <img src="/photos/clinic1.jpg" alt="" className="plf-map-art" />
        <span className="plf-map-pin" aria-hidden="true">
          <PinIcon />
        </span>
        <span className="glass-btn plf-map-pill">{draft.lat != null ? 'Move pin' : 'Drop a pin'}</span>
      </button>

      <label className="plf-field">
        <span className="label">Area</span>
        <input
          value={draft.area}
          onChange={(event) => onUpdate({ area: event.target.value })}
          placeholder="Neighborhood, street…"
        />
      </label>

      <div className="plf-field">
        <span className="label">When</span>
        <div className="plf-chip-row">
          {whenChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={`chip${draft.when === chip ? ' on' : ''}`}
              onClick={() => onUpdate({ when: chip })}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function StepReview({ draft, onUpdate }) {
  const cover = draft.photos[0]
  return (
    <section className="plf-section">
      <h2>Review & post</h2>
      <p className="caption">Contact stays on Petze — no public phone numbers required.</p>

      <article className="card plf-preview">
        {cover ? <img src={cover} alt="" /> : null}
        <div>
          <span className={`chip ${draft.type === 'lost' ? 'lf-tag-lost' : 'lf-tag-found'}`}>
            {draft.type === 'lost' ? 'Lost' : 'Found'}
          </span>
          <h3>
            {draft.type === 'lost'
              ? draft.name || 'My pet'
              : draft.name || `Unknown ${draft.foundType?.toLowerCase() || 'pet'}`}
          </h3>
          <p className="caption">
            {[draft.breed, draft.color, draft.gender].filter(Boolean).join(' · ')}
          </p>
          <p className="caption">
            {draft.area} · {draft.when}
          </p>
        </div>
      </article>

      <label className="plf-field">
        <span className="label">Description</span>
        <textarea
          rows={4}
          value={draft.description}
          onChange={(event) => onUpdate({ description: event.target.value })}
          placeholder={
            draft.type === 'lost'
              ? 'Collar, temperament, where they might go…'
              : 'Where you found them, behavior, any tags…'
          }
        />
      </label>

      {draft.type === 'lost' ? (
        <label className="plf-field">
          <span className="label">Reward (optional)</span>
          <input
            inputMode="numeric"
            value={draft.rewardEgp}
            onChange={(event) => onUpdate({ rewardEgp: event.target.value })}
            placeholder="e.g. 1000"
          />
        </label>
      ) : null}

      <div className="plf-toggle-row card">
        <div>
          <strong>Contact via Petze</strong>
          <p className="caption">Neighbors message you in-app. Recommended.</p>
        </div>
        <button
          type="button"
          className={`toggle${draft.contactViaPetze ? ' on' : ''}`}
          aria-pressed={draft.contactViaPetze}
          onClick={() => onUpdate({ contactViaPetze: !draft.contactViaPetze })}
        >
          <span className="toggle-knob" />
        </button>
      </div>
    </section>
  )
}

export default PostLostFound
