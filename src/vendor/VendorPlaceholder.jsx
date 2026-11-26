import { useOutletContext } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'

function VendorPlaceholder() {
  const { store } = useOutletContext()
  const { t } = useLocale()

  return (
    <div className="card" style={{ padding: 24 }}>
      <h2 style={{ marginTop: 0 }}>{t('common.comingSoon')}</h2>
      <p className="muted" style={{ marginBottom: 0 }}>
        {store
          ? t('vendor.placeholder.forStore', { store: store.name })
          : t('common.comingSoonText')}
      </p>
    </div>
  )
}

export default VendorPlaceholder
