import { Link } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import './VendorChrome.css'

function VendorBreadcrumbs({ items = [] }) {
  const { t } = useLocale()
  if (!items.length) return null
  return (
    <nav className="vbc" aria-label={t('vendor.breadcrumbs')}>
      <ol>
        <li>
          <Link to="/vendor">{t('vendor.nav.dashboard')}</Link>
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

export default VendorBreadcrumbs
