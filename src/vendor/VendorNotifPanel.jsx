import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getVendorNotifications,
  getVendorRevision,
  getVendorUnreadCount,
  markAllVendorNotificationsRead,
  markVendorNotificationRead,
  subscribeVendor,
} from '../data/vendor.js'

function VendorNotifPanel({ storeId }) {
  const { t, locale } = useLocale()
  const navigate = useNavigate()
  const revision = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  const items = getVendorNotifications(storeId)
  const unread = getVendorUnreadCount(storeId)
  void revision

  useEffect(() => {
    function onDoc(e) {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  function openItem(item) {
    markVendorNotificationRead(item.id)
    setOpen(false)
    navigate(item.to)
  }

  return (
    <div className="vendor-notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="vendor-icon-btn"
        aria-label={t('vendor.notif.title')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <BellIcon />
        {unread > 0 ? <span className="vendor-bell-dot" /> : null}
      </button>

      {open ? (
        <div className="vendor-dd vendor-notif-dd" role="dialog" aria-label={t('vendor.notif.title')}>
          <header className="vendor-dd-head">
            <strong>{t('vendor.notif.title')}</strong>
            {unread > 0 ? (
              <button
                type="button"
                className="text-link"
                onClick={() => markAllVendorNotificationsRead(storeId)}
              >
                {t('vendor.notif.markAll')}
              </button>
            ) : null}
          </header>

          {items.length === 0 ? (
            <p className="vendor-dd-empty">{t('vendor.notif.empty')}</p>
          ) : (
            <ul className="vendor-notif-list">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`vendor-dd-item${item.read ? '' : ' unread'}`}
                    onClick={() => openItem(item)}
                  >
                    <span className="vendor-notif-type">
                      {t(`vendor.notif.type.${item.type}`)}
                    </span>
                    <strong>
                      <bdi>{locale === 'ar' ? item.titleAr || item.title : item.title}</bdi>
                    </strong>
                    <span className="muted">
                      <bdi>{locale === 'ar' ? item.bodyAr || item.body : item.body}</bdi>
                    </span>
                    <em className="vendor-notif-time">
                      {locale === 'ar' ? item.createdAtAr || item.createdAt : item.createdAt}
                    </em>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default VendorNotifPanel
