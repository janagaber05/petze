import { useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import { CardIcon, PlusIcon, TrashIcon, WalletIcon } from '../components/Icons.jsx'
import {
  addPaymentCard,
  getPaymentMethods,
  removePaymentMethod,
  setDefaultPaymentMethod,
  subscribeProfile,
} from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import './PaymentMethods.css'

function getSnapshot() {
  return getPaymentMethods()
}

function methodIcon(type) {
  if (type === 'wallet') return WalletIcon
  return CardIcon
}

function PaymentMethods() {
  const navigate = useNavigate()
  const methods = useSyncExternalStore(subscribeProfile, getSnapshot, getSnapshot)
  const [removeTarget, setRemoveTarget] = useState(null)
  const [addOpen, setAddOpen] = useState(false)
  const [number, setNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function openAdd() {
    setNumber('')
    setExpiry('')
    setCvv('')
    setName('')
    setError('')
    setAddOpen(true)
  }

  function saveCard() {
    const digits = number.replace(/\D/g, '')
    if (digits.length < 12) {
      setError('Enter a valid card number')
      return
    }
    if (!expiry.trim() || !cvv.trim() || !name.trim()) {
      setError('Fill expiry, CVV, and name')
      return
    }
    addPaymentCard({ number: digits, expiry: expiry.trim(), name: name.trim() })
    setAddOpen(false)
    setCvv('')
    setNumber('')
  }

  function confirmRemove() {
    if (!removeTarget) return
    removePaymentMethod(removeTarget.id)
    setRemoveTarget(null)
  }

  return (
    <div className="pm-page">
      <SubHeader
        title="Payment methods"
        onBack={goBack}
      />

      <div className="pm-list" role="radiogroup" aria-label="Payment methods">
        {methods.map((method) => {
          const Icon = methodIcon(method.type)
          return (
            <article key={method.id} className={`card pm-card${method.isDefault ? ' on' : ''}`}>
              <button
                type="button"
                className="pm-select"
                role="radio"
                aria-checked={method.isDefault}
                onClick={() => setDefaultPaymentMethod(method.id)}
              >
                <span className={`pm-radio${method.isDefault ? ' on' : ''}`} />
                <span className="pm-icon" aria-hidden="true">
                  <Icon />
                </span>
                <span className="pm-copy">
                  <strong>
                    {method.type === 'card'
                      ? `${method.brand} ·· ${method.last4}`
                      : method.title}
                  </strong>
                  <span className="caption">
                    {method.type === 'card'
                      ? `Expires ${method.expiry}`
                      : method.subtitle || 'Available at checkout'}
                  </span>
                </span>
              </button>
              {method.removable ? (
                <button
                  type="button"
                  className="icon-button pm-remove"
                  aria-label={`Remove ${method.title}`}
                  onClick={() => setRemoveTarget(method)}
                >
                  <TrashIcon />
                </button>
              ) : null}
            </article>
          )
        })}
      </div>

      <div className="pm-bar">
        <button type="button" className="btn btn-primary pm-add" onClick={openAdd}>
          <PlusIcon />
          Add card
        </button>
      </div>

      <BottomSheet open={addOpen} title="Add card" onClose={() => setAddOpen(false)}>
        <p className="caption pm-secure">Mock only — we never store full card numbers.</p>
        <label className="pm-field">
          <span className="label">Card number</span>
          <input
            inputMode="numeric"
            autoComplete="cc-number"
            value={number}
            onChange={(event) => {
              setNumber(event.target.value.replace(/[^\d\s]/g, '').slice(0, 23))
              setError('')
            }}
            placeholder="XXXX XXXX XXXX XXXX"
          />
        </label>
        <div className="pm-two">
          <label className="pm-field">
            <span className="label">Expiry</span>
            <input
              value={expiry}
              onChange={(event) => {
                setExpiry(event.target.value.slice(0, 5))
                setError('')
              }}
              placeholder="MM/YY"
              autoComplete="cc-exp"
            />
          </label>
          <label className="pm-field">
            <span className="label">CVV</span>
            <input
              inputMode="numeric"
              value={cvv}
              onChange={(event) => {
                setCvv(event.target.value.replace(/\D/g, '').slice(0, 4))
                setError('')
              }}
              placeholder="•••"
              autoComplete="cc-csc"
            />
          </label>
        </div>
        <label className="pm-field">
          <span className="label">Name on card</span>
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setError('')
            }}
            placeholder="Jana Gaber"
            autoComplete="cc-name"
          />
        </label>
        {error ? <p className="pm-error">{error}</p> : null}
        <button type="button" className="btn btn-primary" onClick={saveCard}>
          Save card
        </button>
      </BottomSheet>

      <BottomSheet
        open={Boolean(removeTarget)}
        title="Remove card?"
        onClose={() => setRemoveTarget(null)}
      >
        <p className="caption pm-delete-copy">
          {removeTarget
            ? `Remove ${removeTarget.brand} ·· ${removeTarget.last4} from your payment methods?`
            : null}
        </p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setRemoveTarget(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmRemove}>
            Remove
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default PaymentMethods
