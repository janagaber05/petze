import { useQuery } from '@tanstack/react-query'
import { Link, useOutletContext } from 'react-router-dom'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLiveBackend } from '../lib/env.js'
import { PharmacyProductThumb } from '../components/PharmacyThumb.jsx'
import SmoothAreaChart from '../components/SmoothAreaChart.jsx'
import { StarIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import VendorSkeleton from './VendorSkeleton.jsx'
import '../components/SmoothAreaChart.css'
import { getOpenIssueCount } from '../data/orderIssues.js'
import { bridgeAcceptVendorOrder, bridgeRejectVendorOrder } from '../data/orderBridge.js'
import {
  fetchVendorKpis,
  fetchVendorOrders,
  getKitchenCapacity,
  getOrderCustomerName,
  getOrderItemCount,
  getOrderTotal,
  getVendorAttention,
  getVendorKpis,
  getVendorNewOrders,
  getVendorNewOrdersCount,
  getVendorOrders,
  getVendorRevision,
  getVendorSalesSummary,
  getVendorTopProducts,
  subscribeVendor,
  vendorKpisQueryKey,
  vendorOrdersQueryKey,
  vendorOrderStatuses,
} from '../data/vendor.js'
import { getOpenKennelRequestCount, getVendorKennelKpis } from '../data/vendorKennel.js'
import {
  getPharmacyDashKpis,
  getPendingPrescriptionCount,
  getVendorPrescriptions,
} from '../data/vendorPharmacy.js'
import { resolveVendorType } from '../data/vendorTypes.js'
import '../data/vendorMenu.js' // registers live low-stock for Needs attention
import { formatChartWeekday } from '../utils/localeFormat.js'
import { formatMoney } from '../utils/money.js'
import OrderNumber from './OrderNumber.jsx'
import './VendorDashboard.css'

function statusMeta(id) {
  return vendorOrderStatuses.find((s) => s.id === id) || vendorOrderStatuses[0]
}

function ChangePill({ value }) {
  const { t } = useLocale()
  if (value === 0) {
    return <span className="vendor-change flat">{t('vendor.dash.noChange')}</span>
  }
  const up = value > 0
  const cls = up ? 'up' : 'down'
  const sign = up ? '+' : ''
  return (
    <span className={`vendor-change ${cls}`}>
      {sign}
      {value.toFixed(1)}%
    </span>
  )
}

function VendorDashboard() {
  const { store, session } = useOutletContext()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [booting, setBooting] = useState(true)

  useQuery({
    queryKey: vendorKpisQueryKey(store?.id),
    queryFn: () => fetchVendorKpis(store.id),
    enabled: live && Boolean(store?.id),
  })
  useQuery({
    queryKey: vendorOrdersQueryKey(store?.id, { tab: 'live' }),
    queryFn: () => fetchVendorOrders(store.id, { tab: 'live' }),
    enabled: live && Boolean(store?.id),
    refetchInterval: live ? 12_000 : false,
  })

  useEffect(() => {
    setBooting(true)
    const id = window.setTimeout(() => setBooting(false), 280)
    return () => window.clearTimeout(id)
  }, [store?.id])

  if (!store) return null
  if (booting) return <VendorSkeleton cards={4} rows={6} />

  const storeId = store.id
  const vendorType = resolveVendorType(store)
  const kpis = getVendorKpis(storeId)
  const kennelKpis = vendorType === 'kennel' ? getVendorKennelKpis(storeId) : null
  const openIssues = vendorType !== 'kennel' ? getOpenIssueCount(storeId) : 0
  const openRequests = vendorType === 'kennel' ? getOpenKennelRequestCount(storeId) : 0
  const rxPending = vendorType === 'pharmacy' ? getPendingPrescriptionCount(storeId) : 0
  const pharmacyKpis = vendorType === 'pharmacy' ? getPharmacyDashKpis(storeId) : null
  const capacity = vendorType === 'kitchen' ? getKitchenCapacity(storeId) : null
  const attention = getVendorAttention(storeId)
  const newOrders = getVendorNewOrders(storeId)
  const newOrdersCount = getVendorNewOrdersCount(storeId)
  const orders = getVendorOrders(storeId, { limit: 5, tab: 'live' })
  const topProducts =
    vendorType === 'pharmacy' && pharmacyKpis
      ? pharmacyKpis.topMeds
      : getVendorTopProducts(storeId)
  const sales = getVendorSalesSummary()
  const rejectedRx =
    vendorType === 'pharmacy'
      ? getVendorPrescriptions(storeId).filter((r) => r.status === 'rejected' || r.status === 'needs_info')
      : []
  const today = new Date().toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const vsWeek = sales.vsLastWeek

  return (
    <div className="vendor-dash">
      <header className="vendor-dash-head">
        <div>
          <h2>{t('vendor.dash.greeting', { name: session.name.split(' ')[0] })}</h2>
          <p className="muted">{today}</p>
        </div>
      </header>

      {vendorType === 'kennel' ? (
        <section className="vendor-kpi-grid" aria-label={t('vendor.dash.kpis')}>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.kennel.active')}</span>
            <strong>{kennelKpis.activeListings}</strong>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.kennel.views')}</span>
            <strong>{kennelKpis.views}</strong>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.kennel.chats')}</span>
            <strong>{kennelKpis.chats}</strong>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.kennel.sold')}</span>
            <strong>{kennelKpis.petsSold}</strong>
          </article>
          <article className="vendor-kpi card">
            <Link to="/vendor/requests" className="vendor-kpi-link">
              <span className="label">{t('vendor.dash.openRequests')}</span>
              <strong>{openRequests}</strong>
            </Link>
          </article>
        </section>
      ) : vendorType === 'pharmacy' && pharmacyKpis ? (
        <section className="vendor-kpi-grid" aria-label={t('vendor.dash.kpis')}>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.ordersToday')}</span>
            <strong>{pharmacyKpis.ordersToday}</strong>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.salesToday')}</span>
            <strong>{formatMoney(pharmacyKpis.revenueToday, locale)}</strong>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.rxPending')}</span>
            <strong>{pharmacyKpis.rxPending}</strong>
          </article>
          <article className="vendor-kpi card">
            <Link to="/vendor/issues" className="vendor-kpi-link">
              <span className="label">{t('vendor.dash.openIssues')}</span>
              <strong>{openIssues}</strong>
            </Link>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.pharmacy.expiring30')}</span>
            <strong>{pharmacyKpis.expiring30}</strong>
          </article>
        </section>
      ) : (
        <section className="vendor-kpi-grid" aria-label={t('vendor.dash.kpis')}>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.salesToday')}</span>
            <strong>{formatMoney(kpis.sales, locale)}</strong>
            <ChangePill value={kpis.salesChange} />
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.ordersToday')}</span>
            <strong>{kpis.orders}</strong>
            <ChangePill value={kpis.ordersChange} />
          </article>
          <article className="vendor-kpi card">
            <Link to="/vendor/issues" className="vendor-kpi-link">
              <span className="label">{t('vendor.dash.openIssues')}</span>
              <strong>{openIssues}</strong>
            </Link>
          </article>
          <article className="vendor-kpi card">
            <span className="label">{t('vendor.dash.rating')}</span>
            <strong>
              {kpis.rating.toFixed(1)}
              <StarIcon />
            </strong>
            <ChangePill value={kpis.ratingChange} />
          </article>
        </section>
      )}

      {capacity ? (
        <section className="vendor-panel card">
          <header>
            <h3>{t('vendor.dash.capacity')}</h3>
          </header>
          <p>
            {t('vendor.dash.capacityUsed', {
              used: capacity.usedToday,
              cap: capacity.dailyCap,
            })}
          </p>
        </section>
      ) : null}

      <div className="vendor-dash-grid">
        <section className="vendor-panel card">
          <header>
            <h3>{t('vendor.dash.needsAttention')}</h3>
          </header>

          <div className="vendor-attention-block">
            <h4>
              {t('vendor.dash.newOrders')}
              {newOrdersCount > 0 ? <em className="vendor-badge inline">{newOrdersCount}</em> : null}
            </h4>
            {newOrders.length === 0 ? (
              <p className="muted">{t('vendor.dash.noNewOrders')}</p>
            ) : (
              <ul className="vendor-attention-list">
                {newOrders.map((order) => {
                  const count = getOrderItemCount(order)
                  const awaitingRx = order.pharmacyStatus === 'awaiting_approval'
                  return (
                    <li key={order.id}>
                      <div>
                        <strong>
                          <OrderNumber number={order.number} /> · {getOrderCustomerName(order)}
                        </strong>
                        <span className="muted">
                          {t(count === 1 ? 'vendor.dash.itemOne' : 'vendor.dash.itemMany', {
                            count,
                          })}{' '}
                          · {formatMoney(getOrderTotal(order), locale)}
                          {awaitingRx ? ` · ${t('vendor.pharmacy.rxTag')}` : null}
                        </span>
                      </div>
                      <div className="vendor-attention-actions">
                        {awaitingRx ? (
                          <Link
                            to={`/vendor/prescriptions?id=${order.prescriptionId || ''}`}
                            className="btn btn-sm btn-secondary"
                          >
                            {t('vendor.pharmacy.reviewRx')}
                          </Link>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                void bridgeAcceptVendorOrder(order.id, 15)
                              }}
                            >
                              {t('vendor.dash.accept')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => {
                                void bridgeRejectVendorOrder(order.id, 'other')
                              }}
                            >
                              {t('vendor.dash.reject')}
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {vendorType === 'pharmacy' ? (
            <>
              <div className="vendor-attention-block">
                <h4>{t('vendor.dash.rxPending')}</h4>
                <p>
                  <strong>{rxPending}</strong> {t('vendor.dash.rxPendingText')}
                </p>
                <Link to="/vendor/prescriptions" className="btn btn-sm btn-secondary">
                  {t('vendor.dash.reviewRx')}
                </Link>
              </div>
              {rejectedRx.length > 0 ? (
                <div className="vendor-attention-block">
                  <h4>{t('vendor.pharmacy.needsReupload')}</h4>
                  <ul className="vendor-attention-list">
                    {rejectedRx.slice(0, 3).map((rx) => (
                      <li key={rx.id}>
                        <span>
                          {rx.orderNumber} · {rx.customer}
                        </span>
                        <Link to={`/vendor/prescriptions?id=${rx.id}`} className="text-link">
                          {t('common.edit')}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="vendor-attention-block">
                <h4>{t('vendor.pharmacy.expiringBatches')}</h4>
                <p>
                  <strong>{pharmacyKpis?.expiring30 || 0}</strong> {t('vendor.pharmacy.expiring30')}
                </p>
                <Link to="/vendor/inventory" className="btn btn-sm btn-ghost">
                  {t('vendor.nav.inventoryExpiry')}
                </Link>
              </div>
            </>
          ) : null}

          <div className="vendor-attention-block">
            <h4>{t('vendor.dash.lowStock')}</h4>
            {attention.lowStock.length === 0 ? (
              <p className="muted">{t('vendor.dash.stockOk')}</p>
            ) : (
              <ul className="vendor-stock-list">
                {attention.lowStock.map((item) => (
                  <li key={item.id}>
                    {vendorType === 'pharmacy' ? (
                      <PharmacyProductThumb image={item.image} form={item.dosageForm} />
                    ) : (
                      <img src={item.image} alt="" />
                    )}
                    <div>
                      <strong>
                        {locale === 'ar' && item.nameAr ? item.nameAr : item.name}
                      </strong>
                      <span className="muted">
                        {item.left}{' '}
                        {tOr(`vendor.dash.unit.${item.unit}`, item.unit)}{' '}
                        {t('vendor.dash.left')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="vendor-attention-block">
            <h4>{t('vendor.dash.unansweredReviews')}</h4>
            {attention.reviews.length === 0 ? (
              <p className="muted">{t('vendor.dash.reviewsClear')}</p>
            ) : (
              <ul className="vendor-review-list">
                {attention.reviews.map((review) => (
                  <li key={review.id}>
                    <div className="vendor-review-top">
                      <strong>{review.author}</strong>
                      <span>
                        <StarIcon /> {review.rating}
                      </span>
                    </div>
                    <p>{review.text}</p>
                    <span className="muted">{review.ago}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="vendor-panel card vendor-sales-card">
          <header>
            <h3>{t('vendor.dash.sales7d')}</h3>
          </header>
          <div className="vendor-sales-summary">
            <strong>{formatMoney(sales.total, locale)}</strong>
            <span className={`vendor-change ${vsWeek >= 0 ? 'up' : 'down'}`}>
              {vsWeek >= 0 ? '+' : ''}
              {vsWeek.toFixed(1)}% {t('vendor.dash.vsLastWeek')}
            </span>
          </div>
          <div className="vendor-chart-wrap vendor-chart-wrap-modern">
            <SmoothAreaChart
              series={(vendorType === 'pharmacy' && pharmacyKpis
                ? pharmacyKpis.salesSeries
                : sales.series
              ).map((d) => ({
                label: formatChartWeekday(d.dayKey || d.day, locale),
                tipLabel: formatChartWeekday(d.dayKey || d.day, locale, { long: true }),
                value: d.sales,
              }))}
              formatValue={(v) => formatMoney(v, locale)}
              metric={t('vendor.analytics.kpi.revenue')}
              totalLabel={t('vendor.analytics.total')}
              avgLabel={t('vendor.analytics.avg')}
              peakLabel={t('vendor.analytics.peak')}
              ariaLabel={t('vendor.dash.sales7d')}
            />
          </div>
        </section>

        <section className="vendor-panel card">
          <header>
            <h3>{t('vendor.dash.liveOrders')}</h3>
          </header>
          <ul className="vendor-orders-list">
            {orders.map((order) => {
              const meta = statusMeta(order.status)
              const count = getOrderItemCount(order)
              return (
                <li key={order.id}>
                  <div>
                    <strong>
                      <OrderNumber number={order.number} /> · {getOrderCustomerName(order)}
                    </strong>
                    <span className="muted">
                      {t(count === 1 ? 'vendor.dash.itemOne' : 'vendor.dash.itemMany', { count })} ·{' '}
                      {formatMoney(getOrderTotal(order), locale)}
                    </span>
                  </div>
                  <span className={`vendor-order-chip tone-${meta.tone}`}>
                    {t(`vendor.status.${meta.id}`)}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="vendor-panel card">
          <header>
            <h3>{t('vendor.dash.topProducts')}</h3>
          </header>
          <ul className="vendor-top-list">
            {topProducts.map((product) => (
              <li key={product.id}>
                {vendorType === 'pharmacy' ? (
                  <PharmacyProductThumb image={product.image} form={product.dosageForm} />
                ) : (
                  <img src={product.image} alt="" />
                )}
                <div>
                  <strong>{locale === 'ar' && product.nameAr ? product.nameAr : product.name}</strong>
                  <span className="muted">
                    {t('vendor.dash.sold', { count: product.sold })}
                  </span>
                </div>
                <em>{formatMoney(product.revenue, locale)}</em>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

export default VendorDashboard
