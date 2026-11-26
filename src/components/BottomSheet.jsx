import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLocale } from '../context/LocaleContext.jsx'

export default function BottomSheet({
  open,
  title,
  onClose,
  children,
  className = '',
  variant = 'modal',
}) {
  const { t } = useLocale()
  const isDock = variant === 'dock'

  useEffect(() => {
    if (!open || isDock) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose, isDock])

  if (!open) return null

  return createPortal(
    <div className={`sheet-root${isDock ? ' sheet-root-dock' : ''}`} role="presentation">
      {isDock ? null : (
        <button type="button" className="sheet-backdrop" aria-label={t('common.close')} onClick={onClose} />
      )}
      <div
        className={`sheet-panel${isDock ? ' sheet-panel-dock' : ''}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal={!isDock}
        aria-label={title || t('common.options')}
      >
        <div className="sheet-handle" aria-hidden="true" />
        {title ? <h2 className="sheet-title">{title}</h2> : null}
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
