import { Link } from 'react-router-dom'
import SubHeader from '../components/SubHeader.jsx'
import { StarIcon, VerifiedIcon } from '../components/Icons.jsx'
import { getKennel } from '../data/kennels.js'
import { getVerifiedSellers } from '../data/marketplace.js'
import './MarketSellers.css'
import './Market.css'

function MarketSellers() {
  const sellers = getVerifiedSellers(0, getKennel)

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
