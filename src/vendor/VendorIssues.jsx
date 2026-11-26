import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getOpenIssueCount,
  getOrderIssue,
  getOrderIssues,
  getOrderIssuesRevision,
  resolveOrderIssue,
  setIssueInReview,
  subscribeOrderIssues,
} from '../data/orderIssues.js'
import OrderNumber from './OrderNumber.jsx'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorIssues.css'

const FILTERS = ['open', 'all', 'new', 'in_review', 'resolved', 'refunded']

function VendorIssues() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const revision = useSyncExternalStore(
    subscribeOrderIssues,
    getOrderIssuesRevision,
    getOrderIssuesRevision,
  )
  const [filter, setFilter] = useState('open')
  const [activeId, setActiveId] = useState(null)

  const issues = useMemo(() => {
    if (!store) return []
    if (filter === 'open') return getOrderIssues(store.id, { status: 'open' })
    if (filter === 'all') return getOrderIssues(store.id)
    return getOrderIssues(store.id, { status: filter })
  }, [store?.id, filter, revision])

  const active = activeId ? getOrderIssue(activeId) : issues[0] || null
  const openCount = store ? getOpenIssueCount(store.id) : 0

  if (!store) return null

  function act(action) {
    if (!active) return
    if (action === 'review') {
      setIssueInReview(active.id)
      showToast(t('vendor.issues.toastReview'))
      return
    }
    if (action === 'resolve') {
      resolveOrderIssue(active.id)
      showToast(t('vendor.issues.toastResolved'))
      return
    }
    if (action === 'refund') {
      resolveOrderIssue(active.id, { refund: true })
      showToast(t('vendor.issues.toastRefunded'))
      return
    }
    if (action === 'replace') {
      setIssueInReview(active.id)
      showToast(t('vendor.issues.toastReplace'))
      return
    }
    if (action === 'message') {
      showToast(t('vendor.issues.toastMessage'))
    }
  }

  return (
    <div className="vi-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.issues') }]} />
      <header className="vi-head">
        <div>
          <h2>{t('vendor.issues.title')}</h2>
          <p className="muted">{t('vendor.issues.subtitle', { count: openCount })}</p>
        </div>
      </header>

      <div className="vi-filters" role="tablist">
        {FILTERS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={filter === id ? 'on' : undefined}
            onClick={() => setFilter(id)}
          >
            {t(`vendor.issues.filter.${id}`)}
          </button>
        ))}
      </div>

      <div className="vi-shell">
        <ul className="vi-list card">
          {issues.length === 0 ? (
            <li className="vi-empty muted">{t('vendor.issues.empty')}</li>
          ) : (
            issues.map((issue) => (
              <li key={issue.id}>
                <button
                  type="button"
                  className={active?.id === issue.id ? 'on' : undefined}
                  onClick={() => setActiveId(issue.id)}
                >
                  <span className="vi-list-top">
                    <OrderNumber number={issue.orderNumber} />
                    <em className={`vi-status tone-${issue.status}`}>
                      {t(`vendor.issues.status.${issue.status}`)}
                    </em>
                  </span>
                  <strong>
                    <bdi>{issue.customer}</bdi>
                  </strong>
                  <span className="muted">{t(`vendor.issues.type.${issue.type}`)}</span>
                </button>
              </li>
            ))
          )}
        </ul>

        {active ? (
          <article className="vi-detail card">
            <header>
              <div>
                <h3>
                  <OrderNumber number={active.orderNumber} />
                </h3>
                <p className="muted">
                  <bdi>{active.customer}</bdi> · {active.createdAt}
                </p>
              </div>
              <em className={`vi-status tone-${active.status}`}>
                {t(`vendor.issues.status.${active.status}`)}
              </em>
            </header>

            <dl className="vi-meta">
              <div>
                <dt>{t('vendor.issues.fields.type')}</dt>
                <dd>{t(`vendor.issues.type.${active.type}`)}</dd>
              </div>
              <div>
                <dt>{t('vendor.issues.fields.want')}</dt>
                <dd>{active.want || '—'}</dd>
              </div>
              <div>
                <dt>{t('vendor.issues.fields.reference')}</dt>
                <dd>{active.reference}</dd>
              </div>
            </dl>

            {active.note ? (
              <section>
                <h4>{t('vendor.issues.fields.note')}</h4>
                <p>{active.note}</p>
              </section>
            ) : null}

            {active.photos?.length ? (
              <section>
                <h4>{t('vendor.issues.fields.photos')}</h4>
                <div className="vi-photos">
                  {active.photos.map((src) => (
                    <img key={src} src={src} alt="" />
                  ))}
                </div>
              </section>
            ) : null}

            <div className="vi-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => act('refund')}>
                {t('vendor.issues.actions.refund')}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => act('replace')}>
                {t('vendor.issues.actions.replace')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('message')}>
                {t('vendor.issues.actions.message')}
              </button>
              {active.status === 'new' ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('review')}>
                  {t('vendor.issues.actions.review')}
                </button>
              ) : null}
              {active.status === 'new' || active.status === 'in_review' ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => act('resolve')}>
                  {t('vendor.issues.actions.resolve')}
                </button>
              ) : null}
              {active.orderId ? (
                <Link to={`/orders/${active.orderId}`} className="text-link">
                  {t('vendor.issues.viewOrder')}
                </Link>
              ) : null}
            </div>
          </article>
        ) : (
          <div className="vi-detail card vi-empty muted">{t('vendor.issues.pick')}</div>
        )}
      </div>
    </div>
  )
}

export default VendorIssues
