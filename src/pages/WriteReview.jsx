import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { StarIcon, VerifiedIcon } from '../components/Icons.jsx'
import CustomerRestrictedNotice from '../components/CustomerRestrictedNotice.jsx'
import { canCustomerPost } from '../data/adminUsers.js'
import { getAuthSession } from '../data/auth.js'
import { getProviderProfile } from '../data/providerProfiles.js'
import { addMyReview, updateMyReview } from '../data/profile.js'
import {
  addReview,
  reviewTagsByType,
  starLabels,
} from '../data/reviews.js'
import { getKennel } from '../data/kennels.js'
import { getPlace } from '../data/places.js'
import { getStore } from '../data/stores.js'
import PhotoPicker from '../components/PhotoPicker.jsx'
import SubHeader from '../components/SubHeader.jsx'
import './WriteReview.css'

const MAX_TEXT = 500
const MAX_PHOTOS = 3

function resolveTarget({ providerId, storeId, placeId, kennelId }) {
  if (providerId) {
    const profile = getProviderProfile(providerId)
    if (!profile) return null
    return {
      type: 'provider',
      id: profile.id,
      name: profile.name,
      photo: profile.photo || profile.logo,
      verified: Boolean(profile.verified),
      backTo: `/services/${profile.id}`,
    }
  }

  if (storeId) {
    const store = getStore(storeId)
    if (!store) return null
    return {
      type: 'store',
      id: store.id,
      name: store.name,
      photo: store.logo,
      verified: Boolean(store.verified),
      backTo: `/orders/store/${store.id}`,
    }
  }

  if (placeId) {
    const place = getPlace(placeId)
    if (!place) return null
    return {
      type: 'place',
      id: place.id,
      name: place.name,
      photo: place.photo,
      verified: Boolean(place.verified),
      backTo: `/places/${place.id}`,
    }
  }

  if (kennelId) {
    const kennel = getKennel(kennelId)
    if (!kennel) return null
    return {
      type: 'kennel',
      id: kennel.id,
      name: kennel.name,
      photo: kennel.logo,
      verified: Boolean(kennel.verified),
      backTo: `/market/kennels/${kennel.id}`,
    }
  }

  return null
}

function WriteReview() {
  const { providerId, storeId, placeId, kennelId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const target = resolveTarget({ providerId, storeId, placeId, kennelId })
  const editReview = location.state?.editReview || null
  const isEdit = Boolean(editReview?.id)

  const [rating, setRating] = useState(() => editReview?.rating || 0)
  const [tags, setTags] = useState(() => editReview?.tags || [])
  const [text, setText] = useState(() => editReview?.text || '')
  const [photos, setPhotos] = useState(() => editReview?.photos || [])
  const [anonymous, setAnonymous] = useState(() => Boolean(editReview?.anonymous))
  const [toast, setToast] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!target) {
    const fallback = kennelId
      ? '/market'
      : placeId
        ? '/places'
        : providerId
          ? '/services'
          : '/order-now'
    return <Navigate to={fallback} replace />
  }

  const tagOptions = reviewTagsByType[target.type] || []
  const label = rating > 0 ? starLabels[rating - 1] : 'Tap to rate'
  const canSubmit = rating > 0 && !submitting

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate(isEdit ? '/profile/reviews' : target.backTo)
  }

  function toggleTag(tag) {
    setTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    )
  }

  async function submit() {
    if (!canSubmit || !canCustomerPost()) return
    setSubmitting(true)
    try {
      const session = getAuthSession()
      const authorName =
        [session.firstName, session.lastName].filter(Boolean).join(' ') || 'You'
      const payload = {
        type: target.type,
        targetId: target.id,
        rating,
        tags,
        text: text.trim().slice(0, MAX_TEXT),
        photos,
        anonymous,
        businessName: target.name,
        businessPhoto: target.photo,
        verified: target.verified,
        orderId: location.state?.orderId || null,
      }

      if (isEdit) {
        await updateMyReview(editReview.id, payload)
      } else {
        const posted = await addReview({
          ...payload,
          authorName,
          authorAvatar: session.avatar || '/photos/avatar.jpg',
        })
        if (posted?.error) throw new Error(posted.error)
        addMyReview({
          ...payload,
          id: posted.id,
          date: posted.date,
        })
      }

      setToast(isEdit ? 'Review updated' : 'Thanks — your review was posted')
      window.setTimeout(() => {
        if (isEdit) navigate('/profile/reviews', { replace: true })
        else goBack()
      }, 900)
    } catch (err) {
      setToast(err?.message || 'Could not post review')
      setSubmitting(false)
    }
  }

  if (!canCustomerPost()) {
    return (
      <div className="wr-page">
        <SubHeader title={isEdit ? 'Edit review' : 'Write a review'} onBack={goBack} />
        <CustomerRestrictedNotice actionKey="admin.restrict.review" />
      </div>
    )
  }

  return (
    <div className="wr-page">
      {toast ? (
        <div className="wr-toast" role="status">
          {toast}
        </div>
      ) : null}

      <SubHeader title={isEdit ? 'Edit review' : 'Write a review'} onBack={goBack} />

      <div className="wr-biz">
        <img src={target.photo} alt="" />
        <h2>
          {target.name}
          {target.verified ? (
            <span className="wr-verified" aria-label="Verified">
              <VerifiedIcon />
            </span>
          ) : null}
        </h2>
      </div>

      <section className="wr-section wr-rating-block">
        <div className="wr-stars" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} star${value === 1 ? '' : 's'}`}
              className={value <= rating ? 'on' : undefined}
              onClick={() => setRating(value)}
            >
              <StarIcon />
            </button>
          ))}
        </div>
        <p className={`wr-rating-label${rating ? ' on' : ''}`}>{label}</p>
      </section>

      <section className="wr-section">
        <h2>What stood out?</h2>
        <div className="wr-chip-row">
          {tagOptions.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`chip${tags.includes(tag) ? ' on' : ''}`}
              aria-pressed={tags.includes(tag)}
              onClick={() => toggleTag(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      </section>

      <section className="wr-section">
        <label className="wr-field">
          <span className="label">Your review</span>
          <textarea
            rows={5}
            value={text}
            maxLength={MAX_TEXT}
            onChange={(event) => setText(event.target.value.slice(0, MAX_TEXT))}
            placeholder="Share details that help other pet parents (optional)"
          />
          <span className="wr-counter caption">
            {text.length}/{MAX_TEXT}
          </span>
        </label>
      </section>

      <section className="wr-section">
        <h2>Add photos</h2>
        <p className="caption">Optional — up to {MAX_PHOTOS}</p>
        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          max={MAX_PHOTOS}
          label="Add"
          kind="review_photo"
        />
      </section>

      <section className="wr-section">
        <div className="wr-toggle-row card">
          <div>
            <strong>Post anonymously</strong>
            <p className="caption">Your name stays hidden on this review.</p>
          </div>
          <button
            type="button"
            className={`toggle${anonymous ? ' on' : ''}`}
            aria-pressed={anonymous}
            aria-label="Post anonymously"
            onClick={() => setAnonymous((value) => !value)}
          >
            <span className="toggle-knob" />
          </button>
        </div>
      </section>

      <div className="wr-bar">
        <button
          type="button"
          className="btn btn-primary wr-submit"
          disabled={!canSubmit}
          onClick={submit}
        >
          {isEdit ? 'Save review' : 'Submit review'}
        </button>
      </div>
    </div>
  )
}

export default WriteReview
