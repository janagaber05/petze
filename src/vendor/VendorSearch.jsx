import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloseIcon, SearchIcon } from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { searchVendor } from '../data/vendorSearch.js'
import { canAccessNavId, pathToNavId } from '../data/vendorTypes.js'

function VendorSearch({ storeId, vendorType, role }) {
  const { t } = useLocale()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const wrapRef = useRef(null)
  const inputRef = useRef(null)

  const results = useMemo(() => searchVendor(storeId, query), [storeId, query])
  const groups = [
    { id: 'orders', label: t('vendor.search.orders'), items: results.orders },
    { id: 'products', label: t('vendor.search.products'), items: results.products },
    { id: 'inventory', label: t('vendor.search.inventory'), items: results.inventory },
  ]
    .map((g) => ({
      ...g,
      items: g.items.filter((item) => {
        const navId = pathToNavId(item.to)
        return canAccessNavId(vendorType, role, navId)
      }),
    }))
    .filter((g) => g.items.length)
  const flat = groups.flatMap((g) => g.items)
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
    if (flat[0]) go(flat[0])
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
          placeholder={t('vendor.searchPlaceholder')}
          aria-label={t('common.search')}
          aria-expanded={showDropdown}
          aria-controls="vendor-search-results"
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
        <div className="vendor-dd vendor-search-dd" id="vendor-search-results" role="listbox">
          {flat.length === 0 ? (
            <p className="vendor-dd-empty">{t('vendor.search.noResults')}</p>
          ) : (
            groups.map((group) => (
              <div key={group.id} className="vendor-dd-group">
                <span className="vendor-dd-label">{group.label}</span>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="vendor-dd-item"
                    role="option"
                    onClick={() => go(item)}
                  >
                    <strong>
                      <bdi>{item.title}</bdi>
                    </strong>
                    <span className="muted">
                      <bdi>{item.subtitle}</bdi>
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

export default VendorSearch
