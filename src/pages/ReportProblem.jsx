import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { VerifiedIcon } from '../components/Icons.jsx'
import { submitReport } from '../data/adminReports.js'
import { getConversation } from '../data/chat.js'
import { getListing } from '../data/marketplace.js'
import { getMyOrder } from '../data/myOrders.js'
import { submitOrderIssue } from '../data/orderIssues.js'
import { getProviderProfile } from '../data/providerProfiles.js'
import { getStore } from '../data/stores.js'
import PhotoPicker from '../components/PhotoPicker.jsx'
import SubHeader from '../components/SubHeader.jsx'
import './ReportProblem.css'

const MAX_DETAILS = 500
const MAX_PHOTOS = 3

const REASONS = {
  order: [
    'Missing items',
    'Wrong items',
    'Damaged/expired',
    'Late delivery',
    'Overcharged',
    'Other',
  ],
  store: ['Bad quality', 'Rude staff', 'Fake products', 'Wrong pricing', 'Other'],
  listing: [
    'Scam/fake',
    'Animal looks sick/mistreated',
    'Wrong info',
    'Already sold',
    'Other',
  ],
  provider: ['Poor care', 'Unlicensed', 'Wrong info', 'Unsafe place', 'Other'],
  user: ['Scam', 'Harassment', 'Spam', 'Animal cruelty', 'Other'],
}

const ORDER_WANTS = ['Refund', 'Replacement', 'Just letting you know']

const WELFARE_REASONS = new Set(['Animal looks sick/mistreated', 'Animal cruelty'])

function resolveTarget(params) {
  if (params.storeId) {
    const store = getStore(params.storeId)
    if (!store) return null
    return {
      type: 'store',
      id: store.id,
      name: store.name,
      photo: store.logo,
      verified: Boolean(store.verified),
      caption: `${store.category} · ${store.specialty}`,
      ownerName: store.name,
      ownerType: store.category || 'Store',
      area: store.area || '',
      backTo: `/orders/store/${store.id}`,
    }
  }

  if (params.orderId) {
    const order = getMyOrder(params.orderId)
    if (!order) return null
    return {
      type: 'order',
      id: order.id,
      name: order.storeName,
      photo: order.storeLogo || order.items?.[0]?.image,
      verified: Boolean(order.storeVerified),
      caption: `Order ${order.number}`,
      meta: order.number,
      ownerName: order.storeName,
      ownerType: 'Order',
      area: order.address?.line || '',
      backTo: `/orders/${order.id}`,
    }
  }

  if (params.id && !params.providerId && !params.chatId && !params.storeId) {
    const listing = getListing(params.id)
    if (!listing) return null
    return {
      type: 'listing',
      id: listing.id,
      name: listing.title,
      photo: listing.photos?.[0],
      verified: Boolean(listing.seller?.verified),
      caption: `${listing.badge} · ${listing.place}`,
      ownerName: listing.seller?.name || '',
      ownerType:
        listing.type === 'adopt'
          ? 'Adoption'
          : listing.type === 'swap'
            ? 'Swap'
            : listing.badge || 'Sale',
      area: listing.place || '',
      backTo: `/marketplace/${listing.id}`,
    }
  }

  if (params.providerId) {
    const profile = getProviderProfile(params.providerId)
    if (!profile) return null
    return {
      type: 'provider',
      id: profile.id,
      name: profile.name,
      photo: profile.photo || profile.logo,
      verified: Boolean(profile.verified),
      caption: `${profile.typeLabel} · ${profile.specialty}`,
      ownerName: profile.name,
      ownerType: profile.typeLabel || 'Provider',
      area: profile.area || '',
      backTo: `/services/${profile.id}`,
    }
  }

  if (params.chatId) {
    const chat = getConversation(params.chatId)
    if (!chat?.peer) return null
    return {
      type: 'user',
      id: chat.peer.id,
      name: chat.peer.name,
      photo: chat.peer.avatar,
      verified: Boolean(chat.peer.verified),
      caption: chat.listing?.title ? `Chat · ${chat.listing.title}` : 'Chat user',
      ownerName: chat.peer.name,
      ownerType: 'Chat',
      area: '',
      backTo: `/chat/${chat.id || params.chatId}`,
    }
  }

  return null
}

function makeReference() {
  const n = 4000 + Math.floor(Math.random() * 5000)
  return `#PZ-${n}`
}

function ReportProblem() {
  const params = useParams()
  const navigate = useNavigate()
  const target = useMemo(() => resolveTarget(params), [params])

  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [photos, setPhotos] = useState([])
  const [want, setWant] = useState('')
  const [blockUser, setBlockUser] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(null)

  if (!target) {
    return <Navigate to="/" replace />
  }

  const reasons = REASONS[target.type] || REASONS.store
  const detailsRequired = reason === 'Other'
  const canSubmit =
    Boolean(reason) && (!detailsRequired || details.trim().length > 0) && !submitting

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate(target.backTo)
  }

  function submit() {
    if (!canSubmit) return
    setSubmitting(true)
    const reference = makeReference()
    if (target.type === 'order') {
      const order = getMyOrder(target.id)
      submitOrderIssue({
        orderId: target.id,
        storeId: order?.storeId,
        orderNumber: order?.number || target.meta,
        customer: 'You',
        reason,
        want,
        note: details,
        photos,
        reference,
      })
    }
    const reportType = target.type === 'user' ? 'chat' : target.type
    const targetId = reportType === 'chat' ? params.chatId || target.id : target.id
    submitReport({
      targetType: reportType,
      targetId,
      reason,
      note: details,
      target: {
        title: target.name,
        photo: target.photo || '',
        ownerName: target.ownerName || target.name,
        ownerType: target.ownerType || reportType,
        link:
          reportType === 'listing'
            ? `/admin/marketplace?id=${targetId}`
            : reportType === 'store'
              ? `/admin/vendors?id=${targetId}`
              : reportType === 'provider'
                ? `/admin/providers?id=${targetId}`
                : reportType === 'order'
                  ? `/admin/orders?id=${targetId}`
                  : `/admin/users?id=${target.id}`,
        area: target.area || '',
      },
    })
    window.setTimeout(() => {
      setDone({
        reference,
        welfare: WELFARE_REASONS.has(reason),
      })
      setSubmitting(false)
    }, 450)
  }

  if (done) {
    return (
      <div className="rp-page rp-success-page">
        <div className="rp-success">
          <span className="rp-success-mark" aria-hidden="true">
            ✓
          </span>
          <h1>Thanks, we&apos;ll review within 24 hours</h1>
          <p className="caption">
            Reference <strong>{done.reference}</strong>
          </p>
          {done.welfare ? (
            <p className="rp-welfare card">
              Our welfare team is notified first. If an animal is in immediate danger, also call
              local authorities.
            </p>
          ) : null}
        </div>
        <div className="rp-success-actions">
          <button type="button" className="btn btn-secondary" onClick={goBack}>
            Back
          </button>
          <Link to="/profile" className="btn btn-primary">
            View my reports
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="rp-page">
      <SubHeader
        title="Report a problem"
        onBack={goBack}
      />

      <article className="card rp-summary">
        <img src={target.photo} alt="" />
        <div>
          <h2>
            {target.name}
            {target.verified ? (
              <span className="verified" aria-label="Verified">
                <VerifiedIcon />
              </span>
            ) : null}
          </h2>
          <p className="caption">{target.caption}</p>
        </div>
      </article>

      <section className="rp-section">
        <h3>What&apos;s wrong?</h3>
        <div className="rp-reasons" role="radiogroup" aria-label="Reason">
          {reasons.map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={reason === item}
              className={`rp-reason${reason === item ? ' on' : ''}`}
              onClick={() => setReason(item)}
            >
              <span className="rp-radio" aria-hidden="true" />
              <span>{item}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rp-section">
        <label className="rp-field">
          <span className="label">
            Details{detailsRequired ? ' (required)' : ' (optional)'}
          </span>
          <textarea
            rows={4}
            value={details}
            maxLength={MAX_DETAILS}
            placeholder="Tell us what happened"
            onChange={(event) => setDetails(event.target.value.slice(0, MAX_DETAILS))}
          />
          <span className="rp-counter caption">
            {details.length}/{MAX_DETAILS}
          </span>
        </label>
      </section>

      <section className="rp-section">
        <h3>Add photos</h3>
        <p className="caption">Optional — up to {MAX_PHOTOS}</p>
        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          max={MAX_PHOTOS}
          label="Add"
          kind="review_photo"
        />
      </section>

      {target.type === 'order' ? (
        <section className="rp-section">
          <h3>What do you want?</h3>
          <div className="rp-wants">
            {ORDER_WANTS.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip${want === item ? ' on' : ''}`}
                onClick={() => setWant(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {target.type === 'user' ? (
        <section className="card rp-block-row">
          <div>
            <strong>Block this user</strong>
            <p className="caption">They won&apos;t be able to message you.</p>
          </div>
          <button
            type="button"
            className={`toggle${blockUser ? ' on' : ''}`}
            aria-pressed={blockUser}
            aria-label="Block this user"
            onClick={() => setBlockUser((v) => !v)}
          >
            <span className="toggle-knob" />
          </button>
        </section>
      ) : null}

      <div className="rp-dock">
        <button
          type="button"
          className="btn rp-submit"
          disabled={!canSubmit}
          onClick={submit}
        >
          {submitting ? 'Sending…' : 'Submit report'}
        </button>
      </div>
    </div>
  )
}

export default ReportProblem
