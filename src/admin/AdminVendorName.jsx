import { VerifiedIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { isVendorBadgeVerified } from '../data/adminModeration.js'
import { storeDetails } from '../data/stores.js'

/** Vendor name with verified badge (admin moderation override aware). */
export default function AdminVendorName({ storeId, name }) {
  const { tOr } = useLocale()
  const verified = isVendorBadgeVerified(storeId, storeDetails[storeId]?.verified ?? true)
  return (
    <>
      <strong>{name}</strong>
      {verified ? (
        <span className="verified" aria-label={tOr('common.verified', 'Verified')}>
          <VerifiedIcon />
        </span>
      ) : null}
    </>
  )
}
