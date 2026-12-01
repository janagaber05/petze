import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { getVendorVerificationStatus } from '../data/vendorAuth.js'
import { canVendorAct } from '../data/vendorTypes.js'
import {
  fetchVendorListings,
  getVendorKennelRevision,
  getVendorListings,
  setListingStatus,
  subscribeVendorKennel,
  vendorKennelListingsQueryKey,
} from '../data/vendorKennel.js'
import { formatMoney } from '../utils/money.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorKennel.css'

const STATUSES = ['all', 'live', 'pending', 'sold', 'draft']

function VendorListings() {
  const { store } = useOutletContext()
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(
    subscribeVendorKennel,
    getVendorKennelRevision,
    getVendorKennelRevision,
  )
  useQuery({
    queryKey: vendorKennelListingsQueryKey(store?.id),
    queryFn: () => fetchVendorListings(store.id),
    enabled: live && Boolean(store?.id),
  })
  const [filter, setFilter] = useState('all')
  const verified = getVendorVerificationStatus()

  const listings = useMemo(() => {
    let list = store ? getVendorListings(store.id) : []
    if (filter !== 'all') list = list.filter((l) => l.status === filter)
    return list
  }, [store?.id, filter, revision, live])

  if (!store) return null

  function publish(id) {
    if (!canVendorAct(verified, 'publish-listing')) {
      showToast(t('vendor.verify.actionBlocked'))
      return
    }
    setListingStatus(id, 'live')
    showToast(t('vendor.kennel.toastPublished'))
  }

  return (
    <div className="vk-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.listings') }]} />
      <header className="vk-head">
        <p className="muted">{t('vendor.kennel.listingsSub')}</p>
        <Link to="/vendor/listings/new" className="btn btn-primary btn-sm">
          {t('vendor.kennel.createListing')}
        </Link>
      </header>

      <div className="vk-filters">
        {STATUSES.map((id) => (
          <button
            key={id}
            type="button"
            className={filter === id ? 'on' : undefined}
            onClick={() => setFilter(id)}
          >
            {t(`vendor.kennel.listingStatus.${id}`)}
          </button>
        ))}
      </div>

      {listings.length === 0 ? (
        <div className="card vk-empty">
          <h3>{t('vendor.kennel.emptyListings')}</h3>
          <Link to="/vendor/listings/new" className="btn btn-primary">
            {t('vendor.kennel.createListing')}
          </Link>
        </div>
      ) : (
        <div className="vk-table-wrap card">
          <table className="vk-table">
            <thead>
              <tr>
                <th>{t('vendor.kennel.col.pet')}</th>
                <th>{t('vendor.kennel.col.breed')}</th>
                <th>{t('vendor.kennel.col.age')}</th>
                <th>{t('vendor.kennel.col.price')}</th>
                <th>{t('vendor.kennel.col.status')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {listings.map((row) => (
                <tr key={row.id} className="vk-row-click" onClick={() => navigate(`/vendor/listings/${row.id}`)}>
                  <td>
                    <div className="vk-pet">
                      <img src={row.photo} alt="" />
                      <div>
                        <strong>
                          <bdi>{locale === 'ar' && row.titleAr ? row.titleAr : row.title}</bdi>
                        </strong>
                        {row.vetChecked ? (
                          <em className="vk-vet">{t('vendor.kennel.vetChecked')}</em>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td>{row.breed}</td>
                  <td>{row.age}</td>
                  <td>{formatMoney(row.price, locale)}</td>
                  <td>
                    <span className={`vk-status ${row.status}`}>
                      {row.adminReason ||
                        tOr(`vendor.kennel.listingStatus.${row.status}`, row.status)}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {row.status === 'draft' || row.status === 'pending' ? (
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => publish(row.id)}>
                        {t('vendor.kennel.publish')}
                      </button>
                    ) : row.status === 'live' ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => {
                          setListingStatus(row.id, 'sold')
                          showToast(t('vendor.kennel.toastSold'))
                        }}
                      >
                        {t('vendor.kennel.markSold')}
                      </button>
                    ) : (
                      <Link to={`/vendor/listings/${row.id}`} className="btn btn-sm btn-ghost">
                        {t('vendor.kennel.editListing')}
                      </Link>
                    )}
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

export default VendorListings
