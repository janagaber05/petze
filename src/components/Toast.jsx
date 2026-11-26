import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import './Toast.css'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)

  const showToast = useCallback((message, duration = 2600) => {
    if (!message) return
    setToast({ id: Date.now(), message: String(message), duration })
  }, [])

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <ToastMessage key={toast.id} toast={toast} onDone={() => setToast(null)} /> : null}
    </ToastContext.Provider>
  )
}

function ToastMessage({ toast, onDone }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, toast.duration)
    return () => window.clearTimeout(id)
  }, [toast, onDone])

  return createPortal(
    <div className="petze-toast" role="status" aria-live="polite">
      {toast.message}
    </div>,
    document.body,
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    return {
      showToast: (message) => {
        if (typeof window !== 'undefined' && message) {
          console.info('[toast]', message)
        }
      },
    }
  }
  return ctx
}

export default function Toast({ message, onClose, duration = 2600 }) {
  useEffect(() => {
    if (!message) return undefined
    const id = window.setTimeout(() => onClose?.(), duration)
    return () => window.clearTimeout(id)
  }, [message, onClose, duration])

  if (!message) return null

  return createPortal(
    <div className="petze-toast" role="status" aria-live="polite">
      {message}
    </div>,
    document.body,
  )
}
