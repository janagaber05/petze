import { useLocale } from '../context/LocaleContext.jsx'
import './AdminPanel.css'

/** Shared right-side drawer shell for admin detail views. */
export default function AdminDrawer({ title, subtitle, onClose, children, actions }) {
  const { tOr } = useLocale()
  return (
    <div className="admin-drawer-root">
      <button
        type="button"
        className="admin-drawer-backdrop"
        aria-label={tOr('admin.common.close', 'Close')}
        onClick={onClose}
      />
      <aside className="admin-drawer" aria-label={typeof title === 'string' ? title : undefined}>
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            {tOr('admin.common.close', 'Close')}
          </button>
        </header>
        {children}
        {actions ? <div className="admin-drawer-actions">{actions}</div> : null}
      </aside>
    </div>
  )
}
