import { useQuery } from '@tanstack/react-query'
import { useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import { StarIcon, TrashIcon, VerifiedIcon } from '../components/Icons.jsx'
import {
  deleteMyReview,
  fetchMyReviews,
  getMyReviews,
  subscribeProfile,
} from '../data/profile.js'
import { myReviewsQueryKey } from '../data/reviews.js'
import { useLiveBackend } from '../lib/env.js'
import SubHeader from '../components/SubHeader.jsx'
import './MyReviews.css'

function getSnapshot() {
  return getMyReviews()
}

function Stars({ value }) {
  return (
    <span className="mr-stars" aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <span key={index} className={index < value ? 'on' : undefined}>
          <StarIcon />
        </span>
      ))}
    </span>
  )
}

function editPath(review) {
  if (review.type === 'store') return `/orders/store/${review.targetId}/reviews`
  if (review.type === 'place') return `/places/${review.targetId}/reviews`
  if (review.type === 'kennel') return `/market/kennels/${review.targetId}/reviews`
  return `/services/${review.targetId}/reviews`
}

function MyReviews() {
  const navigate = useNavigate()
  const live = useLiveBackend()
  const mockReviews = useSyncExternalStore(subscribeProfile, getSnapshot, getSnapshot)
  const myQuery = useQuery({
    queryKey: myReviewsQueryKey,
    queryFn: () => fetchMyReviews(),
    enabled: live,
  })
  const reviews = live ? myQuery.data || [] : mockReviews
  const [deleteTarget, setDeleteTarget] = useState(null)

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function confirmDelete() {
    if (!deleteTarget) return
    deleteMyReview(deleteTarget.id)
    setDeleteTarget(null)
  }

  return (
    <div className="mr-page">
      <SubHeader
        title="Reviews I wrote"
        onBack={goBack}
      />

      {reviews.length ? (
        <div className="mr-list">
          {reviews.map((review) => (
            <article key={review.id} className="card mr-card">
              <header className="mr-head">
                <img src={review.businessPhoto} alt="" />
                <div>
                  <strong>
                    {review.businessName}
                    {review.verified ? (
                      <span className="mr-verified" aria-label="Verified">
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </strong>
                  <Stars value={review.rating} />
                </div>
                <span className="caption">{review.date}</span>
              </header>
              {review.text ? <p>{review.text}</p> : null}
              {review.photos?.length ? (
                <div className="mr-photos">
                  {review.photos.map((src) => (
                    <img key={src} src={src} alt="" />
                  ))}
                </div>
              ) : null}
              <div className="mr-actions">
                <Link
                  to={editPath(review)}
                  state={{ editReview: review }}
                  className="btn btn-sm btn-ghost"
                >
                  Edit
                </Link>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost mr-delete"
                  onClick={() => setDeleteTarget(review)}
                >
                  <TrashIcon />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mr-empty card">
          <p>No reviews yet</p>
          <p className="caption">Rate a vet or store after your next visit.</p>
          <Link to="/services" className="btn btn-sm btn-primary">
            Browse services
          </Link>
        </div>
      )}

      <BottomSheet
        open={Boolean(deleteTarget)}
        title="Delete review?"
        onClose={() => setDeleteTarget(null)}
      >
        <p className="caption mr-delete-copy">
          {deleteTarget
            ? `Remove your review for ${deleteTarget.businessName}? This can’t be undone.`
            : null}
        </p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmDelete}>
            Delete
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default MyReviews
