import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLocale } from './LocaleContext.jsx'

const VendorDirtyContext = createContext(null)

export function VendorDirtyProvider({ children }) {
  const navigate = useNavigate()
  const { t } = useLocale()
  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState(null)

  const clearDirty = useCallback(() => setDirty(false), [])

  const requestNavigate = useCallback(
    (to, options = {}) => {
      if (!to) return
      if (!dirty) {
        options.onConfirm?.()
        navigate(to, options)
        return
      }
      setPending({ to, options })
    },
    [dirty, navigate],
  )

  const stay = useCallback(() => setPending(null), [])

  const leave = useCallback(() => {
    if (!pending) return
    const { to, options } = pending
    setPending(null)
    setDirty(false)
    options?.onConfirm?.()
    navigate(to, options)
  }, [navigate, pending])

  const value = useMemo(
    () => ({
      dirty,
      setDirty,
      clearDirty,
      requestNavigate,
      confirmOpen: Boolean(pending),
      stay,
      leave,
    }),
    [dirty, clearDirty, requestNavigate, pending, stay, leave],
  )

  return (
    <VendorDirtyContext.Provider value={value}>
      {children}
      {pending ? (
        <div className="vm-modal" role="dialog" aria-modal="true">
          <div className="vm-modal-card card">
            <h3>{t('vendor.menu.unsavedTitle')}</h3>
            <p className="muted">{t('vendor.menu.unsavedText')}</p>
            <div className="vm-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={stay}>
                {t('vendor.menu.stay')}
              </button>
              <button type="button" className="btn btn-secondary" onClick={leave}>
                {t('vendor.menu.leave')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </VendorDirtyContext.Provider>
  )
}

export function useVendorDirty() {
  const ctx = useContext(VendorDirtyContext)
  if (!ctx) {
    return {
      dirty: false,
      setDirty: () => {},
      clearDirty: () => {},
      requestNavigate: () => {},
      confirmOpen: false,
      stay: () => {},
      leave: () => {},
    }
  }
  return ctx
}
