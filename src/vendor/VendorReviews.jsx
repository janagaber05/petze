import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { StarIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { submitReport } from '../data/adminReports.js'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  fetchVendorReviews,
  getVendorReviewsSummary,
  getVendorRevision,
  getVendorStoreReviews,
  replyVendorReview,
  subscribeVendor,
  vendorReviewsQueryKey,
} from '../data/vendor.js'
import OrderNumber from './OrderNumber.jsx'
import './VendorReviews.css'

const FILTERS = ['all', 'needsReply', '5', '4', '3', '2', '1', 'photos']

function VendorReviews() {
  const { store } = useOutletContext()
  const { t, tOr } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [filter, setFilter] = useState('all')
  const [drafts, setDrafts] = useState({})

  useQuery({
    queryKey: vendorReviewsQueryKey(store?.id),
    queryFn: () => fetchVendorReviews(store.id),
    enabled: live && Boolean(store?.id),
  })

  const summary = useMemo(() => getVendorReviewsSummary(store?.id), [store?.id, revision, live])
  const reviews = useMemo(() => {
    let list = store ? getVendorStoreReviews(store.id) : []
    if (filter === 'needsReply') list = list.filter((r) => !r.reply)
    else if (filter === 'photos') list = list.filter((r) => r.photos?.length)
    else if (['1', '2', '3', '4', '5'].includes(filter)) {
      list = list.filter((r) => r.rating === Number(filter))
    }
    return list
  }, [store?.id, filter, revision, live])

  if (!store) return null

  const maxBar = Math.max(...summary.bars.map((b) => b.count), 1)

  async function sendReply(id) {
    const text = (drafts[id] || '').trim()
    if (!text) return
    await replyVendorReview(id, text)
    setDrafts((d) => ({ ...d, [id]: '' }))
    showToast(t('vendor.reviews.toastReplied'))
  }

  return (
    <div className="vr-page">
      <section className="vr-summary card">
        <div className="vr-avg">
          <strong>{summary.average.toFixed(1)}</strong>
          <StarIcon />
          <span className="muted">{t('vendor.reviews.total', { count: summary.total })}</span>
        </div>
        <ul className="vr-bars">
          {summary.bars.map((b) => (
            <li key={b.stars}>
              <span>{b.stars}★</span>
              <div className="vr-track">
                <div style={{ width: `${(b.count / maxBar) * 100}%` }} />
              </div>
              <em>{b.count}</em>
            </li>
          ))}
        </ul>
      </section>

      <div className="vr-filters" role="tablist">
        {FILTERS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={filter === id ? 'on' : undefined}
            onClick={() => setFilter(id)}
          >
            {t(`vendor.reviews.filter.${id}`)}
          </button>
        ))}
      </div>

      {reviews.length === 0 ? (
        <div className="vr-empty card">
          <h3>{t('vendor.reviews.emptyTitle')}</h3>
          <p className="muted">{t('vendor.reviews.emptyText')}</p>
        </div>
      ) : (
        <ul className="vr-list">
          {reviews.map((review) => (
            <li key={review.id} className="card vr-card">
              <header>
                <div>
                  <strong>
                    <bdi>{review.author}</bdi>
                    {review.petTag ? (
                      <span className="vr-pet">
                        {t('vendor.orders.forPet', { name: review.petTag })} 🐕
                      </span>
                    ) : null}
                  </strong>
                  <div className="vr-meta">
                    <span className="vr-stars">
                      {Array.from({ length: review.rating }).map((_, i) => (
                        <StarIcon key={i} />
                      ))}
                    </span>
                    <span className="muted">{review.date}</span>
                    <OrderNumber number={review.orderNumber} />
                  </div>
                </div>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    submitReport({
                      targetType: 'review',
                      targetId: review.id,
                      reason: 'Vendor report',
                      note: review.text,
                      reporter: store.name,
                      reporterPhone: store.phone || '',
                      target: {
                        title: `${review.author || review.name || 'Review'} · ${'★'.repeat(review.rating || 0)}`,
                        photo: review.photos?.[0] || '',
                        ownerName: review.author || review.name || '',
                        ownerType: 'Store review',
                        link: `/admin/reviews?id=${review.id}`,
                        area: store.area || '',
                      },
                    })
                    showToast(t('vendor.reviews.toastReported'))
                  }}
                >
                  {t('vendor.reviews.report')}
                </button>
              </header>

              <p>{review.text}</p>

              {review.photos?.length ? (
                <div className="vr-photos">
                  {review.photos.map((src) => (
                    <img key={src} src={src} alt="" />
                  ))}
                </div>
              ) : null}

              {review.tags?.length ? (
                <div className="vr-tags">
                  {review.tags.map((tag) => (
                    <span key={tag}>{tOr(`vendor.reviews.tag.${tag}`, tag)}</span>
                  ))}
                </div>
              ) : null}

              {review.reply ? (
                <div className="vr-reply-done">
                  <span className="label">{t('vendor.reviews.replied')}</span>
                  <p>{review.reply}</p>
                </div>
              ) : (
                <div className="vr-reply-box">
                  <textarea
                    rows={2}
                    value={drafts[review.id] || ''}
                    onChange={(e) =>
                      setDrafts((d) => ({ ...d, [review.id]: e.target.value }))
                    }
                    placeholder={t('vendor.reviews.replyPlaceholder')}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => sendReply(review.id)}
                  >
                    {t('vendor.reviews.reply')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default VendorReviews
