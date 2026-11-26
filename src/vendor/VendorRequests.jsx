import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getOpenKennelRequestCount,
  getVendorKennelRequests,
  getVendorKennelRevision,
  subscribeVendorKennel,
  updateKennelRequestStatus,
} from '../data/vendorKennel.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorRequests.css'

const TABS = ['all', 'adoption', 'swap']

function VendorRequests() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const revision = useSyncExternalStore(
    subscribeVendorKennel,
    getVendorKennelRevision,
    getVendorKennelRevision,
  )
  const [tab, setTab] = useState('all')
  const [activeId, setActiveId] = useState(null)

  const requests = useMemo(() => {
    if (!store) return []
    return getVendorKennelRequests(store.id, tab === 'all' ? {} : { kind: tab })
  }, [store?.id, tab, revision])

  const active = requests.find((r) => r.id === activeId) || requests[0] || null
  const openCount = store ? getOpenKennelRequestCount(store.id) : 0

  if (!store) return null

  function setStatus(status) {
    if (!active) return
    updateKennelRequestStatus(active.id, status)
    showToast(t(`vendor.requests.toast.${status}`))
  }

  return (
    <div className="vrq-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.requests') }]} />
      <header className="vrq-head">
        <div>
          <h2>{t('vendor.requests.title')}</h2>
          <p className="muted">{t('vendor.requests.subtitle', { count: openCount })}</p>
        </div>
      </header>

      <div className="vrq-tabs" role="tablist">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={tab === id ? 'on' : undefined}
            onClick={() => setTab(id)}
          >
            {t(`vendor.requests.tab.${id}`)}
          </button>
        ))}
      </div>

      <div className="vrq-shell">
        <ul className="vrq-list card">
          {requests.length === 0 ? (
            <li className="muted vrq-empty">{t('vendor.requests.empty')}</li>
          ) : (
            requests.map((req) => (
              <li key={req.id}>
                <button
                  type="button"
                  className={active?.id === req.id ? 'on' : undefined}
                  onClick={() => setActiveId(req.id)}
                >
                  <img src={req.avatar} alt="" />
                  <span>
                    <strong>
                      <bdi>{req.applicant}</bdi>
                    </strong>
                    <span className="muted">
                      {t(`vendor.requests.kind.${req.kind}`)} · {req.listingTitle}
                    </span>
                  </span>
                  <em className={`vrq-status tone-${req.status}`}>
                    {t(`vendor.requests.status.${req.status}`)}
                  </em>
                </button>
              </li>
            ))
          )}
        </ul>

        {active ? (
          <article className="vrq-detail card">
            <header>
              <div>
                <h3>
                  <bdi>{active.applicant}</bdi>
                </h3>
                <p className="muted">
                  {t(`vendor.requests.kind.${active.kind}`)} · {active.createdAt}
                </p>
              </div>
              <em className={`vrq-status tone-${active.status}`}>
                {t(`vendor.requests.status.${active.status}`)}
              </em>
            </header>

            <p>
              <strong>{t('vendor.requests.listing')}</strong> {active.listingTitle}
            </p>

            {active.kind === 'adoption' && active.answers ? (
              <section className="vrq-answers">
                <h4>{t('vendor.requests.answers')}</h4>
                <dl>
                  <div>
                    <dt>{t('vendor.requests.fields.homeType')}</dt>
                    <dd>{active.answers.homeType}</dd>
                  </div>
                  <div>
                    <dt>{t('vendor.requests.fields.experience')}</dt>
                    <dd>{active.answers.experience}</dd>
                  </div>
                  <div>
                    <dt>{t('vendor.requests.fields.message')}</dt>
                    <dd>{active.answers.message}</dd>
                  </div>
                </dl>
              </section>
            ) : null}

            {active.kind === 'swap' && active.offeredListing ? (
              <section className="vrq-swap card">
                <h4>{t('vendor.requests.offeredListing')}</h4>
                <div className="vrq-swap-row">
                  <img src={active.offeredListing.photo} alt="" />
                  <div>
                    <strong>{active.offeredListing.title}</strong>
                    <p className="muted">
                      {active.offeredListing.breed} · {active.offeredListing.age}
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            <div className="vrq-actions">
              {active.kind === 'adoption' ? (
                <>
                  {active.status === 'new' ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setStatus('contacted')}
                    >
                      {t('vendor.requests.actions.contact')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setStatus('approved')}
                  >
                    {t('vendor.requests.actions.approve')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setStatus('declined')}
                  >
                    {t('vendor.requests.actions.decline')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setStatus('approved')}
                  >
                    {t('vendor.requests.actions.accept')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setStatus('declined')}
                  >
                    {t('vendor.requests.actions.decline')}
                  </button>
                </>
              )}
            </div>
          </article>
        ) : (
          <div className="vrq-detail card muted">{t('vendor.requests.pick')}</div>
        )}
      </div>
    </div>
  )
}

export default VendorRequests
