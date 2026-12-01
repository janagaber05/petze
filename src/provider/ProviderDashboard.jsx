import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useSyncExternalStore } from 'react'
import { ArrowRightIcon, StarIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  fetchDashboardKpis,
  fetchProviderReviews,
  getDashboardKpis,
  getProviderPanelRevision,
  getProviderReviews,
  providerDashboardQueryKey,
  providerReviewsQueryKey,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import ProviderContactChart from './ProviderContactChart.jsx'
import ProviderSkeleton from './ProviderSkeleton.jsx'
import './ProviderPanel.css'

function greetingDisplayName(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return 'there'
  const titleRe = /^(dr\.?|prof\.?|mr\.?|mrs\.?|ms\.?|د\.?|أ\.?)$/i
  if (parts.length >= 2 && titleRe.test(parts[0])) {
    return `${parts[0]} ${parts[1]}`
  }
  return parts.join(' ')
}

function Change({ value }) {
  if (value == null) return null
  const sign = value > 0 ? '+' : ''
  return (
    <span className="muted">
      {sign}
      {value}%
    </span>
  )
}

function ProviderDashboard() {
  const { provider, session, providerType } = useOutletContext()
  const { t } = useLocale()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const [booting, setBooting] = useState(true)
  const [range, setRange] = useState(7)

  useQuery({
    queryKey: providerDashboardQueryKey(provider?.id, range),
    queryFn: () => fetchDashboardKpis(provider.id, range),
    enabled: live && Boolean(provider?.id),
  })
  useQuery({
    queryKey: providerReviewsQueryKey(provider?.id),
    queryFn: () => fetchProviderReviews(provider.id),
    enabled: live && Boolean(provider?.id),
  })

  useEffect(() => {
    setBooting(true)
    const id = window.setTimeout(() => setBooting(false), 280)
    return () => window.clearTimeout(id)
  }, [provider?.id])

  if (!provider) {
    return (
      <div className="pp-empty card">
        <p>{t('provider.empty.noBranch')}</p>
      </div>
    )
  }

  if (booting) return <ProviderSkeleton cards={5} rows={6} />

  const kpis = getDashboardKpis(provider.id, range)
  const reviews = getProviderReviews(provider.id).slice(0, 3)
  const showViews = kpis.viewsTracked !== false && kpis.views != null
  const showContacts = kpis.contactsTracked !== false && kpis.calls != null

  return (
    <div className="pp-page">
      <header className="pp-toolbar">
        <div>
          <h2>{t('provider.dash.greeting', { name: greetingDisplayName(session.name) })}</h2>
          <p className="muted">{provider.name}</p>
        </div>
        <div className="pp-toolbar">
          <div className="pp-tabs" role="tablist" aria-label={t('provider.dash.range')}>
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                className={range === d ? 'on' : undefined}
                onClick={() => setRange(d)}
              >
                {t('provider.dash.rangeDays', { n: d })}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="pp-kpis" aria-label={t('provider.dash.kpis')}>
        {showViews ? (
          <article className="card">
            <span className="label">{t('provider.dash.views')}</span>
            <strong>{kpis.views}</strong>
            <Change value={kpis.changes?.views} />
          </article>
        ) : null}
        {showContacts ? (
          <>
            <article className="card">
              <span className="label">{t('provider.dash.calls')}</span>
              <strong>{kpis.calls}</strong>
              <Change value={kpis.changes?.calls} />
            </article>
            <article className="card">
              <span className="label">{t('provider.dash.whatsapp')}</span>
              <strong>{kpis.whatsapp}</strong>
              <Change value={kpis.changes?.whatsapp} />
            </article>
            <article className="card">
              <span className="label">{t('provider.dash.directions')}</span>
              <strong>{kpis.directions}</strong>
              <Change value={kpis.changes?.directions} />
            </article>
          </>
        ) : null}
        <article className="card">
          <span className="label">{t('provider.dash.rating')}</span>
          <strong>
            {kpis.rating} <StarIcon size={14} />
          </strong>
        </article>
      </section>

      {providerType === 'vet' && kpis.sosViews != null ? (
        <article className="card pp-stat">
          <span className="label">{t('provider.dash.sosViews')}</span>
          <strong>{kpis.sosViews}</strong>
          <Change value={kpis.changes?.sosViews} />
        </article>
      ) : null}

      {providerType === 'shelter' ? (
        <section className="pp-kpis">
          <article className="card">
            <span className="label">{t('provider.dash.petsListed')}</span>
            <strong>{kpis.petsListed}</strong>
          </article>
          <article className="card">
            <span className="label">{t('provider.dash.applications')}</span>
            <strong>{kpis.applications}</strong>
          </article>
          <article className="card">
            <span className="label">{t('provider.dash.adopted')}</span>
            <strong>{kpis.adopted}</strong>
          </article>
        </section>
      ) : null}

      <div className="pp-grid">
        <section className="card pp-panel">
          <h3>{t('provider.dash.contactChart')}</h3>
          <ProviderContactChart series={kpis.contactSeries} t={t} />
        </section>
        <section className="card pp-panel">
          <h3>{t('provider.dash.completeness')}</h3>
          <p>
            <strong>{kpis.completeness}%</strong>
          </p>
          <div className="pp-meter" aria-hidden="true">
            <span style={{ width: `${kpis.completeness}%` }} />
          </div>
          <ul className="pp-tips">
            {kpis.tips.map((tip) => (
              <li key={tip.id}>
                <Link to={tip.to} className="pp-tip-link">
                  <span>{t(tip.tipKey)}</span>
                  <ArrowRightIcon />
                </Link>
              </li>
            ))}
          </ul>
          {kpis.tips.length === 0 ? (
            <p className="muted">{t('provider.dash.completeDone')}</p>
          ) : null}
          <Link to="/provider/profile" className="btn btn-sm btn-secondary">
            {t('provider.dash.editProfile')}
          </Link>
        </section>
        <section className="card pp-panel">
          <h3>{t('provider.dash.recentReviews')}</h3>
          {reviews.length === 0 ? (
            <div className="pp-empty">
              <p className="muted">{t('provider.empty.reviews')}</p>
            </div>
          ) : (
            <ul className="pp-tips">
              {reviews.map((r) => (
                <li key={r.id}>
                  <strong>
                    {r.author} · {r.rating}★
                  </strong>{' '}
                  {r.text}
                </li>
              ))}
            </ul>
          )}
          <Link to="/provider/reviews" className="text-link">
            {t('provider.dash.viewReviews')}
          </Link>
        </section>
      </div>
    </div>
  )
}

export default ProviderDashboard
