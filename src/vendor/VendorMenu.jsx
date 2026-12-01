import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { PharmacyProductThumb } from '../components/PharmacyThumb.jsx'
import { CopyIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getVendorRevision, subscribeVendor } from '../data/vendor.js'
import { resolveVendorType } from '../data/vendorTypes.js'
import {
  addVendorCategory,
  deleteVendorProducts,
  duplicateVendorProduct,
  fetchVendorMenu,
  getVendorMenuCategories,
  getVendorMenuCsvTemplate,
  getVendorMenuProductCount,
  getVendorMenuProducts,
  importVendorProductsFromCsv,
  moveVendorProductsCategory,
  reorderVendorCategories,
  setVendorProductAvailable,
  setVendorProductsAvailable,
  vendorMenuQueryKey,
} from '../data/vendorMenu.js'
import { formatMoney } from '../utils/money.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import { menuCategoryLabel } from '../utils/i18nLabels.js'
import './VendorMenu.css'

function stockLabel(t, product, isPharmacy) {
  if (product.draft) return t('vendor.menu.stock.draft')
  if (!product.available) return t('vendor.menu.stock.unavailable')
  if (isPharmacy) {
    if (product.nearestExpiry) {
      return t('vendor.menu.stock.unitsExpiry', {
        count: product.stockQty,
        date: product.nearestExpiry,
      })
    }
    return t('pharmacy.unitsCount', { count: product.stockQty })
  }
  if (product.stockUnlimited) return t('vendor.menu.stock.unlimited')
  if (product.stockQty <= product.lowStockAt) {
    return t('vendor.menu.stock.low', { count: product.stockQty })
  }
  return t('vendor.menu.stock.qty', { count: product.stockQty })
}

function VendorMenu() {
  const { store } = useOutletContext()
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const vendorType = resolveVendorType(store)
  const isPharmacy = vendorType === 'pharmacy'

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [availability, setAvailability] = useState('all')
  const [selected, setSelected] = useState(() => new Set())
  const [confirmIds, setConfirmIds] = useState(null)
  const [dragCat, setDragCat] = useState(null)
  const [addingCat, setAddingCat] = useState(false)
  const [newCatName, setNewCatName] = useState('')

  const storeId = store?.id
  useQuery({
    queryKey: vendorMenuQueryKey(storeId),
    queryFn: () => fetchVendorMenu(storeId),
    enabled: live && Boolean(storeId),
  })
  const categories = useMemo(
    () => (storeId ? getVendorMenuCategories(storeId) : []),
    [storeId, revision, live],
  )
  const products = useMemo(
    () =>
      storeId
        ? getVendorMenuProducts(storeId, { query, category, availability })
        : [],
    [storeId, query, category, availability, revision, live],
  )
  const totalCount = storeId ? getVendorMenuProductCount(storeId) : 0

  if (!store) return null

  function toggleSelect(id) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    if (selected.size === products.length) setSelected(new Set())
    else setSelected(new Set(products.map((p) => p.id)))
  }

  function onToggleAvailable(product, on) {
    setVendorProductAvailable(storeId, product.id, on)
    showToast(on ? t('vendor.menu.toast.available') : t('vendor.menu.toast.unavailable'))
  }

  function onDuplicate(id) {
    const newId = duplicateVendorProduct(storeId, id)
    if (newId) {
      showToast(t('vendor.menu.toast.duplicated'))
      navigate(`/vendor/menu/${newId}`)
    }
  }

  function onDelete(ids) {
    deleteVendorProducts(storeId, ids)
    setSelected((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.delete(id))
      return next
    })
    setConfirmIds(null)
    showToast(t('vendor.menu.toast.deleted'))
  }

  function onBulkAvailable(on) {
    const ids = [...selected]
    setVendorProductsAvailable(storeId, ids, on)
    showToast(on ? t('vendor.menu.toast.bulkAvailable') : t('vendor.menu.toast.bulkUnavailable'))
  }

  function onBulkCategory(catId) {
    moveVendorProductsCategory(storeId, [...selected], catId)
    showToast(t('vendor.menu.toast.moved'))
  }

  function onCatDrop(targetId) {
    if (!dragCat || dragCat === targetId) return
    const ids = categories.map((c) => c.id)
    const from = ids.indexOf(dragCat)
    const to = ids.indexOf(targetId)
    if (from < 0 || to < 0) return
    ids.splice(from, 1)
    ids.splice(to, 0, dragCat)
    reorderVendorCategories(storeId, ids)
    setDragCat(null)
  }

  function onAddCategory(e) {
    e.preventDefault()
    if (!newCatName.trim()) return
    const id = addVendorCategory(storeId, { label: newCatName.trim() })
    if (id) {
      setCategory(id)
      showToast(t('vendor.menu.toast.categoryAdded'))
    }
    setNewCatName('')
    setAddingCat(false)
  }

  const selectedCount = selected.size

  return (
    <div className="vm-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.menu') }]} />
      <header className="vm-header">
        <div>
          <p className="muted">{t('vendor.menu.count', { count: totalCount })}</p>
        </div>
        <form className="vm-search" onSubmit={(e) => e.preventDefault()}>
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('vendor.menu.search')}
            aria-label={t('vendor.menu.search')}
          />
        </form>
        <label className="vm-filter">
          <span className="visually-hidden">{t('vendor.menu.filterCategory')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">{t('vendor.menu.allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {menuCategoryLabel(c, { tOr, vendorType, locale })}
              </option>
            ))}
          </select>
        </label>
        <label className="vm-filter">
          <span className="visually-hidden">{t('vendor.menu.filterAvailability')}</span>
          <select value={availability} onChange={(e) => setAvailability(e.target.value)}>
            <option value="all">{t('vendor.menu.availability.all')}</option>
            <option value="available">{t('vendor.menu.availability.available')}</option>
            <option value="unavailable">{t('vendor.menu.availability.unavailable')}</option>
          </select>
        </label>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            const blob = new Blob([getVendorMenuCsvTemplate()], { type: 'text/csv;charset=utf-8' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = 'petze-menu-template.csv'
            a.click()
            URL.revokeObjectURL(url)
          }}
        >
          {t('vendor.menu.csvTemplate')}
        </button>
        <label className="btn btn-secondary">
          {t('vendor.menu.csvUpload')}
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => {
                const text = String(reader.result || '')
                if (!text.trim()) {
                  showToast(t('vendor.menu.toast.csvEmpty'))
                  return
                }
                const result = importVendorProductsFromCsv(storeId, text)
                if (result.error === 'empty') {
                  showToast(t('vendor.menu.toast.csvEmpty'))
                  return
                }
                showToast(
                  t('vendor.menu.toast.csvImportedResult', {
                    imported: result.imported,
                    skipped: result.skipped,
                  }),
                )
              }
              reader.readAsText(file)
            }}
          />
        </label>
        <Link to="/vendor/menu/new" className="btn btn-primary">
          <PlusIcon /> {t('vendor.menu.addProduct')}
        </Link>
      </header>

      <div className="vm-cats" role="tablist">
        <button
          type="button"
          role="tab"
          className={category === 'all' ? 'on' : undefined}
          onClick={() => setCategory('all')}
        >
          {t('vendor.menu.all')} <em>{totalCount}</em>
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            className={category === c.id ? 'on' : undefined}
            draggable
            onDragStart={() => setDragCat(c.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => onCatDrop(c.id)}
            onClick={() => setCategory(c.id)}
          >
            {menuCategoryLabel(c, {
              tOr,
              vendorType,
              locale,
            })}{' '}
            <em>{c.count}</em>
          </button>
        ))}
        {addingCat ? (
          <form className="vm-add-cat" onSubmit={onAddCategory}>
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder={t('vendor.menu.categoryName')}
              autoFocus
            />
            <button type="submit" className="btn btn-sm btn-primary">
              {t('common.save')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAddingCat(false)}>
              {t('common.cancel')}
            </button>
          </form>
        ) : (
          <button type="button" className="vm-add-cat-btn" onClick={() => setAddingCat(true)}>
            <PlusIcon /> {t('vendor.menu.addCategory')}
          </button>
        )}
      </div>

      {selectedCount > 0 ? (
        <div className="vm-bulk card">
          <span>{t('vendor.menu.selected', { count: selectedCount })}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => onBulkAvailable(true)}>
            {t('vendor.menu.bulk.available')}
          </button>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => onBulkAvailable(false)}>
            {t('vendor.menu.bulk.unavailable')}
          </button>
          <label className="vm-bulk-cat">
            <span className="visually-hidden">{t('vendor.menu.bulk.category')}</span>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) onBulkCategory(e.target.value)
                e.target.value = ''
              }}
            >
              <option value="" disabled>
                {t('vendor.menu.bulk.category')}
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {menuCategoryLabel(c, {
                    tOr,
                    vendorType,
                    locale,
                  })}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setConfirmIds([...selected])}
          >
            {t('common.delete')}
          </button>
        </div>
      ) : null}

      <div className="vm-table-wrap card">
        <table className="vm-table">
          <thead>
            <tr>
              <th>
                <label className="ds-check">
                  <input
                    type="checkbox"
                    checked={products.length > 0 && selected.size === products.length}
                    onChange={toggleAll}
                    aria-label={t('vendor.menu.selectAll')}
                  />
                  <span className="ds-check-box" aria-hidden="true" />
                </label>
              </th>
              <th>{t('vendor.menu.col.product')}</th>
              <th>{t('vendor.menu.col.category')}</th>
              <th>{t('vendor.menu.col.price')}</th>
              <th>{t('vendor.menu.col.stock')}</th>
              <th>{t('vendor.menu.col.available')}</th>
              <th>{t('vendor.menu.col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  {t('vendor.menu.empty')}
                </td>
              </tr>
            ) : (
              products.map((product) => {
                const cat = categories.find((c) => c.id === product.categoryId)
                return (
                  <tr key={product.id}>
                    <td>
                      <label className="ds-check">
                        <input
                          type="checkbox"
                          checked={selected.has(product.id)}
                          onChange={() => toggleSelect(product.id)}
                          aria-label={product.name}
                        />
                        <span className="ds-check-box" aria-hidden="true" />
                      </label>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="vm-product-cell"
                        onClick={() => navigate(`/vendor/menu/${product.id}`)}
                      >
                        {isPharmacy ? (
                          <PharmacyProductThumb image={product.image} form={product.dosageForm} />
                        ) : (
                          <img src={product.image} alt="" />
                        )}
                        <span>
                          <strong>
                            {locale === 'ar' && product.nameAr ? product.nameAr : product.name}
                          </strong>
                          <em className="muted">
                            {locale === 'ar' ? product.name : product.nameAr || '—'}
                          </em>
                          {product.bestseller ? (
                            <span className="vm-badge">{t('vendor.menu.bestseller')}</span>
                          ) : null}
                          {product.draft ? (
                            <span className="vm-badge draft">{t('vendor.menu.draft')}</span>
                          ) : null}
                        </span>
                      </button>
                    </td>
                    <td>
                      {cat
                        ? menuCategoryLabel(cat, {
                            tOr,
                            vendorType,
                            locale,
                          })
                        : '—'}
                    </td>
                    <td>
                      <strong>{formatMoney(product.customerPrice, locale)}</strong>
                      {product.salePrice ? (
                        <span className="muted vm-old">
                          <s>{formatMoney(product.price, locale)}</s>
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span
                        className={`vm-stock${
                          !product.available
                            ? ' off'
                            : !product.stockUnlimited && product.stockQty <= product.lowStockAt
                              ? ' low'
                              : ''
                        }`}
                      >
                        {stockLabel(t, product, isPharmacy)}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`vm-switch${product.available ? ' on' : ''}`}
                        aria-pressed={product.available}
                        onClick={() => onToggleAvailable(product, !product.available)}
                      >
                        <span />
                      </button>
                    </td>
                    <td>
                      <div className="vm-actions">
                        <Link
                          to={`/vendor/menu/${product.id}`}
                          className="vm-icon-btn"
                          aria-label={t('common.edit')}
                          title={t('common.edit')}
                        >
                          <PencilIcon />
                        </Link>
                        <button
                          type="button"
                          className="vm-icon-btn"
                          aria-label={t('vendor.menu.duplicate')}
                          title={t('vendor.menu.duplicate')}
                          onClick={() => onDuplicate(product.id)}
                        >
                          <CopyIcon />
                        </button>
                        <button
                          type="button"
                          className="vm-icon-btn danger"
                          aria-label={t('common.delete')}
                          title={t('common.delete')}
                          onClick={() => setConfirmIds([product.id])}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {confirmIds ? (
        <div className="vm-modal" role="dialog" aria-modal="true">
          <div className="vm-modal-card card">
            <h3>{t('vendor.menu.deleteTitle')}</h3>
            <p className="muted">{t('vendor.menu.deleteText', { count: confirmIds.length })}</p>
            <div className="vm-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmIds(null)}>
                {t('common.cancel')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => onDelete(confirmIds)}>
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default VendorMenu
