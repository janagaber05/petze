import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import {
  BirdIcon,
  CatIcon,
  DogIcon,
  HeartIcon,
  PawIcon,
  PinIcon,
  SearchIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import CustomerRestrictedNotice from '../components/CustomerRestrictedNotice.jsx'
import { breedSuggestions, getAuthSession, petTypeOptions } from '../data/auth.js'
import { canCustomerPost } from '../data/adminUsers.js'
import { fetchListing, getListing, listingQueryKey } from '../data/marketplace.js'
import {
  fetchMyListing,
  getMyListing,
  listingAreas,
  myListingsQueryKey,
  saveMyListing,
  typeMeta,
} from '../data/myListings.js'
import PhotoPicker from '../components/PhotoPicker.jsx'
import SubHeader from '../components/SubHeader.jsx'
import './CreateListing.css'
import './Market.css'

const STEPS = [
  { id: 1, label: 'Details' },
  { id: 2, label: 'Photos' },
  { id: 3, label: 'Price' },
]

const listingTypes = [
  { id: 'sell', label: 'Sell', hint: 'Set a price' },
  { id: 'adopt', label: 'Adopt', hint: 'Free forever home' },
  { id: 'swap', label: 'Swap', hint: 'Trade or playdates' },
]

const genderOptions = ['Male', 'Female']

const speciesIcons = {
  dog: DogIcon,
  cat: CatIcon,
  bird: BirdIcon,
  other: PawIcon,
}

function emptyForm() {
  return {
    listingType: 'sell',
    species: 'dog',
    breed: '',
    age: '',
    gender: 'Male',
    title: '',
    description: '',
    photos: [],
    price: '',
    swapWishes: '',
    area: 'Maadi',
    vaccinated: true,
    neutered: false,
  }
}

function formFromListing(listing) {
  if (!listing) return emptyForm()
  const listingType = listing.type === 'sale' ? 'sell' : listing.type
  const priceDigits =
    listing.type === 'sale'
      ? String(listing.price || '').replace(/[^\d]/g, '')
      : ''
  const photos = listing.photos?.length
    ? [...listing.photos]
    : listing.photo
      ? [listing.photo]
      : []

  return {
    listingType: listingType === 'adopt' || listingType === 'swap' ? listingType : 'sell',
    species: listing.species || guessSpecies(listing.breed || listing.title),
    breed: listing.breed || '',
    age: listing.age || '',
    gender: listing.gender === 'Female' ? 'Female' : 'Male',
    title: listing.title || listing.name || '',
    description: listing.description || listing.about || '',
    photos,
    price: priceDigits,
    swapWishes:
      listing.swapWishes ||
      (Array.isArray(listing.lookingFor)
        ? listing.lookingFor.join(', ')
        : listing.lookingFor) ||
      '',
    area: listing.area || listing.place || 'Maadi',
    vaccinated: listing.vaccinated !== false,
    neutered: Boolean(listing.neutered),
  }
}

function guessSpecies(text) {
  const value = String(text || '').toLowerCase()
  if (value.includes('cat') || value.includes('persian') || value.includes('siamese')) return 'cat'
  if (value.includes('bird') || value.includes('parrot') || value.includes('cockatiel')) return 'bird'
  return 'dog'
}

function stepValid(form, step) {
  if (step === 1) {
    return (
      Boolean(form.listingType) &&
      Boolean(form.species) &&
      form.breed.trim().length >= 2 &&
      form.age.trim().length >= 1 &&
      Boolean(form.gender) &&
      form.title.trim().length >= 2 &&
      form.description.trim().length >= 10
    )
  }
  if (step === 2) return form.photos.length >= 1
  if (step === 3) {
    if (!form.area) return false
    if (form.listingType === 'sell') {
      const digits = String(form.price || '').replace(/[^\d]/g, '')
      if (!digits || Number(digits) <= 0) return false
    }
    if (form.listingType === 'swap' && form.swapWishes.trim().length < 4) return false
    return true
  }
  return false
}

function previewPrice(form) {
  const meta = typeMeta(form.listingType === 'sell' ? 'sale' : form.listingType)
  if (meta.priceLabel) return meta.priceLabel
  const digits = String(form.price || '').replace(/[^\d]/g, '')
  if (!digits) return '— EGP'
  return `${Number(digits).toLocaleString('en-EG')} EGP`
}

function CreateListing() {
  const { id } = useParams()
  const navigate = useNavigate()
  const live = useLiveBackend()
  const isEdit = Boolean(id)
  const mineQuery = useQuery({
    queryKey: [...myListingsQueryKey, id],
    queryFn: () => fetchMyListing(id),
    enabled: live && isEdit,
  })
  const listingQuery = useQuery({
    queryKey: listingQueryKey(id),
    queryFn: () => fetchListing(id),
    enabled: live && isEdit && !mineQuery.data && mineQuery.isFetched,
  })
  const existingMine = id ? (live ? mineQuery.data : getMyListing(id)) : null
  const existingMarket = id && !existingMine ? (live ? listingQuery.data : getListing(id)) : null
  const source = existingMine || (existingMarket?.isOwn ? existingMarket : null)

  const [form, setForm] = useState(emptyForm)
  const [formReady, setFormReady] = useState(!isEdit)
  const [step, setStep] = useState(1)
  const [breedOpen, setBreedOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const session = getAuthSession()

  useEffect(() => {
    if (!isEdit) return
    if (source && !formReady) {
      setForm(formFromListing(source))
      setFormReady(true)
    }
  }, [source, isEdit, formReady])

  const canContinue = stepValid(form, step)
  const progress = (step / STEPS.length) * 100
  const meta = typeMeta(form.listingType === 'sell' ? 'sale' : form.listingType)
  const sellerName = [session.firstName, session.lastName].filter(Boolean).join(' ') || 'Jana Gaber'
  const sellerPhoto = session.avatar || '/photos/avatar.jpg'

  const breedMatches = useMemo(() => {
    const q = form.breed.trim().toLowerCase()
    if (!q) return breedSuggestions.slice(0, 6)
    return breedSuggestions.filter((item) => item.toLowerCase().includes(q)).slice(0, 6)
  }, [form.breed])

  if (live && isEdit && (mineQuery.isLoading || (!existingMine && listingQuery.isLoading))) {
    return (
      <div className="cl-page">
        <SubHeader title="Edit listing" onBack={() => navigate('/my-listings')} />
        <p className="muted" style={{ padding: '1.5rem', textAlign: 'center' }}>
          Loading…
        </p>
      </div>
    )
  }

  if (isEdit && formReady && !source) {
    if (existingMarket) return <Navigate to={`/marketplace/${id}`} replace />
    return <Navigate to="/marketplace/new" replace />
  }

  function update(patch) {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  function goBack() {
    if (step <= 1) {
      if (window.history.length > 1) navigate(-1)
      else navigate(isEdit ? '/my-listings' : '/market')
      return
    }
    setStep((prev) => prev - 1)
  }

  async function goNext() {
    if (!canContinue || !canCustomerPost() || saving) return
    if (step < 3) {
      setStep((prev) => prev + 1)
      return
    }
    setSaving(true)
    try {
      const saved = await saveMyListing(form, isEdit ? id : null)
      if (!saved || saved.error === 'restricted') return
      navigate('/my-listings', { replace: true, state: { posted: saved.id } })
    } finally {
      setSaving(false)
    }
  }

  if (!canCustomerPost()) {
    return (
      <div className="cl-page">
        <SubHeader title={isEdit ? 'Edit listing' : 'Create listing'} onBack={goBack} />
        <CustomerRestrictedNotice actionKey="admin.restrict.listing" />
      </div>
    )
  }

  return (
    <div className="cl-page">
      <SubHeader
        title={isEdit ? 'Edit listing' : 'Create listing'}
        onBack={goBack}
      />

      <div className="cl-steps" aria-label={`Step ${step} of ${STEPS.length}`}>
        <div className="cl-steps-labels">
          {STEPS.map((item) => (
            <span
              key={item.id}
              className={item.id === step ? 'on' : item.id < step ? 'done' : undefined}
            >
              {item.label}
            </span>
          ))}
        </div>
        <div className="cl-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="cl-body">
        {step === 1 ? (
          <section className="cl-section">
            <h2>What are you listing?</h2>
            <p className="caption">Sell, adopt, or swap — pick one to continue.</p>

            <div className="cl-type-row" role="radiogroup" aria-label="Listing type">
              {listingTypes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={form.listingType === item.id}
                  className={`card cl-type-card${form.listingType === item.id ? ' on' : ''}`}
                  onClick={() => update({ listingType: item.id })}
                >
                  <strong>{item.label}</strong>
                  <span className="caption">{item.hint}</span>
                </button>
              ))}
            </div>

            <h3 className="cl-subhead">Species</h3>
            <div className="cl-chip-row" role="radiogroup" aria-label="Species">
              {petTypeOptions.map((item) => {
                const Icon = speciesIcons[item.id] || PawIcon
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={form.species === item.id}
                    className={`chip${form.species === item.id ? ' on' : ''}`}
                    onClick={() => update({ species: item.id })}
                  >
                    <Icon />
                    {item.label}
                  </button>
                )
              })}
            </div>

            <label className="cl-field">
              <span className="label">Breed</span>
              <div className="cl-breed-wrap">
                <SearchIcon />
                <input
                  value={form.breed}
                  onChange={(event) => {
                    update({ breed: event.target.value })
                    setBreedOpen(true)
                  }}
                  onFocus={() => setBreedOpen(true)}
                  placeholder="Search breed"
                  autoComplete="off"
                />
              </div>
              {breedOpen && breedMatches.length ? (
                <ul className="cl-breed-list">
                  {breedMatches.map((breed) => (
                    <li key={breed}>
                      <button
                        type="button"
                        onClick={() => {
                          update({ breed })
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

            <div className="cl-two">
              <label className="cl-field">
                <span className="label">Age</span>
                <input
                  value={form.age}
                  onChange={(event) => update({ age: event.target.value })}
                  placeholder="e.g. 8 mos"
                />
              </label>
              <div className="cl-field">
                <span className="label">Gender</span>
                <div className="cl-segment" role="radiogroup" aria-label="Gender">
                  {genderOptions.map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={form.gender === option}
                      className={form.gender === option ? 'on' : undefined}
                      onClick={() => update({ gender: option })}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="cl-field">
              <span className="label">Title</span>
              <input
                value={form.title}
                onChange={(event) => update({ title: event.target.value })}
                placeholder="e.g. Golden Retriever puppy"
              />
            </label>

            <label className="cl-field">
              <span className="label">Description</span>
              <textarea
                rows={4}
                value={form.description}
                onChange={(event) => update({ description: event.target.value })}
                placeholder="Temperament, training, why they’re listed…"
              />
            </label>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="cl-section">
            <h2>Add photos</h2>
            <p className="caption">Up to 6. The first photo is the cover.</p>

            <PhotoPicker
              photos={form.photos}
              onChange={(photos) => update({ photos })}
              max={6}
              label="Add photo"
              kind="listing_image"
            />
          </section>
        ) : null}

        {step === 3 ? (
          <section className="cl-section">
            <h2>Price & location</h2>
            <p className="caption">Review how your card will look on Market.</p>

            {form.listingType === 'sell' ? (
              <label className="cl-field">
                <span className="label">Price (EGP)</span>
                <input
                  inputMode="numeric"
                  value={form.price}
                  onChange={(event) =>
                    update({ price: event.target.value.replace(/[^\d]/g, '') })
                  }
                  placeholder="e.g. 3500"
                />
              </label>
            ) : null}

            {form.listingType === 'swap' ? (
              <label className="cl-field">
                <span className="label">What are you looking for?</span>
                <textarea
                  rows={3}
                  value={form.swapWishes}
                  onChange={(event) => update({ swapWishes: event.target.value })}
                  placeholder="e.g. A calm medium dog for weekend walks"
                />
              </label>
            ) : null}

            {form.listingType === 'adopt' ? (
              <p className="cl-note caption">Adoption listings are free — no price needed.</p>
            ) : null}

            <h3 className="cl-subhead">Area</h3>
            <div className="cl-chip-row" role="radiogroup" aria-label="Area in Cairo or Giza">
              {listingAreas.map((area) => (
                <button
                  key={area}
                  type="button"
                  role="radio"
                  aria-checked={form.area === area}
                  className={`chip${form.area === area ? ' on' : ''}`}
                  onClick={() => update({ area })}
                >
                  {area}
                </button>
              ))}
            </div>

            <div className="cl-toggle-row card">
              <div>
                <strong>Vaccinated</strong>
                <p className="caption">Shown on the listing detail.</p>
              </div>
              <button
                type="button"
                className={`toggle${form.vaccinated ? ' on' : ''}`}
                aria-pressed={form.vaccinated}
                aria-label="Vaccinated"
                onClick={() => update({ vaccinated: !form.vaccinated })}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="cl-toggle-row card">
              <div>
                <strong>Neutered / spayed</strong>
                <p className="caption">Helps adopters and buyers decide.</p>
              </div>
              <button
                type="button"
                className={`toggle${form.neutered ? ' on' : ''}`}
                aria-pressed={form.neutered}
                aria-label="Neutered or spayed"
                onClick={() => update({ neutered: !form.neutered })}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <h3 className="cl-subhead">Preview</h3>
            <article className="card market-card cl-preview-card">
              <div className="market-photo">
                <img src={form.photos[0] || '/photos/buddy.jpg'} alt="" />
                <span className={`chip chip-${meta.tone}`}>{meta.badge}</span>
                <span className="heart" aria-hidden="true">
                  <HeartIcon />
                </span>
              </div>
              <div className="market-card-body">
                <h3>{form.title.trim() || 'Your listing'}</h3>
                <p className="caption">
                  {form.age.trim() || 'Age'} · {form.gender}
                </p>
                <p className="price">{previewPrice(form)}</p>
                <p className="where">
                  <PinIcon />
                  {form.area} · Just now
                </p>
                <div className="seller">
                  <img src={sellerPhoto} alt="" />
                  <span>{sellerName}</span>
                  <span className="seller-verified" aria-label="Verified">
                    <VerifiedIcon />
                  </span>
                </div>
              </div>
            </article>
          </section>
        ) : null}
      </div>

      <div className="cl-bar">
        {step > 1 ? (
          <button type="button" className="btn btn-ghost" onClick={goBack}>
            Back
          </button>
        ) : (
          <Link to={isEdit ? '/my-listings' : '/market'} className="btn btn-ghost">
            Cancel
          </Link>
        )}
        <button
          type="button"
          className="btn btn-primary cl-continue"
          disabled={!canContinue}
          onClick={goNext}
        >
          {step === 3 ? (isEdit ? 'Save' : 'Post') : 'Next'}
        </button>
      </div>
    </div>
  )
}

export default CreateListing
