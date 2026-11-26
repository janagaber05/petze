import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloseIcon, SearchIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { searchAdmin } from '../data/adminSearch.js'

function AdminSearch() {
  const { t } = useLocale()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const wrapRef = useRef(null)
  const inputRef = useRef(null)
  const results = useMemo(() => searchAdmin(query), [query])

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

  return (
    <div
      className={`vendor-search-wrap admin-search-wrap${mobileOpen ? ' is-expanded' : ''}`}
      ref={wrapRef}
    >
      <button
        type="button"
        className="vendor-search-toggle"
        aria-label={t('admin.search.placeholder')}
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
      >
        <SearchIcon />
      </button>
      <label className="vendor-search">
        <SearchIcon />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={t('admin.search.placeholder')}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          aria-label={t('admin.search.placeholder')}
        />
      </label>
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
      {open && query.trim() ? (
        <div className="admin-search-pop" role="listbox">
          {results.length === 0 ? (
            <p className="muted" style={{ padding: 12 }}>
              {t('admin.search.empty')}
            </p>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setOpen(false)
                  setMobileOpen(false)
                  setQuery('')
                  navigate(item.to)
                }}
              >
                <strong>{item.title}</strong>
                <span className="caption">
                  {t(`admin.search.type.${item.type}`)} · {item.meta}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

export default AdminSearch
