import { useSyncExternalStore } from 'react'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getCurrentCustomerModeration,
  getCustomerModerationRevision,
  subscribeCustomerModeration,
} from '../data/adminUsers.js'
import './CustomerRestrictedNotice.css'

function formatEnd(ms, locale) {
  if (!ms) return null
  return new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** Shown instead of create/post/checkout forms when the customer is suspended or banned. */
function CustomerRestrictedNotice({ actionKey = 'admin.restrict.defaultAction' }) {
  const { t, tOr, locale } = useLocale()
  useSyncExternalStore(subscribeCustomerModeration, getCustomerModerationRevision, getCustomerModerationRevision)
  const mod = getCurrentCustomerModeration()

  if (!mod || (mod.status !== 'suspended' && mod.status !== 'banned')) return null

  const reason =
    mod.status === 'banned'
      ? mod.banReason || t('admin.userBanner.defaultReason')
      : mod.suspendReason || t('admin.userBanner.defaultReason')
  const until = formatEnd(mod.suspendUntil, locale)
  const title =
    mod.status === 'banned'
      ? tOr('admin.restrict.bannedTitle', 'Account banned')
      : tOr('admin.restrict.suspendedTitle', 'Account suspended')

  return (
    <div className={`cust-restrict card ${mod.status}`} role="alert">
      <h2>{title}</h2>
      <p>{tOr(actionKey, 'You can’t do this while your account is restricted.')}</p>
      <p className="muted">
        {tOr('admin.restrict.reason', 'Reason')}: {reason}
      </p>
      {mod.status === 'suspended' && until ? (
        <p className="muted">
          {tOr('admin.restrict.until', 'Ends')}: {until}
        </p>
      ) : null}
    </div>
  )
}

export default CustomerRestrictedNotice
