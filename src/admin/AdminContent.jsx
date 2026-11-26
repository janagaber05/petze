import { useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAdminCmsRevision, subscribeAdminCms } from '../data/adminCms.js'
import AdminContentBanners from './AdminContentBanners.jsx'
import AdminContentCategories from './AdminContentCategories.jsx'
import AdminContentPromos from './AdminContentPromos.jsx'
import './AdminPanel.css'

const TABS = ['banners', 'promos', 'categories']

function AdminContent() {
  const { tOr } = useLocale()
  const [params, setParams] = useSearchParams()
  const rev = useSyncExternalStore(subscribeAdminCms, getAdminCmsRevision, getAdminCmsRevision)
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'banners'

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
            {tOr(`admin.content.tab.${k}`, k)}
          </button>
        ))}
      </div>
      {tab === 'banners' ? <AdminContentBanners rev={rev} /> : null}
      {tab === 'promos' ? <AdminContentPromos rev={rev} /> : null}
      {tab === 'categories' ? <AdminContentCategories rev={rev} /> : null}
    </div>
  )
}

export default AdminContent
