import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BagIcon,
  CameraIcon,
  CheckIcon,
  KennelIcon,
  RescuePawIcon,
  ScissorsIcon,
  StethoscopeIcon,
  StoreIcon,
  TrainingIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import { partnerTypes, profileAreas, submitPartnerApplication } from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import './PartnerSignup.css'

const partnerIcons = {
  stethoscope: StethoscopeIcon,
  scissors: ScissorsIcon,
  training: TrainingIcon,
  kennel: KennelIcon,
  paw: RescuePawIcon,
  store: StoreIcon,
  bag: BagIcon,
}

const emptyForm = {
  type: '',
  businessName: '',
  contactName: '',
  phone: '',
  area: 'Maadi',
  licenseName: '',
}

function PartnerSignup() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')

  function goBack() {
    if (step === 3) {
      navigate('/profile', { replace: true })
      return
    }
    if (step > 1) {
      setStep((prev) => prev - 1)
      return
    }
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function update(patch) {
    setForm((prev) => ({ ...prev, ...patch }))
    setError('')
  }

  function nextFromType() {
    if (!form.type) {
      setError('Choose a business type')
      return
    }
    setStep(2)
  }

  function submit() {
    if (!form.businessName.trim() || !form.contactName.trim() || !form.phone.trim()) {
      setError('Add business name, contact name, and phone')
      return
    }
    if (!form.licenseName) {
      setError('Add a license or registration photo')
      return
    }
    submitPartnerApplication(form)
    setStep(3)
  }

  function addLicense() {
    update({ licenseName: 'license-document.jpg' })
  }

  return (
    <div className="ps-page">
      <SubHeader
        title={step === 3 ? 'Submitted' : 'Petze for business'}
        onBack={goBack}
      />

      {step === 1 ? (
        <section className="ps-section">
          <h2>What do you run?</h2>
          <p className="caption">We’ll match you with the right onboarding checklist.</p>
          <div className="ps-types" role="radiogroup" aria-label="Business type">
            {partnerTypes.map((item) => {
              const Icon = partnerIcons[item.icon] || StoreIcon
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={form.type === item.id}
                  className={`ps-type-card${form.type === item.id ? ' on' : ''}`}
                  onClick={() => update({ type: item.id })}
                >
                  <span className="ps-type-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
          {error ? <p className="ps-error">{error}</p> : null}
          <button type="button" className="btn btn-primary ps-continue" onClick={nextFromType}>
            Continue
          </button>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="ps-section">
          <h2>Business details</h2>
          <label className="ps-field">
            <span className="label">Business name</span>
            <input
              value={form.businessName}
              onChange={(event) => update({ businessName: event.target.value })}
              placeholder="Paws & Claws Clinic"
            />
          </label>
          <label className="ps-field">
            <span className="label">Contact name</span>
            <input
              value={form.contactName}
              onChange={(event) => update({ contactName: event.target.value })}
              placeholder="Dr. Hana Karim"
            />
          </label>
          <label className="ps-field">
            <span className="label">Phone</span>
            <input
              inputMode="tel"
              value={form.phone}
              onChange={(event) => update({ phone: event.target.value })}
              placeholder="+20 1xx xxx xxxx"
            />
          </label>
          <label className="ps-field">
            <span className="label">Area</span>
            <select value={form.area} onChange={(event) => update({ area: event.target.value })}>
              {profileAreas.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </label>

          <div className="ps-field">
            <span className="label">License / registration</span>
            {form.licenseName ? (
              <div className="ps-license card">
                <span className="ps-license-check" aria-hidden="true">
                  <CheckIcon />
                </span>
                <div>
                  <strong>{form.licenseName}</strong>
                  <p className="caption">Ready to submit</p>
                </div>
                <button type="button" className="text-link" onClick={addLicense}>
                  Replace
                </button>
              </div>
            ) : (
              <button type="button" className="ps-upload" onClick={addLicense}>
                <CameraIcon />
                Upload document
              </button>
            )}
          </div>

          {error ? <p className="ps-error">{error}</p> : null}
          <button type="button" className="btn btn-primary ps-continue" onClick={submit}>
            Submit for review
          </button>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="ps-success card">
          <div className="ps-badge-art" aria-hidden="true">
            <VerifiedIcon />
          </div>
          <h2>We’ll review and contact you within 48 hours</h2>
          <p className="caption">
            Thanks for applying
            {form.businessName ? ` as ${form.businessName}` : ''}. Our partnerships team will verify
            your documents and reach out on WhatsApp or phone.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/profile', { replace: true })}>
            Back to profile
          </button>
        </section>
      ) : null}
    </div>
  )
}

export default PartnerSignup
