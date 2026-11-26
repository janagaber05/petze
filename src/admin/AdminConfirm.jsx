import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import './AdminPanel.css'

export default function AdminConfirm({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
  disabled = false,
}) {
  const { tOr } = useLocale()

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="admin-modal-root" role="presentation">
      <button
        type="button"
        className="admin-modal-backdrop"
        aria-label={tOr('admin.common.close', 'Close')}
        onClick={onClose}
      />
      <div className="admin-modal" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        <div>{children}</div>
        <div className="admin-modal-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            {tOr('admin.common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`}
            disabled={disabled}
            onClick={onConfirm}
          >
            {confirmLabel || tOr('admin.common.confirm', 'Confirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
