import { useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getProviderAnalytics,
  getProviderPanelRevision,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import { formatArea } from '../utils/areas.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import ProviderContactChart from './ProviderContactChart.jsx'
import './ProviderPanel.css'

function ProviderAnalytics() {
  const { provider } = useOutletContext()
  const { t, locale } = useLocale()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const [range, setRange] = useState(7)
  if (!provider) return null
  const data = getProviderAnalytics(provider.id, range)
  const areaMax = Math.max(...data.areas.map((a) => a.views), 1)

  function exportCsv() {
    const lines = [
      `range_days,${data.rangeDays}`,
      'metric,value,change_pct',
      `views,${data.views},${data.viewsChange}`,
      `calls,${data.contacts.calls},`,
      `whatsapp,${data.contacts.whatsapp},`,
      `directions,${data.contacts.directions},${data.contactsChange}`,
      `sos_views,${data.sosViews},${data.sosChange}`,
      ...data.series.map(
        (s) => `day,${s.dayKey},${s.view},${s.call},${s.whatsapp},${s.directions},${s.sosView}`,
      ),
      ...data.searchTerms.map((s) => `search,${s.term},${s.count}`),
      ...data.areas.map((a) => `area,${a.id},${a.views}`),
    ]
    const blob = new Blob([`${lines.join('\n')}\n`], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `petze-provider-analytics-${provider.id}-${range}d.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.analytics') }]} />
      <div className="pp-toolbar">
        <p className="muted">{t('provider.analytics.sub')}</p>
        <div className="pp-toolbar">
          <div className="pp-tabs" role="tablist">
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
          <button type="button" className="btn btn-secondary" onClick={exportCsv}>
            {t('provider.analytics.export')}
          </button>
        </div>
      </div>

      <section className="pp-kpis">
        <article className="card">
          <span className="label">{t('provider.dash.views')}</span>
          <strong>{data.views}</strong>
          <span className="muted">
            {data.viewsChange > 0 ? '+' : ''}
            {data.viewsChange}%
          </span>
        </article>
        <article className="card">
          <span className="label">{t('provider.dash.calls')}</span>
          <strong>{data.contacts.calls}</strong>
        </article>
        <article className="card">
          <span className="label">{t('provider.dash.whatsapp')}</span>
          <strong>{data.contacts.whatsapp}</strong>
        </article>
        <article className="card">
          <span className="label">{t('provider.dash.directions')}</span>
          <strong>{data.contacts.directions}</strong>
          <span className="muted">
            {data.contactsChange > 0 ? '+' : ''}
            {data.contactsChange}%
          </span>
        </article>
      </section>

      <section className="card pp-panel">
        <h3>{t('provider.analytics.contactChart')}</h3>
        <ProviderContactChart series={data.series} t={t} />
      </section>

      <div className="pp-grid">
        <section className="card pp-panel">
          <h3>{t('provider.analytics.searchTerms')}</h3>
          <ul className="pp-hbars">
            {data.searchTerms.map((s) => (
              <li key={s.term}>
                <span>{s.term}</span>
                <div className="pp-hbar-track">
                  <div
                    style={{
                      width: `${(s.count / Math.max(data.searchTerms[0].count, 1)) * 100}%`,
                    }}
                  />
                </div>
                <em>{s.count}</em>
              </li>
            ))}
          </ul>
        </section>
        <section className="card pp-panel">
          <h3>{t('provider.analytics.areas')}</h3>
          <ul className="pp-hbars">
            {data.areas.map((a) => (
              <li key={a.id}>
                <span>{formatArea(a.id, locale)}</span>
                <div className="pp-hbar-track">
                  <div style={{ width: `${(a.views / areaMax) * 100}%` }} />
                </div>
                <em>{a.views}</em>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

export default ProviderAnalytics
