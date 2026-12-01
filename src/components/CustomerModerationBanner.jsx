import { useSyncExternalStore } from 'react'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getCurrentCustomerModeration,
  getCustomerModerationRevision,
  subscribeCustomerModeration,
} from '../data/adminUsers.js'
import './CustomerModerationBanner.css'

function formatEnd(ms, locale) {
  if (!ms) return ''
  return new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function CustomerModerationBanner() {
  const { t, locale } = useLocale()
  useSyncExternalStore(subscribeCustomerModeration, getCustomerModerationRevision, getCustomerModerationRevision)
  const mod = getCurrentCustomerModeration()

  if (!mod || mod.status === 'active' || mod.status === 'warned') return null

  const reason =
    mod.status === 'banned'
      ? mod.banReason || t('admin.userBanner.defaultReason')
      : mod.suspendReason || t('admin.userBanner.defaultReason')
  const until = formatEnd(mod.suspendUntil, locale)
  const message =
    mod.status === 'banned'
      ? t('admin.userBanner.banned', { reason })
      : t('admin.userBanner.suspended', {
          reason: until ? `${reason} · ${t('admin.restrict.until')}: ${until}` : reason,
        })

  return (
    <div className={`cust-mod-banner ${mod.status}`} role="alert">
      {message}
    </div>
  )
}

export default CustomerModerationBanner
