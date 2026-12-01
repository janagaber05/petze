import { useQuery } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  fetchNotificationSettings,
  getNotificationSettings,
  subscribeProfile,
  updateNotificationSettings,
} from '../data/profile.js'
import { useLiveBackend } from '../lib/env.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './NotificationSettings.css'

function getSnapshot() {
  return getNotificationSettings()
}

function ToggleRow({ title, caption, on, onToggle, locked = false }) {
  return (
    <div className={`ns-row${locked ? ' locked' : ''}`}>
      <div>
        <strong>{title}</strong>
        {caption ? <p className="caption">{caption}</p> : null}
      </div>
      <button
        type="button"
        className={`toggle${on ? ' on' : ''}`}
        aria-pressed={on}
        aria-label={title}
        disabled={locked}
        onClick={locked ? undefined : onToggle}
      >
        <span className="toggle-knob" />
      </button>
    </div>
  )
}

function NotificationSettings() {
  const navigate = useNavigate()
  const { t } = useLocale()
  const live = useLiveBackend()
  const mockSettings = useSyncExternalStore(subscribeProfile, getSnapshot, getSnapshot)
  const settingsQuery = useQuery({
    queryKey: ['notification-settings'],
    queryFn: () => fetchNotificationSettings(),
    enabled: live,
  })
  const settings = live ? settingsQuery.data || mockSettings : mockSettings

  useEffect(() => {
    if (live) fetchNotificationSettings().catch(() => {})
  }, [live])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/notifications')
  }

  function patchGroup(group, key, value) {
    updateNotificationSettings({
      [group]: {
        ...settings[group],
        [key]: value,
      },
    })
  }

  return (
    <div className="ns-page">
      <SubHeader
        title={t('notifications.settingsTitle')}
        onBack={goBack}
      />

      <section className="ns-group card">
        <h2>{t('notifSettings.orders')}</h2>
        <ToggleRow
          title={t('notifSettings.orderUpdates')}
          caption={t('notifSettings.orderUpdatesCap')}
          on={settings.orders.updates}
          onToggle={() => patchGroup('orders', 'updates', !settings.orders.updates)}
        />
        <ToggleRow
          title={t('notifSettings.tracking')}
          caption={t('notifSettings.trackingCap')}
          on={settings.orders.tracking}
          onToggle={() => patchGroup('orders', 'tracking', !settings.orders.tracking)}
        />
      </section>

      <section className="ns-group card">
        <h2>{t('notifSettings.sosLost')}</h2>
        <ToggleRow
          title={t('notifSettings.nearbyLost')}
          caption={t('notifSettings.nearbyLostCap')}
          on={settings.sosLost.nearbyLost}
          onToggle={() => patchGroup('sosLost', 'nearbyLost', !settings.sosLost.nearbyLost)}
        />
        <ToggleRow
          title={t('notifSettings.sosAlerts')}
          caption={t('notifSettings.sosAlertsCap')}
          on={settings.sosLost.sosAlerts}
          locked
        />
      </section>

      <section className="ns-group card">
        <h2>{t('notifSettings.pets')}</h2>
        <ToggleRow
          title={t('notifSettings.vaccination')}
          on={settings.pets.vaccination}
          onToggle={() => patchGroup('pets', 'vaccination', !settings.pets.vaccination)}
        />
        <ToggleRow
          title={t('notifSettings.health')}
          caption={t('notifSettings.healthCap')}
          on={settings.pets.health}
          onToggle={() => patchGroup('pets', 'health', !settings.pets.health)}
        />
      </section>

      <section className="ns-group card">
        <h2>{t('market.title')}</h2>
        <ToggleRow
          title={t('notifSettings.newMessages')}
          on={settings.marketplace.messages}
          onToggle={() =>
            patchGroup('marketplace', 'messages', !settings.marketplace.messages)
          }
        />
        <ToggleRow
          title={t('notifSettings.listingActivity')}
          caption={t('notifSettings.listingActivityCap')}
          on={settings.marketplace.listingActivity}
          onToggle={() =>
            patchGroup('marketplace', 'listingActivity', !settings.marketplace.listingActivity)
          }
        />
      </section>

      <section className="ns-group card">
        <h2>{t('notifSettings.offers')}</h2>
        <ToggleRow
          title={t('notifSettings.promos')}
          on={settings.offers.promos}
          onToggle={() => patchGroup('offers', 'promos', !settings.offers.promos)}
        />
      </section>

      <section className="ns-group card">
        <h2>{t('notifSettings.quiet')}</h2>
        <ToggleRow
          title={t('notifSettings.quietEnable')}
          caption={t('notifSettings.quietCap')}
          on={settings.quietHours.enabled}
          onToggle={() =>
            updateNotificationSettings({
              quietHours: {
                ...settings.quietHours,
                enabled: !settings.quietHours.enabled,
              },
            })
          }
        />
        {settings.quietHours.enabled ? (
          <div className="ns-times">
            <label className="ns-time-field">
              <span className="label">{t('notifSettings.from')}</span>
              <input
                type="time"
                value={settings.quietHours.from}
                onChange={(event) =>
                  updateNotificationSettings({
                    quietHours: { ...settings.quietHours, from: event.target.value },
                  })
                }
              />
            </label>
            <label className="ns-time-field">
              <span className="label">{t('notifSettings.to')}</span>
              <input
                type="time"
                value={settings.quietHours.to}
                onChange={(event) =>
                  updateNotificationSettings({
                    quietHours: { ...settings.quietHours, to: event.target.value },
                  })
                }
              />
            </label>
          </div>
        ) : null}
      </section>
    </div>
  )
}

export default NotificationSettings
