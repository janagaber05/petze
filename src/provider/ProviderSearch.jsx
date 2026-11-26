import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloseIcon, SearchIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { searchProviderPages } from '../data/providerSearch.js'
import { canAccessProviderNavId } from '../data/providerTypes.js'

function ProviderSearch({ providerType, role = 'Owner' }) {
  const { t } = useLocale()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const wrapRef = useRef(null)
  const inputRef = useRef(null)

  const items = useMemo(() => {
    return searchProviderPages(query)
      .filter((item) => canAccessProviderNavId(providerType, item.navId, role))
      .map((item) => ({
        ...item,
        title: t(item.titleKey),
      }))
      .filter((item) => {
        const q = query.trim().toLowerCase()
        if (!q) return false
        return item.title.toLowerCase().includes(q) || item.id.includes(q)
      })
  }, [query, providerType, role, t])

  const showDropdown = open && query.trim().length > 0

  useEffect(() => {
    function onDoc(e) {
      if (!wrapRef.current?.contains(e.target)) {
        setOpen(false)
        setMobileOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  useEffect(() => {
    if (mobileOpen) inputRef.current?.focus()
  }, [mobileOpen])

  function go(item) {
    setOpen(false)
    setMobileOpen(false)
    setQuery('')
    navigate(item.to)
  }

  function onSubmit(e) {
    e.preventDefault()
    if (items[0]) go(items[0])
  }

  return (
    <div className={`vendor-search-wrap${mobileOpen ? ' is-expanded' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className="vendor-search-toggle"
        aria-label={t('common.search')}
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
      >
        <SearchIcon />
      </button>
      <form className="vendor-search" onSubmit={onSubmit} role="search">
        <SearchIcon />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder={t('provider.searchPlaceholder')}
          aria-label={t('common.search')}
          aria-expanded={showDropdown}
          aria-controls="provider-search-results"
        />
      </form>
      <button
        type="button"
        className="vendor-search-close"
        aria-label={t('common.close')}
        onClick={() => {
          setMobileOpen(false)
          setOpen(false)
          setQuery('')
        }}
      >
        <CloseIcon />
      </button>

      {showDropdown ? (
        <div className="vendor-dd vendor-search-dd" id="provider-search-results" role="listbox">
          {items.length === 0 ? (
            <p className="vendor-dd-empty">{t('provider.search.noResults')}</p>
          ) : (
            <div className="vendor-dd-group">
              <span className="vendor-dd-label">{t('provider.search.pages')}</span>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="vendor-dd-item"
                  role="option"
                  onClick={() => go(item)}
                >
                  <strong>{item.title}</strong>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default ProviderSearch
