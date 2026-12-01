import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import { MinusIcon, PlusIcon, SearchIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getKitchenCapacity,
  getVendorRevision,
  setKitchenCapacity,
  subscribeVendor,
} from '../data/vendor.js'
import {
  bulkSetVendorThreshold,
  fetchVendorMenu,
  getVendorInventory,
  getVendorInventorySummary,
  getVendorMenuCategories,
  getVendorStockHistory,
  restockVendorProduct,
  setVendorProductsAvailable,
  setVendorStockQty,
  setVendorStockThreshold,
  vendorMenuQueryKey,
} from '../data/vendorMenu.js'
import { getPharmacyExpiry } from '../data/vendorPharmacy.js'
import { resolveVendorType } from '../data/vendorTypes.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import VendorPharmacyInventory from './VendorPharmacyInventory.jsx'
import './VendorInventory.css'

function formatDate(ms, locale) {
  if (!ms) return '—'
  return new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
  })
}

function VendorInventory() {
  const { store } = useOutletContext()
  const { t, tOr, locale } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  const revision = useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const vendorType = resolveVendorType(store)

  if (vendorType === 'pharmacy') {
    return <VendorPharmacyInventory />
  }

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [stock, setStock] = useState('all')
  const [expiringOnly, setExpiringOnly] = useState(false)
  const [selected, setSelected] = useState(() => new Set())
  const [restockFor, setRestockFor] = useState(null)
  const [restockQty, setRestockQty] = useState('20')
  const [restockNote, setRestockNote] = useState('')
  const [restockDate, setRestockDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [historyFor, setHistoryFor] = useState(null)
  const [bulkThreshold, setBulkThreshold] = useState('')

  const storeId = store?.id
  useQuery({
    queryKey: vendorMenuQueryKey(storeId),
    queryFn: () => fetchVendorMenu(storeId),
    enabled: live && Boolean(storeId),
  })
  const capacity = vendorType === 'kitchen' && storeId ? getKitchenCapacity(storeId) : null
  const categories = useMemo(
    () => (storeId ? getVendorMenuCategories(storeId) : []),
    [storeId, revision],
  )
  const summary = useMemo(
    () => (storeId ? getVendorInventorySummary(storeId) : null),
    [storeId, revision],
  )
  const rows = useMemo(() => {
    let list = storeId ? getVendorInventory(storeId, { query, category, stock }) : []
    if (vendorType === 'pharmacy' && expiringOnly) {
      list = list.filter((row) => {
        const exp = getPharmacyExpiry(row.id)
        return exp && exp.daysLeft <= 30
      })
    }
    return list
  }, [storeId, query, category, stock, revision, vendorType, expiringOnly])
  const history = historyFor && storeId ? getVendorStockHistory(storeId, historyFor.id) : []

  if (!store || !summary) return null

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function bumpQty(row, delta) {
    if (row.stockUnlimited) return
    setVendorStockQty(storeId, row.id, row.stockQty + delta, { type: 'manual' })
  }

  function onRestockSubmit(e) {
    e.preventDefault()
    const ids = Array.isArray(restockFor) ? restockFor : [restockFor]
    ids.forEach((id) =>
      restockVendorProduct(storeId, id, {
        qty: Number(restockQty),
        note: restockNote,
        date: restockDate,
      }),
    )
    setRestockFor(null)
    setRestockNote('')
    showToast(t('vendor.inventory.toast.restocked'))
  }

  function openRestock(ids) {
    setRestockFor(ids)
    setRestockQty('20')
    setRestockNote('')
    setRestockDate(new Date().toISOString().slice(0, 10))
  }

  return (
    <div className="vi-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.inventory') }]} />
      <section className="vi-summary">
        <article className="card">
          <span className="label">{t('vendor.inventory.summary.total')}</span>
          <strong>{summary.total}</strong>
        </article>
        <article className="card">
          <span className="label">{t('vendor.inventory.summary.in')}</span>
          <strong className="ok">{summary.inStock}</strong>
        </article>
        <article className="card">
          <span className="label">{t('vendor.inventory.summary.low')}</span>
          <strong className="warn">{summary.lowStock}</strong>
        </article>
        <article className="card">
          <span className="label">{t('vendor.inventory.summary.out')}</span>
          <strong className="muted-strong">{summary.outOfStock}</strong>
        </article>
      </section>

      {capacity ? (
        <section className="card vi-capacity">
          <h3>{t('vendor.inventory.capacityTitle')}</h3>
          <label>
            <span>{t('vendor.inventory.dailyCap')}</span>
            <input
              type="number"
              min="1"
              value={capacity.dailyCap}
              onChange={(e) =>
                setKitchenCapacity(storeId, { dailyCap: Number(e.target.value) || 1 })
              }
            />
          </label>
          <p className="muted">
            {t('vendor.dash.capacityUsed', {
              used: capacity.usedToday,
              cap: capacity.dailyCap,
            })}
          </p>
          <label className="vs-check">
            <input
              type="checkbox"
              checked={capacity.pauseNew}
              onChange={(e) => setKitchenCapacity(storeId, { pauseNew: e.target.checked })}
            />
            {t('vendor.inventory.pauseNew')}
          </label>
        </section>
      ) : null}

      <div className="vi-toolbar">
        <form className="vi-search" onSubmit={(e) => e.preventDefault()}>
          <SearchIcon />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('vendor.inventory.search')}
            aria-label={t('vendor.inventory.search')}
          />
        </form>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">{t('vendor.menu.allCategories')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {tOr(`vendor.menu.cat.${c.id}`, c.label)}
            </option>
          ))}
        </select>
        <select value={stock} onChange={(e) => setStock(e.target.value)}>
          <option value="all">{t('vendor.inventory.stock.all')}</option>
          <option value="in">{t('vendor.inventory.stock.in')}</option>
          <option value="low">{t('vendor.inventory.stock.low')}</option>
          <option value="out">{t('vendor.inventory.stock.out')}</option>
        </select>
        {vendorType === 'pharmacy' ? (
          <label className="vs-check">
            <input
              type="checkbox"
              checked={expiringOnly}
              onChange={(e) => setExpiringOnly(e.target.checked)}
            />
            {t('vendor.inventory.expiring30')}
          </label>
        ) : null}
      </div>

      {selected.size > 0 ? (
        <div className="vi-bulk card">
          <span>{t('vendor.menu.selected', { count: selected.size })}</span>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => openRestock([...selected])}
          >
            {t('vendor.inventory.bulk.restock')}
          </button>
          <label className="vi-bulk-threshold">
            <input
              type="number"
              min="0"
              value={bulkThreshold}
              onChange={(e) => setBulkThreshold(e.target.value)}
              placeholder={t('vendor.inventory.bulk.threshold')}
            />
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => {
                bulkSetVendorThreshold(storeId, [...selected], bulkThreshold)
                showToast(t('vendor.inventory.toast.threshold'))
              }}
            >
              {t('common.save')}
            </button>
          </label>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              setVendorProductsAvailable(storeId, [...selected], false)
              showToast(t('vendor.menu.toast.bulkUnavailable'))
            }}
          >
            {t('vendor.menu.bulk.unavailable')}
          </button>
        </div>
      ) : null}

      <div className="vi-table-wrap card">
        <table className="vi-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={rows.length > 0 && selected.size === rows.length}
                  onChange={() =>
                    setSelected(
                      selected.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)),
                    )
                  }
                  aria-label={t('vendor.menu.selectAll')}
                />
              </th>
              <th>{t('vendor.inventory.col.product')}</th>
              <th>{t('vendor.inventory.col.sku')}</th>
              <th>{t('vendor.inventory.col.category')}</th>
              <th>{t('vendor.inventory.col.qty')}</th>
              <th>{t('vendor.inventory.col.threshold')}</th>
              <th>{t('vendor.inventory.col.unit')}</th>
              <th>{t('vendor.inventory.col.restocked')}</th>
              <th>{t('vendor.inventory.col.status')}</th>
              <th>{t('vendor.inventory.col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="muted">
                  {t('vendor.inventory.empty')}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const cat = categories.find((c) => c.id === row.categoryId)
                return (
                  <tr key={row.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                      />
                    </td>
                    <td>
                      <button type="button" className="vi-product" onClick={() => setHistoryFor(row)}>
                        <img src={row.image} alt="" />
                        <span>
                          {locale === 'ar' && row.nameAr ? row.nameAr : row.name}
                        </span>
                      </button>
                    </td>
                    <td>
                      <bdi dir="ltr">{row.sku}</bdi>
                    </td>
                    <td>{cat ? tOr(`vendor.menu.cat.${cat.id}`, cat.label) : '—'}</td>
                    <td>
                      {row.stockUnlimited ? (
                        <span className="muted">{t('vendor.menu.stock.unlimited')}</span>
                      ) : (
                        <div className="vi-stepper">
                          <button type="button" aria-label="-" onClick={() => bumpQty(row, -1)}>
                            <MinusIcon />
                          </button>
                          <strong>{row.stockQty}</strong>
                          <button type="button" aria-label="+" onClick={() => bumpQty(row, 1)}>
                            <PlusIcon />
                          </button>
                        </div>
                      )}
                    </td>
                    <td>
                      {row.stockUnlimited ? (
                        '—'
                      ) : (
                        <input
                          className="vi-threshold"
                          type="number"
                          min="0"
                          value={row.lowStockAt}
                          onChange={(e) =>
                            setVendorStockThreshold(storeId, row.id, e.target.value)
                          }
                        />
                      )}
                    </td>
                    <td>{tOr(`vendor.inventory.unit.${row.unit}`, row.unit)}</td>
                    <td>{formatDate(row.lastRestocked, locale)}</td>
                    <td>
                      <span className={`vi-chip ${row.stockStatus}`}>
                        {t(`vendor.inventory.stock.${row.stockStatus}`)}
                      </span>
                    </td>
                    <td>
                      <div className="vi-row-actions">
                        {!row.stockUnlimited ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => openRestock(row.id)}
                          >
                            {t('vendor.inventory.restock')}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => setHistoryFor(row)}
                        >
                          {t('vendor.inventory.history')}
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

      {restockFor ? (
        <div className="vm-modal" role="dialog" aria-modal="true">
          <form className="vm-modal-card card" onSubmit={onRestockSubmit}>
            <h3>{t('vendor.inventory.restockTitle')}</h3>
            <label>
              <span>{t('vendor.inventory.restockQty')}</span>
              <input
                type="number"
                min="1"
                required
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
              />
            </label>
            <label>
              <span>{t('vendor.inventory.restockNote')}</span>
              <input
                value={restockNote}
                onChange={(e) => setRestockNote(e.target.value)}
                placeholder={t('vendor.inventory.restockNotePh')}
              />
            </label>
            <label>
              <span>{t('vendor.inventory.restockDate')}</span>
              <input
                type="date"
                value={restockDate}
                onChange={(e) => setRestockDate(e.target.value)}
              />
            </label>
            <div className="vm-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setRestockFor(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary">
                {t('vendor.inventory.restock')}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {historyFor ? (
        <div className="vi-drawer-overlay" role="dialog" aria-modal="true">
          <button
            type="button"
            className="vi-drawer-backdrop"
            aria-label={t('common.close')}
            onClick={() => setHistoryFor(null)}
          />
          <aside className="vi-drawer">
            <header>
              <div>
                <h3>{t('vendor.inventory.historyTitle')}</h3>
                <p className="muted">
                  {locale === 'ar' && historyFor.nameAr ? historyFor.nameAr : historyFor.name}
                </p>
              </div>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setHistoryFor(null)}>
                {t('common.close')}
              </button>
            </header>
            <ul className="vi-history">
              {history.length === 0 ? (
                <li className="muted">{t('vendor.inventory.historyEmpty')}</li>
              ) : (
                history.map((h) => (
                  <li key={h.id}>
                    <div>
                      <strong>{t(`vendor.inventory.historyType.${h.type}`)}</strong>
                      {h.note ? <span className="muted">{h.note}</span> : null}
                      <em className="muted">{formatDate(h.at, locale)}</em>
                    </div>
                    <span className={h.qty >= 0 ? 'plus' : 'minus'}>
                      {h.qty > 0 ? '+' : ''}
                      {h.qty}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  )
}

export default VendorInventory
