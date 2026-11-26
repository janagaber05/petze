import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PinIcon } from '../components/Icons.jsx'
import { ingestStrayReport } from '../data/adminSos.js'
import { getProfile, fullName } from '../data/profile.js'
import {
  animalTypes,
  conditionChips,
  consciousnessOptions,
  emptyStrayReport,
  getSortedPartners,
  saveStrayReport,
  strayLocation,
} from '../data/strayPartners.js'
import MapPinSheet from '../components/MapPinSheet.jsx'
import PhotoPicker from '../components/PhotoPicker.jsx'
import SubHeader from '../components/SubHeader.jsx'
import './ReportStray.css'

const STEPS = [
  { id: 1, label: 'Photo' },
  { id: 2, label: 'Condition' },
  { id: 3, label: 'Location' },
]

function ReportStray() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [report, setReport] = useState(() => emptyStrayReport())
  const [sending, setSending] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)

  function goBack() {
    if (step > 1) {
      setStep((s) => s - 1)
      return
    }
    if (window.history.length > 1) navigate(-1)
    else navigate('/sos')
  }

  function patch(next) {
    setReport((prev) => ({ ...prev, ...next }))
  }

  function toggleCondition(chip) {
    const list = report.conditions
    const next = list.includes(chip) ? list.filter((c) => c !== chip) : [...list, chip]
    patch({ conditions: next })
  }

  function canContinue() {
    if (step === 1) return true
    if (step === 2) return Boolean(report.animal) && Boolean(report.consciousness)
    if (step === 3) return Boolean(report.address.trim())
    return false
  }

  function nextStep() {
    if (step < 3) {
      setStep((s) => s + 1)
      return
    }
    sendHelp()
  }

  function sendHelp() {
    if (sending) return
    setSending(true)
    const partners = getSortedPartners({ animal: report.animal })
    const notifiedCount = Math.min(3, partners.filter((p) => p.openNow).length || partners.length)
    const payload = {
      ...report,
      address: report.address.trim() || strayLocation.address,
      landmark: report.landmark.trim(),
      createdAt: Date.now(),
      notifiedCount,
    }
    saveStrayReport(payload)
    ingestStrayReport({
      ...payload,
      reporterName: fullName(getProfile()) || getProfile()?.name || 'Petze member',
    })
    window.setTimeout(() => {
      navigate('/sos/stray/partners', { replace: true, state: { report: payload } })
    }, 350)
  }

  const progress = (step / STEPS.length) * 100

  return (
    <div className="rs-page">
      <SubHeader title="Report a stray" onBack={goBack} />
      <p className="caption rs-step">
        Step {step} of {STEPS.length} · {STEPS[step - 1].label}
      </p>

      <div className="rs-progress" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={3}>
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="rs-body">
        {step === 1 ? (
          <section className="rs-section">
            <h2>Add a photo</h2>
            <p className="caption">Helps partners prepare. You can skip this.</p>
            <PhotoPicker
              photos={report.photos}
              onChange={(photos) => patch({ photos })}
              max={3}
              label={report.photos.length ? 'Add another' : 'Take or upload'}
            />
            <button type="button" className="text-link rs-skip" onClick={() => setStep(2)}>
              Skip for now
            </button>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="rs-section">
            <h2>What do you see?</h2>
            <p className="caption">Tap what fits — keep it quick.</p>

            <div className="rs-block">
              <span className="label">Animal</span>
              <div className="rs-chip-row">
                {animalTypes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`rs-chip${report.animal === item.id ? ' on' : ''}`}
                    onClick={() => patch({ animal: item.id })}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rs-block">
              <span className="label">Condition</span>
              <div className="rs-chip-row wrap">
                {conditionChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`rs-chip${report.conditions.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleCondition(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="rs-block">
              <span className="label">Consciousness</span>
              <div className="rs-chip-row">
                {consciousnessOptions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`rs-chip${report.consciousness === item.id ? ' on' : ''}`}
                    onClick={() => patch({ consciousness: item.id })}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="rs-field">
              <span className="label">Note (optional)</span>
              <textarea
                rows={3}
                value={report.note}
                maxLength={200}
                placeholder="Anything else partners should know"
                onChange={(event) => patch({ note: event.target.value.slice(0, 200) })}
              />
            </label>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="rs-section">
            <h2>Where is the animal?</h2>
            <p className="caption">We’ll share this with nearby partners only.</p>

            <button type="button" className="card rs-map" onClick={() => setPinOpen(true)}>
              <span className="rs-map-art" aria-hidden="true">
                <span className="rs-map-pin">
                  <PinIcon />
                </span>
              </span>
              <span className="caption rs-map-label">
                {report.lat != null
                  ? `Pin dropped · ${report.lat.toFixed(4)}, ${report.lng.toFixed(4)} · Tap to adjust`
                  : `Using your current location · ${strayLocation.label} · Tap to drop a pin`}
              </span>
            </button>

            <label className="rs-field">
              <span className="label">Address</span>
              <input
                type="text"
                value={report.address}
                onChange={(event) => patch({ address: event.target.value })}
                placeholder="Street or area"
              />
            </label>

            <label className="rs-field">
              <span className="label">Landmark (optional)</span>
              <input
                type="text"
                value={report.landmark}
                onChange={(event) => patch({ landmark: event.target.value })}
                placeholder="Gate, café, corner…"
              />
            </label>

            <div className="card rs-toggle-row">
              <div>
                <strong>I can stay with the animal</strong>
                <p className="caption">Partners know someone is on site.</p>
              </div>
              <button
                type="button"
                className={`toggle${report.canStay ? ' on' : ''}`}
                aria-pressed={report.canStay}
                aria-label="I can stay with the animal"
                onClick={() => patch({ canStay: !report.canStay })}
              >
                <span className="toggle-knob" />
              </button>
            </div>
          </section>
        ) : null}
      </div>

      <div className="rs-dock">
        {step < 3 ? (
          <button
            type="button"
            className="btn btn-primary rs-next"
            disabled={!canContinue()}
            onClick={nextStep}
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            className="btn rs-send"
            disabled={!canContinue() || sending}
            onClick={sendHelp}
          >
            {sending ? <span className="btn-spinner" aria-hidden="true" /> : null}
            Send for help
          </button>
        )}
      </div>
      <MapPinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={({ lat, lng }) => patch({ lat, lng })}
        title="Where is the animal?"
      />
    </div>
  )
}

export default ReportStray
