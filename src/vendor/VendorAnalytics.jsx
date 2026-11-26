import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import SmoothAreaChart from '../components/SmoothAreaChart.jsx'
import { StarIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { analyticsToCsv, getVendorAnalytics } from '../data/vendorAnalytics.js'
import { getPharmacyAnalyticsExtras } from '../data/vendorPharmacy.js'
import { resolveVendorType } from '../data/vendorTypes.js'
import { formatArea } from '../utils/areas.js'
import { menuCategoryLabel } from '../utils/i18nLabels.js'
import { formatChartWeekday } from '../utils/localeFormat.js'
import { formatMoney } from '../utils/money.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import '../components/SmoothAreaChart.css'
import './VendorAnalytics.css'

const RANGES = ['today', '7d', '30d', 'month', 'custom']

function ChangePill({ value, invert = false }) {
  const { t } = useLocale()
  if (value === 0) return <span className="vendor-change flat">{t('vendor.dash.noChange')}</span>
  const up = invert ? value < 0 : value > 0
  const cls = up ? 'up' : 'down'
  const sign = value > 0 ? '+' : ''
  return (
    <span className={`vendor-change ${cls}`}>
      {sign}
      {value.toFixed(1)}%
    </span>
  )
}

function nearestIndex(points, svgX) {
  let best = 0
  let bestDist = Infinity
  points.forEach((p, i) => {
    const d = Math.abs(p.x - svgX)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  })
  return best
}

function ChartTip({ metric, label, value, xPct, yPct }) {
  return (
    <div
      className="va-tip"
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
      }}
      role="tooltip"
    >
      {metric ? <em className="va-tip-metric">{metric}</em> : null}
      <strong>{label}</strong>
      <span>{value}</span>
    </div>
  )
}

function SmoothSeriesChart({ series, formatValue, metric, t, locale = 'en' }) {
  const mapped = (series || []).map((d) => ({
    label: formatChartWeekday(d.dayKey || d.date || d.day, locale),
    tipLabel: formatChartWeekday(d.dayKey || d.date || d.day, locale, { long: true }),
    value: d.sales,
  }))
  return (
    <SmoothAreaChart
      series={mapped}
      formatValue={formatValue}
      metric={metric}
      totalLabel={t('vendor.analytics.total')}
      avgLabel={t('vendor.analytics.avg')}
      peakLabel={t('vendor.analytics.peak')}
      ariaLabel={metric}
    />
  )
}

function HourBars({ bars, formatValue, metric }) {
  const [active, setActive] = useState(null)
  const width = 640
  const height = 220
  const padX = 20
  const padY = 28
  const max = Math.max(...bars.map((b) => b.count), 1)
  const gap = 2
  const barW = (width - padX * 2 - gap * 23) / 24
  const centers = bars.map((_, i) => ({
    x: padX + i * (barW + gap) + barW / 2,
  }))
  const tip = active != null ? bars[active] : null
  const tipX = tip != null ? centers[active].x : 0
  const tipH = tip != null ? (tip.count / max) * (height - padY * 2) : 0
  const tipY = height - padY - tipH

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * width
    setActive(nearestIndex(centers, svgX))
  }

  return (
    <div
      className="va-chart-inner"
      onMouseMove={onMove}
      onMouseLeave={() => setActive(null)}
    >
      <svg className="va-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        {bars.map((b, i) => {
          const h = Math.max((b.count / max) * (height - padY * 2), b.count ? 2 : 0)
          const x = padX + i * (barW + gap)
          const y = height - padY - Math.max(h, 1)
          return (
            <g key={b.hour}>
              {h > 0 ? (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="3"
                  className={`va-bar${active === i ? ' is-active' : ''}`}
                />
              ) : null}
              {b.hour % 3 === 0 ? (
                <text x={x + barW / 2} y={height - 8} textAnchor="middle" className="va-label">
                  {b.hour}
                </text>
              ) : null}
            </g>
          )
        })}
      </svg>
      {tip ? (
        <ChartTip
          metric={metric}
          label={`${String(tip.hour).padStart(2, '0')}:00`}
          value={formatValue ? formatValue(tip.count) : tip.count}
          xPct={(tipX / width) * 100}
          yPct={(Math.max(tipY, padY) / height) * 100}
        />
      ) : null}
    </div>
  )
}

function HBars({ items, labelKey, valueKey, formatValue, tOr, metric }) {
  const [active, setActive] = useState(null)
  const max = Math.max(...items.map((i) => i[valueKey]), 1)
  return (
    <ul className="va-hbars">
      {items.map((item, i) => {
        const label = tOr ? tOr(item) : item[labelKey]
        const value = formatValue(item[valueKey])
        return (
          <li
            key={item.id || item[labelKey]}
            className={active === i ? 'is-active' : undefined}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
          >
            <span>{label}</span>
            <div className="va-hbar-track">
              <div style={{ width: `${(item[valueKey] / max) * 100}%` }} />
            </div>
            <em>{value}</em>
            {active === i ? (
              <div className="va-tip va-tip-inline" role="tooltip">
                {metric ? <em className="va-tip-metric">{metric}</em> : null}
                <strong>{label}</strong>
                <span>{value}</span>
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function VendorAnalytics() {
  const { store } = useOutletContext()
  const { t, tOr, locale } = useLocale()
  const [range, setRange] = useState('7d')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const data = useMemo(
    () =>
      store
        ? getVendorAnalytics(store.id, range, { from: customFrom, to: customTo }, locale)
        : null,
    [store, range, customFrom, customTo, locale],
  )

  if (!store || !data) return null

  const vendorType = resolveVendorType(store)
  const pharmacyXtra =
    vendorType === 'pharmacy' ? getPharmacyAnalyticsExtras(store.id) : null

  function exportCsv() {
    const csv = analyticsToCsv(data, locale)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `petze-analytics-${store.id}-${range}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const ratingMax = Math.max(...data.ratings.map((r) => r.count), 1)

  return (
    <div className="va-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.analytics') }]} />
      <header className="va-toolbar">
        <div className="va-ranges" role="tablist">
          {RANGES.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              className={range === id ? 'on' : undefined}
              onClick={() => setRange(id)}
            >
              {t(`vendor.analytics.range.${id}`)}
            </button>
          ))}
        </div>
        {range === 'custom' ? (
          <div className="va-custom">
            <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            <span>—</span>
            <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
          </div>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={exportCsv}>
          {t('vendor.analytics.export')}
        </button>
      </header>

      <section className="va-kpis">
        <article className="card">
          <span className="label">{t('vendor.analytics.kpi.revenue')}</span>
          <strong>{formatMoney(data.kpis.revenue.value, locale)}</strong>
          <ChangePill value={data.kpis.revenue.change} />
        </article>
        <article className="card">
          <span className="label">{t('vendor.analytics.kpi.orders')}</span>
          <strong>{data.kpis.orders.value}</strong>
          <ChangePill value={data.kpis.orders.change} />
        </article>
        <article className="card">
          <span className="label">{t('vendor.analytics.kpi.aov')}</span>
          <strong>{formatMoney(data.kpis.aov.value, locale)}</strong>
          <ChangePill value={data.kpis.aov.change} />
        </article>
        <article className="card">
          <span className="label">{t('vendor.analytics.kpi.customers')}</span>
          <strong>
            {data.kpis.newCustomers.value}% / {data.kpis.returning.value}%
          </strong>
          <span className="muted va-sub">
            {t('vendor.analytics.kpi.new')} / {t('vendor.analytics.kpi.returning')}
          </span>
        </article>
        <article className="card">
          <span className="label">{t('vendor.analytics.kpi.cancel')}</span>
          <strong>{data.kpis.cancelRate.value.toFixed(1)}%</strong>
          <ChangePill value={data.kpis.cancelRate.change} invert />
        </article>
        <article className="card">
          <span className="label">{t('vendor.analytics.kpi.rating')}</span>
          <strong>
            {data.kpis.rating.value.toFixed(1)} <StarIcon />
          </strong>
          <ChangePill value={data.kpis.rating.change} />
        </article>
      </section>

      <div className="va-grid">
        <section className="card va-panel">
          <h3>{t('vendor.analytics.revenueChart')}</h3>
          <div className="va-chart-wrap va-chart-wrap-tall">
            <SmoothSeriesChart
              series={data.revenueSeries}
              metric={t('vendor.analytics.kpi.revenue')}
              formatValue={(v) => formatMoney(v, locale)}
              t={t}
              locale={locale}
            />
          </div>
        </section>
        <section className="card va-panel">
          <h3>{t('vendor.analytics.ordersChart')}</h3>
          <div className="va-chart-wrap">
            <HourBars
              bars={data.hourBars}
              metric={t('vendor.analytics.kpi.orders')}
              formatValue={(v) => String(v)}
            />
          </div>
        </section>

        <section className="card va-panel">
          <h3>{t('vendor.analytics.prepTrend')}</h3>
          <div className="va-chart-wrap va-chart-wrap-tall">
            <SmoothSeriesChart
              metric={t('vendor.analytics.prepTrend')}
              series={(data.prepTrend || []).map((d) => ({
                ...d,
                sales: d.prepMin,
              }))}
              formatValue={(v) => `${v} ${t('vendor.dash.min')}`}
              t={t}
              locale={locale}
            />
          </div>
        </section>

        <section className="card va-panel">
          <h3>{t('vendor.analytics.topProducts')}</h3>
          <table className="va-table">
            <thead>
              <tr>
                <th>{t('vendor.analytics.col.product')}</th>
                <th>{t('vendor.analytics.col.sold')}</th>
                <th>{t('vendor.analytics.col.revenue')}</th>
                <th>{t('vendor.analytics.col.share')}</th>
              </tr>
            </thead>
            <tbody>
              {data.topProducts.map((p) => (
                <tr key={p.id}>
                  <td>{locale === 'ar' && p.nameAr ? p.nameAr : p.name}</td>
                  <td>{p.sold}</td>
                  <td>{formatMoney(p.revenue, locale)}</td>
                  <td>{p.share}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card va-panel">
          <h3>{t('vendor.analytics.byCategory')}</h3>
          <HBars
            items={data.byCategory}
            labelKey="label"
            valueKey="sales"
            metric={t('vendor.analytics.byCategory')}
            formatValue={(v) => formatMoney(v, locale)}
            tOr={(item) => menuCategoryLabel(item, { tOr, vendorType, locale })}
          />
        </section>

        <section className="card va-panel">
          <h3>{t('vendor.analytics.byArea')}</h3>
          <HBars
            items={data.byArea}
            labelKey="id"
            valueKey="sales"
            metric={t('vendor.analytics.byArea')}
            formatValue={(v) => formatMoney(v, locale)}
            tOr={(item) => formatArea(item.id, locale, tOr)}
          />
        </section>

        <section className="card va-panel">
          <h3>{t('vendor.analytics.ratings')}</h3>
          <ul className="va-ratings">
            {data.ratings.map((r) => (
              <li key={r.stars} className="va-rating-row" title={`${r.stars}★ · ${r.count}`}>
                <span>
                  {r.stars}★
                </span>
                <div className="va-hbar-track">
                  <div style={{ width: `${(r.count / ratingMax) * 100}%` }} />
                </div>
                <em>{r.count}</em>
                <div className="va-tip va-tip-inline" role="tooltip">
                  <em className="va-tip-metric">{t('vendor.analytics.ratings')}</em>
                  <strong>{r.stars}★</strong>
                  <span>{r.count}</span>
                </div>
              </li>
            ))}
          </ul>
          <h4>{t('vendor.analytics.latestReviews')}</h4>
          <ul className="va-reviews">
            {data.latestReviews.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>
                    <bdi>{r.author}</bdi>
                  </strong>
                  <span>
                    <StarIcon /> {r.rating}
                  </span>
                </div>
                <p>{r.text}</p>
                <em className="muted">{t(`vendor.analytics.ago.${r.agoKey}`)}</em>
              </li>
            ))}
          </ul>
        </section>

        {pharmacyXtra ? (
          <>
            <section className="card va-panel">
              <h3>{t('vendor.pharmacy.analytics.rx')}</h3>
              <div className="va-kpis" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <article className="card">
                  <span className="label">{t('vendor.pharmacy.analytics.approvalRate')}</span>
                  <strong>{pharmacyXtra.approvalRate}%</strong>
                </article>
                <article className="card">
                  <span className="label">{t('vendor.pharmacy.analytics.avgTime')}</span>
                  <strong>
                    {pharmacyXtra.avgApprovalMin} {t('vendor.dash.min')}
                  </strong>
                </article>
              </div>
              <h4>{t('vendor.pharmacy.analytics.rejectBreakdown')}</h4>
              <HBars
                items={pharmacyXtra.rejectionReasons}
                labelKey="reason"
                valueKey="count"
                metric={t('vendor.pharmacy.analytics.rejectBreakdown')}
                formatValue={(v) => String(v)}
                tOr={(item) => t(`vendor.pharmacy.rejectReason.${item.reason}`)}
              />
            </section>
            <section className="card va-panel">
              <h3>{t('vendor.pharmacy.analytics.topCats')}</h3>
              <HBars
                items={pharmacyXtra.topCategories}
                labelKey="label"
                valueKey="sales"
                metric={t('vendor.pharmacy.analytics.topCats')}
                formatValue={(v) => formatMoney(v, locale)}
                tOr={(item) => menuCategoryLabel(item, { tOr, vendorType: 'pharmacy', locale })}
              />
              <p>
                {t('vendor.pharmacy.analytics.expiryLosses')}:{' '}
                <strong>{formatMoney(pharmacyXtra.expiryLossesEgp, locale)}</strong>
              </p>
            </section>
          </>
        ) : null}
      </div>
    </div>
  )
}

export default VendorAnalytics
