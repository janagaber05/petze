import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import SubHeader from '../components/SubHeader.jsx'
import { StarIcon, VerifiedIcon } from '../components/Icons.jsx'
import { getKennel } from '../data/kennels.js'
import {
  fetchVerifiedSellers,
  getVerifiedSellers,
  verifiedSellersQueryKey,
} from '../data/marketplace.js'
import { useLiveBackend } from '../lib/env.js'
import { useLocale } from '../context/LocaleContext.jsx'
import './MarketSellers.css'
import './Market.css'

function MarketSellers() {
  const live = useLiveBackend()
  const { locale } = useLocale()
  const sellersQuery = useQuery({
    queryKey: verifiedSellersQueryKey(0),
    queryFn: () => fetchVerifiedSellers(0, locale),
    enabled: live,
  })
  const sellers = live ? sellersQuery.data || [] : getVerifiedSellers(0, getKennel)

  return (
    <div className="market-sellers-page">
      <SubHeader title="Verified sellers" backTo="/market" />

      <div className="market-sellers-list">
        {sellers.map((seller) => (
          <Link
            key={seller.id}
            to={seller.kennelId ? `/market/kennels/${seller.kennelId}` : `/marketplace/${seller.listingId}`}
            className="card market-seller-row"
          >
            <img src={seller.photo} alt="" />
            <div>
              <strong>
                {seller.name}
                {seller.verified ? (
                  <span className="verified" aria-label="Verified">
                    <VerifiedIcon />
                  </span>
                ) : null}
              </strong>
              <p className="caption">
                <StarIcon /> {seller.rating}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

export default MarketSellers
