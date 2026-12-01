import { useQuery } from '@tanstack/react-query'
import { useMemo, useSyncExternalStore } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { PlusIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  fetchVendorPromotions,
  getVendorPromotions,
  getVendorRevision,
  subscribeVendor,
  toggleVendorPromotion,
  vendorPromosQueryKey,
} from '../data/vendor.js'
import './VendorPromotions.css'

function valueLabel(promo, t) {
  if (promo.type === 'percent') return t('vendor.promo.valuePercent', { value: promo.value })
  if (promo.type === 'fixed') return t('vendor.promo.valueFixed', { value: promo.value })
  if (promo.type === 'free_delivery') return t('vendor.promo.valueFreeDelivery')
  if (promo.type === 'bogo') {
    return t('vendor.promo.valueBogo', { buy: promo.buyQty || 2, get: promo.getQty || 1 })
  }
  return String(promo.value)
}

function VendorPromotions() {
  const { store } = useOutletContext()
  const { t, locale } = useLocale()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  useQuery({
    queryKey: vendorPromosQueryKey(store?.id),
    queryFn: () => fetchVendorPromotions(store.id),
    enabled: live && Boolean(store?.id),
  })
  const promos = useMemo(
    () => (store ? getVendorPromotions(store.id) : []),
    [store?.id, revision, live],
  )

  if (!store) return null

  return (
    <div className="vpr-page">
      <header className="vpr-head">
        <p className="muted">{t('vendor.promo.subtitle')}</p>
        <Link to="/vendor/promotions/new" className="btn btn-primary btn-sm">
          <PlusIcon /> {t('vendor.promo.create')}
        </Link>
      </header>

      {promos.length === 0 ? (
        <div className="card vpr-empty">
          <h3>{t('vendor.promo.emptyTitle')}</h3>
          <p className="muted">{t('vendor.promo.emptyText')}</p>
          <Link to="/vendor/promotions/new" className="btn btn-primary">
            {t('vendor.promo.create')}
          </Link>
        </div>
      ) : (
        <ul className="vpr-list">
          {promos.map((promo) => (
            <li key={promo.id} className="card vpr-card">
              <div className="vpr-card-main">
                <div className="vpr-card-top">
                  <h3>
                    <bdi>{locale === 'ar' && promo.titleAr ? promo.titleAr : promo.title}</bdi>
                  </h3>
                  <span className={`vpr-status ${promo.status}`}>
                    {t(`vendor.promo.status.${promo.status}`)}
                  </span>
                </div>
                <p className="muted">
                  {t(`vendor.promo.type.${promo.type}`)} · {valueLabel(promo, t)}
                </p>
                <p className="muted">
                  {promo.startDate} → {promo.endDate}
                </p>
                <p className="vpr-usage">
                  {t('vendor.promo.usage', {
                    count: promo.usageCount,
                    limit: promo.usageLimit || t('vendor.promo.unlimited'),
                  })}
                </p>
              </div>
              <div className="vpr-card-actions">
                <label className="vpr-switch">
                  <input
                    type="checkbox"
                    checked={promo.enabled && promo.status !== 'ended'}
                    disabled={promo.status === 'ended'}
                    onChange={(e) => toggleVendorPromotion(promo.id, e.target.checked)}
                  />
                  <span>{promo.enabled ? t('vendor.promo.on') : t('vendor.promo.off')}</span>
                </label>
                <Link to={`/vendor/promotions/${promo.id}`} className="btn btn-ghost btn-sm">
                  {t('common.edit')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default VendorPromotions
