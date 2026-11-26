import { Link } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import '../vendor/VendorChrome.css'

function ProviderBreadcrumbs({ items = [] }) {
  const { t } = useLocale()
  if (!items.length) return null
  return (
    <nav className="vbc" aria-label={t('provider.breadcrumbs')}>
      <ol>
        <li>
          <Link to="/provider">{t('provider.nav.dashboard')}</Link>
        </li>
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={item.to || item.label}>
              <span className="vbc-sep" aria-hidden="true">
                /
              </span>
              {last || !item.to ? (
                <span aria-current={last ? 'page' : undefined}>{item.label}</span>
              ) : (
                <Link to={item.to}>{item.label}</Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default ProviderBreadcrumbs
