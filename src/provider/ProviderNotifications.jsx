import { useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getProviderNotifications,
  getProviderNotifPrefs,
  getProviderPanelRevision,
  markAllProviderNotifsRead,
  markProviderNotifRead,
  setProviderNotifPrefs,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import { useToast } from '../components/Toast.jsx'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

function ProviderNotifications() {
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  const navigate = useNavigate()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const list = getProviderNotifications()
  const prefs = getProviderNotifPrefs()

  function openNotif(n) {
    markProviderNotifRead(n.id)
    navigate(n.to || '/provider/notifications')
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.notifications') }]} />
      <div className="pp-toolbar">
        <p className="muted">{t('provider.notifs.sub')}</p>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            markAllProviderNotifsRead()
            showToast(t('provider.notifs.toastRead'))
          }}
        >
          {t('provider.notifs.markAll')}
        </button>
      </div>

      <div className="pp-grid">
        <section className="card pp-panel">
          <h3>{t('provider.notifs.inbox')}</h3>
          {list.length === 0 ? (
            <div className="pp-empty">
              <p>{t('provider.empty.notifs')}</p>
            </div>
          ) : (
            <ul className="pp-tips" style={{ listStyle: 'none', padding: 0 }}>
              {list.map((n) => (
                <li key={n.id} className="pp-svc-item">
                  <button type="button" className="pp-notif-item" onClick={() => openNotif(n)}>
                    <strong>
                      {n.titleKey ? t(n.titleKey) : n.title}
                      {n.unread ? ' ·' : ''}
                    </strong>
                    <p className="muted">{n.body}</p>
                    <em className="muted">
                      {new Date(n.at).toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}
                    </em>
                  </button>
                  {n.unread ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => markProviderNotifRead(n.id)}
                    >
                      {t('provider.notifs.markRead')}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card pp-panel">
          <h3>{t('provider.notifs.alerts')}</h3>
          <div className="pp-stack">
            {['email', 'sms', 'inPanel'].map((key) => (
              <label key={key} className="pp-toggle-label">
                <button
                  type="button"
                  className={`toggle${prefs[key] ? ' on' : ''}`}
                  role="switch"
                  aria-checked={Boolean(prefs[key])}
                  onClick={() => {
                    setProviderNotifPrefs({ [key]: !prefs[key] })
                    showToast(t('provider.notifs.toastPrefs'))
                  }}
                >
                  <span className="toggle-knob" />
                </button>
                {t(`provider.notifs.${key}`)}
              </label>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export default ProviderNotifications
