import { useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAdminSettingsRevision, subscribeAdminSettings } from '../data/adminSettings.js'
import { AdminPlatformForm, AdminZones } from './AdminSettingsPlatform.jsx'
import AdminSettingsAudit from './AdminSettingsAudit.jsx'
import AdminSettingsPolicies from './AdminSettingsPolicies.jsx'
import AdminSettingsTeam from './AdminSettingsTeam.jsx'
import './AdminPanel.css'

const TABS = ['platform', 'zones', 'policies', 'team', 'audit']

function AdminSettings() {
  const { tOr } = useLocale()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminSettings, getAdminSettingsRevision, getAdminSettingsRevision)
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'platform'

  return (
    <div className="admin-page">
      <div className="admin-tabs" role="tablist">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'on' : undefined}
            onClick={() => setParams({ tab: k })}
          >
            {tOr(`admin.settings.tab.${k}`, k)}
          </button>
        ))}
      </div>
      {tab === 'platform' ? <AdminPlatformForm /> : null}
      {tab === 'zones' ? <AdminZones rev={rev} /> : null}
      {tab === 'policies' ? <AdminSettingsPolicies /> : null}
      {tab === 'team' ? <AdminSettingsTeam rev={rev} /> : null}
      {tab === 'audit' ? <AdminSettingsAudit /> : null}
    </div>
  )
}

export default AdminSettings
