import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import en from '../i18n/en.js'
import ar from '../i18n/ar.js'

const LocaleContext = createContext(null)

const STORAGE_KEY = 'petze-locale'
const dictionaries = { en, ar }

function lookup(dict, key) {
  if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key]
  return key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), dict)
}

function interpolate(text, vars) {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match))
}

export function translate(locale, key, vars) {
  const value = lookup(dictionaries[locale] || en, key)
  const fallback = typeof value === 'string' ? value : lookup(en, key)
  const text = typeof fallback === 'string' ? fallback : key
  return interpolate(text, vars)
}

export function LocaleProvider({ children }) {
  const [locale, setLocale] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved === 'ar' ? 'ar' : 'en'
    } catch {
      return 'en'
    }
  })

  useEffect(() => {
    const root = document.documentElement
    root.lang = locale === 'ar' ? 'ar' : 'en'
    root.dir = locale === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      /* ignore */
    }
  }, [locale])

  const t = useCallback((key, vars) => translate(locale, key, vars), [locale])
  // Like t(), but returns `fallback` (not the key) when no translation exists.
  const tOr = useCallback(
    (key, fallback, vars) => {
      const has = typeof lookup(dictionaries[locale] || en, key) === 'string' || typeof lookup(en, key) === 'string'
      return has ? translate(locale, key, vars) : fallback
    },
    [locale],
  )

  const value = useMemo(
    () => ({
      locale,
      isRtl: locale === 'ar',
      setLocale,
      toggleLocale: () => setLocale((prev) => (prev === 'en' ? 'ar' : 'en')),
      t,
      tOr,
    }),
    [locale, t, tOr],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) {
    throw new Error('useLocale must be used within LocaleProvider')
  }
  return ctx
}
