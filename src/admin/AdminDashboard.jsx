import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import SmoothAreaChart from '../components/SmoothAreaChart.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAdminApprovalsRevision,
  subscribeAdminApprovals,
} from '../data/adminApprovals.js'
import { getAdminContentRevision, subscribeAdminContent } from '../data/adminContent.js'
import { getAdminReportsRevision, subscribeAdminReports } from '../data/adminReports.js'
import { getOrderIssuesRevision, subscribeOrderIssues } from '../data/orderIssues.js'
import {
  getAdminModerationRevision,
  subscribeAdminModeration,
} from '../data/adminModeration.js'
import {
  getAdminUsersRevision,
  subscribeAdminUsers,
} from '../data/adminUsers.js'
import {
  getAdminAttentionQueues,
  getAdminDashboardCharts,
  getAdminDashboardKpis,
  getAdminTopCategories,
  getAdminTopStores,
} from '../data/adminDashboard.js'
import { formatMoney } from '../utils/money.js'
import { formatCount } from '../utils/localeFormat.js'
import './AdminPanel.css'

const sum = (obj) => Object.values(obj || {}).reduce((s, n) => s + n, 0)

function AdminDashboard() {
  const { t, tOr, locale } = useLocale()
  const [range, setRange] = useState(7)
  const [metric, setMetric] = useState('orders')

  const apRev = useSyncExternalStore(
    subscribeAdminApprovals,
    getAdminApprovalsRevision,
    getAdminApprovalsRevision,
  )
  const modRev = useSyncExternalStore(
    subscribeAdminModeration,
    getAdminModerationRevision,
    getAdminModerationRevision,
  )
  const usrRev = useSyncExternalStore(
    subscribeAdminUsers,
    getAdminUsersRevision,
    getAdminUsersRevision,
  )
  const contentRev = useSyncExternalStore(
    subscribeAdminContent,
    getAdminContentRevision,
    getAdminContentRevision,
  )
  const reportsRev = useSyncExternalStore(
    subscribeAdminReports,
    getAdminReportsRevision,
    getAdminReportsRevision,
  )
  const issuesRev = useSyncExternalStore(
    subscribeOrderIssues,
    getOrderIssuesRevision,
    getOrderIssuesRevision,
  )

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kpis = useMemo(() => getAdminDashboardKpis(), [apRev, modRev, usrRev])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const queues = useMemo(() => getAdminAttentionQueues(), [apRev, modRev, usrRev, contentRev, reportsRev, issuesRev])
  const charts = useMemo(() => getAdminDashboardCharts(range, locale), [range, locale])
  const topStores = useMemo(() => getAdminTopStores(), [])
  const topCategories = useMemo(() => getAdminTopCategories(), [])

  const cards = [
    { key: 'users', label: 'Users', value: formatCount(kpis.users, locale) },
    { key: 'vendors', label: 'Active vendors', value: sum(kpis.activeVendors) },
    { key: 'providers', label: 'Active providers', value: sum(kpis.activeProviders) },
    { key: 'orders', label: 'Orders today', value: kpis.ordersToday },
    { key: 'gmv', label: 'GMV today', value: formatMoney(kpis.gmvToday, locale) },
    { key: 'pending', label: 'Pending approvals', value: kpis.pendingApprovals },
    { key: 'issues', label: 'Open issues', value: kpis.openIssues },
    { key: 'sos', label: 'SOS vets available', value: kpis.sosVetsAvailable },
    { key: 'docs', label: 'Expiring documents', value: kpis.expiringDocs },
  ]

  const metricSeries = metric === 'gmv' ? charts.gmv : charts.orders
  const metricFormat = metric === 'gmv' ? (n) => formatMoney(n, locale) : (n) => String(n)

  return (
    <div className="admin-page">
      <div className="admin-page-head admin-page-head-start">
        <h2 className="admin-page-title">{t('admin.dash.title')}</h2>
        <div className="admin-range" role="group" aria-label={tOr('admin.dash.range', 'Range')}>
          {[7, 30].map((r) => (
            <button
              key={r}
              type="button"
              className={range === r ? 'on' : undefined}
              onClick={() => setRange(r)}
            >
              {tOr(`admin.dash.range${r}`, `${r} days`)}
            </button>
          ))}
        </div>
      </div>

      <section className="admin-kpis">
        {cards.map((c) => (
          <div key={c.key} className="admin-kpi">
            <span>{tOr(`admin.dash.kpi.${c.key}`, c.label)}</span>
            <strong>{c.value}</strong>
          </div>
        ))}
      </section>

      <section className="admin-grid-2">
        <div className="admin-card">
          <div className="admin-page-head admin-page-head-start">
            <h2>{tOr('admin.dash.ordersGmv', 'Orders & GMV')}</h2>
            <div className="admin-tabs">
              {['orders', 'gmv'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={metric === m ? 'on' : undefined}
                  onClick={() => setMetric(m)}
                >
                  {tOr(`admin.dash.metric.${m}`, m === 'gmv' ? 'GMV' : 'Orders')}
                </button>
              ))}
            </div>
          </div>
          <SmoothAreaChart
            series={metricSeries}
            formatValue={metricFormat}
            metric={tOr(`admin.dash.metric.${metric}`, metric === 'gmv' ? 'GMV' : 'Orders')}
            totalLabel={tOr('admin.common.total', 'Total')}
            avgLabel={tOr('admin.common.average', 'Average')}
            peakLabel={tOr('admin.common.peak', 'Peak')}
          />
        </div>
        <div className="admin-card">
          <h2>{tOr('admin.dash.attention', 'Needs attention')}</h2>
          <ul className="admin-attn-list">
            {queues.map((q) => (
              <li key={q.id}>
                <Link to={q.to}>
                  <span>{tOr(q.labelKey, q.id)}</span>
                  <em>{q.count}</em>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="admin-grid-2">
        <div className="admin-card">
          <h2>{tOr('admin.dash.signups', 'New signups')}</h2>
          <SmoothAreaChart
            series={charts.signups}
            metric={tOr('admin.dash.signups', 'New signups')}
            totalLabel={tOr('admin.common.total', 'Total')}
            avgLabel={tOr('admin.common.average', 'Average')}
            peakLabel={tOr('admin.common.peak', 'Peak')}
          />
        </div>
        <div className="admin-card">
          <h2>{tOr('admin.dash.topStores', 'Top stores')}</h2>
          <ul className="admin-top-list">
            {topStores.map((s) => (
              <li key={s.id}>
                <Link className="text-link" to={`/admin/vendors?id=${s.id}`}>
                  {s.name}
                </Link>
                <strong>{formatMoney(s.gmv, locale)}</strong>
              </li>
            ))}
          </ul>
          <h2 style={{ marginBlockStart: 16 }}>{tOr('admin.dash.topCategories', 'Top categories')}</h2>
          <ul className="admin-top-list">
            {topCategories.map((c) => (
              <li key={c.id}>
                <span>{tOr(`admin.dash.cat.${c.id}`, c.label)}</span>
                <strong>{c.share}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}

export default AdminDashboard
