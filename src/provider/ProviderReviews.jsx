import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { StarIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { canProviderAct } from '../data/providerTypes.js'
import {
  deleteProviderReviewReply,
  fetchProviderReviews,
  getProviderPanelRevision,
  getProviderReviews,
  providerReviewsQueryKey,
  replyProviderReview,
  reportProviderReview,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

function ProviderReviews() {
  const { provider, verification } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useQuery({
    queryKey: providerReviewsQueryKey(provider?.id),
    queryFn: () => fetchProviderReviews(provider.id),
    enabled: live && Boolean(provider?.id),
  })
  const [replyFor, setReplyFor] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('newest')

  const reviews = provider ? getProviderReviews(provider.id) : []
  const avg =
    reviews.length === 0
      ? 0
      : Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
  const breakdown = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => r.rating === star).length,
  }))

  const filtered = useMemo(() => {
    let list = [...reviews]
    if (filter === 'needs') list = list.filter((r) => !r.reply)
    else if (filter === 'photos') list = list.filter((r) => r.photos?.length)
    else if (['5', '4', '3', '2', '1'].includes(filter)) {
      list = list.filter((r) => r.rating === Number(filter))
    }
    if (sort === 'lowest') list.sort((a, b) => a.rating - b.rating || b.date.localeCompare(a.date))
    else list.sort((a, b) => b.date.localeCompare(a.date) || b.rating - a.rating)
    return list
  }, [reviews, filter, sort])

  if (!provider) return null

  async function sendReply(id) {
    if (!canProviderAct(verification, 'reply-review')) {
      showToast(t('provider.verify.actionBlocked'))
      return
    }
    if (!replyText.trim()) return
    await replyProviderReview(provider.id, id, replyText.trim())
    setReplyFor(null)
    setReplyText('')
    showToast(t('provider.reviews.toastReply'))
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.reviews') }]} />
      <section className="pp-kpis">
        <article className="card">
          <span className="label">{t('provider.reviews.avg')}</span>
          <strong>
            {avg} <StarIcon size={14} />
          </strong>
        </article>
        <article className="card">
          <span className="label">{t('provider.reviews.count')}</span>
          <strong>{reviews.length}</strong>
        </article>
      </section>

      <section className="card pp-panel">
        <h3>{t('provider.reviews.breakdown')}</h3>
        <ul className="pp-hbars">
          {breakdown.map((row) => (
            <li key={row.star}>
              <span>{row.star}★</span>
              <div className="pp-hbar-track">
                <div
                  style={{
                    width: `${reviews.length ? (row.count / reviews.length) * 100 : 0}%`,
                  }}
                />
              </div>
              <em>{row.count}</em>
            </li>
          ))}
        </ul>
      </section>

      <div className="pp-toolbar">
        <div className="pp-tabs" role="tablist">
          {[
            ['all', t('provider.reviews.filter.all')],
            ['needs', t('provider.reviews.filter.needs')],
            ['5', '5★'],
            ['4', '4★'],
            ['3', '3★'],
            ['2', '2★'],
            ['1', '1★'],
            ['photos', t('provider.reviews.filter.photos')],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={filter === id ? 'on' : undefined}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('provider.reviews.sort')}>
          <option value="newest">{t('provider.reviews.sortNewest')}</option>
          <option value="lowest">{t('provider.reviews.sortLowest')}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="pp-empty card">
          <p>{t('provider.empty.reviews')}</p>
        </div>
      ) : (
        <div className="card pp-panel">
          <table className="pp-table">
            <thead>
              <tr>
                <th>{t('provider.reviews.col.author')}</th>
                <th>{t('provider.reviews.col.rating')}</th>
                <th>{t('provider.reviews.col.review')}</th>
                <th>{t('provider.reviews.col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.author}</strong>
                    <div className="muted">{r.date}</div>
                  </td>
                  <td>{r.rating}★</td>
                  <td>
                    <p>{r.text}</p>
                    {r.photos?.length ? (
                      <div className="pp-gallery" style={{ marginTop: 8 }}>
                        {r.photos.map((src) => (
                          <figure key={src}>
                            <img src={src} alt="" />
                          </figure>
                        ))}
                      </div>
                    ) : null}
                    {r.reply ? (
                      <p className="muted">
                        {t('provider.reviews.yourReply')}: {r.reply}
                      </p>
                    ) : null}
                    {replyFor === r.id ? (
                      <div className="pp-stack" style={{ marginBlockStart: 8 }}>
                        <textarea
                          rows={2}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => sendReply(r.id)}
                        >
                          {t('provider.reviews.send')}
                        </button>
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setReplyFor(r.id)
                        setReplyText(r.reply || '')
                      }}
                    >
                      {r.reply ? t('provider.reviews.editReply') : t('provider.reviews.reply')}
                    </button>
                    {r.reply ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => {
                          deleteProviderReviewReply(provider.id, r.id)
                          showToast(t('provider.reviews.toastReplyDeleted'))
                        }}
                      >
                        {t('provider.reviews.deleteReply')}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={r.reported}
                      onClick={() => {
                        reportProviderReview(provider.id, r.id)
                        showToast(t('provider.reviews.toastReport'))
                      }}
                    >
                      {r.reported ? t('provider.reviews.reported') : t('provider.reviews.report')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default ProviderReviews
