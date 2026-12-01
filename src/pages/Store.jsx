import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useLiveBackend } from '../lib/env.js'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  BagIcon,
  ClockIcon,
  HeartIcon,
  MinusIcon,
  PinIcon,
  PlusIcon,
  ScooterIcon,
  SearchIcon,
  ShareIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  getStoreCart,
  setStoreCart,
  subscribeStoreCart,
} from '../data/storeCart.js'
import { fetchStore, getStore, getStoreReviews, storeQueryKey } from '../data/stores.js'
import { subscribeReviews } from '../data/reviews.js'
import { getActiveVendorOfferLabels, getVendorRevision, subscribeVendor } from '../data/vendor.js'
import '../data/orderBridge.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { shareContent } from '../utils/share.js'
import { formatMoney } from '../utils/money.js'
import { formatHours, optionLabel } from '../utils/i18nLabels.js'
import './Store.css'

function lineKey(productId, options) {
  return `${productId}::${JSON.stringify(options)}`
}

function defaultOptions(item) {
  if (!item) return {}
  if (item.liveOptions) {
    const opts = {}
    if (item.portions?.length) opts.portion = item.portions[0].id
    if (item.weights?.length) opts.weight = item.weights[0].id
    return opts
  }
  if (item.optionType === 'kitchen') {
    return {
      petSize: item.petSizes?.[0] || 'Medium',
      protein: item.proteins?.[0] || 'Chicken',
      portion: item.portions?.[0]?.id || 'single',
    }
  }
  return {
    weight: item.weights?.[0]?.id || '1kg',
  }
}

function unitPrice(item, options) {
  if (!item) return 0
  let price = item.price
  if (item.portions?.length && options.portion) {
    const portion = item.portions.find((p) => p.id === options.portion)
    price += portion?.priceDelta || 0
  }
  if (item.weights?.length && options.weight) {
    const weight = item.weights.find((w) => w.id === options.weight)
    price += weight?.priceDelta || 0
  }
  return price
}

function qtyForProduct(cart, productId) {
  return cart.items
    .filter((line) => line.productId === productId)
    .reduce((sum, line) => sum + line.qty, 0)
}

function StoreSkeleton() {
  const { t } = useLocale()
  return (
    <div className="store-page store-loading" aria-busy="true" aria-label={t('store.loading')}>
      <div className="store-cover skeleton" />
      <div className="store-info card">
        <div className="store-logo skeleton" />
        <div className="skeleton store-skel-title" />
        <div className="skeleton store-skel-line" />
        <div className="skeleton store-skel-line short" />
      </div>
      <div className="store-body">
        <div className="skeleton store-skel-strip" />
        <div className="skeleton store-skel-toggle" />
        <div className="skeleton store-skel-tabs" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="store-skel-row">
            <div className="store-skel-copy">
              <div className="skeleton store-skel-line" />
              <div className="skeleton store-skel-line short" />
              <div className="skeleton store-skel-price" />
            </div>
            <div className="skeleton store-skel-thumb" />
          </div>
        ))}
      </div>
    </div>
  )
}

function OptionChips({ label, value, options, onChange, disabled }) {
  const loc = useLocale()
  return (
    <div className="store-option-group">
      <p className="label">{label}</p>
      <div className="store-option-chips">
        {options.map((option) => {
          const id = typeof option === 'string' ? option : option.id
          const text = optionLabel(typeof option === 'string' ? option : option.label, loc)
          const selected = value === id
          return (
            <button
              key={id}
              type="button"
              className={selected ? 'on' : ''}
              disabled={disabled}
              onClick={() => onChange(id)}
            >
              {text}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Store() {
  const { storeId } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const loc = useLocale()
  const { t, tOr, locale } = loc
  const live = useLiveBackend()
  useSyncExternalStore(subscribeReviews, () => 0, () => 0)
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const money = (amount) => formatMoney(amount, locale)
  const productName = (item) => (locale === 'ar' && item.nameAr ? item.nameAr : item.name)
  const storeQuery = useQuery({
    queryKey: storeQueryKey(storeId),
    queryFn: () => fetchStore(storeId, locale),
    enabled: live && Boolean(storeId),
  })
  const store = live ? storeQuery.data : getStore(storeId)
  const storeReviews = store ? getStoreReviews(store.id) : []
  const offers = useMemo(() => {
    if (!store) return []
    if (live) return store.offers || []
    const fromPromos = getActiveVendorOfferLabels(store.id, locale)
    if (fromPromos.length) return fromPromos
    return store.offers || []
  }, [store, locale, live])

  async function shareStore() {
    const result = await shareContent({ title: store?.name, text: t('placeDetail.shareText', { name: store?.name }), url: window.location.href })
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  const [loading, setLoading] = useState(true)
  const [fulfillment, setFulfillment] = useState('delivery')
  const [saved, setSaved] = useState(false)
  const [activeTab, setActiveTab] = useState('popular')
  const [tabsStuck, setTabsStuck] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [nutritionOpen, setNutritionOpen] = useState(false)

  const cart = useSyncExternalStore(subscribeStoreCart, getStoreCart, getStoreCart)
  const [productSheet, setProductSheet] = useState(null)
  const [sheetQty, setSheetQty] = useState(1)
  const [sheetOptions, setSheetOptions] = useState({})
  const [sheetNote, setSheetNote] = useState('')
  const [pendingAdd, setPendingAdd] = useState(null)
  const [newCartSheet, setNewCartSheet] = useState(false)

  const tabsSentinel = useRef(null)
  const scrollingTo = useRef(false)

  useEffect(() => {
    setFulfillment('delivery')
    setSaved(false)
    setActiveTab('popular')
    setSearchOpen(false)
    setQuery('')
    setProductSheet(null)
    setNewCartSheet(false)
    setPendingAdd(null)
    if (live) {
      setLoading(Boolean(storeQuery.isLoading && !storeQuery.data))
      return undefined
    }
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(timer)
  }, [storeId, live, storeQuery.isLoading, storeQuery.data])

  useEffect(() => {
    if (live) setLoading(Boolean(storeQuery.isLoading && !storeQuery.data))
  }, [live, storeQuery.isLoading, storeQuery.data])

  useEffect(() => {
    if (!tabsSentinel.current) return undefined
    const observer = new IntersectionObserver(
      ([entry]) => setTabsStuck(!entry.isIntersecting),
      { threshold: 0 },
    )
    observer.observe(tabsSentinel.current)
    return () => observer.disconnect()
  }, [loading, storeId])

  useEffect(() => {
    if (!store || loading) return undefined
    const nodes = store.tabs
      .map((tab) => document.getElementById(`menu-${tab.id}`))
      .filter(Boolean)
    if (!nodes.length) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (scrollingTo.current) return
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        if (visible[0]?.target?.id) {
          setActiveTab(visible[0].target.id.replace('menu-', ''))
        }
      },
      { rootMargin: '-140px 0px -55% 0px', threshold: [0.15, 0.35, 0.6] },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [store, loading, query])

  const cartCount = useMemo(
    () => cart.items.reduce((sum, line) => sum + line.qty, 0),
    [cart.items],
  )
  const cartTotal = useMemo(
    () => cart.items.reduce((sum, line) => sum + line.unitPrice * line.qty, 0),
    [cart.items],
  )

  const sheetPrice = productSheet ? unitPrice(productSheet, sheetOptions) * sheetQty : 0

  const visibleSections = useMemo(() => {
    if (!store) return []
    const q = query.trim().toLowerCase()
    if (!q) return store.sections
    return store.sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            productName(item).toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q),
        ),
      }))
      .filter((section) => section.items.length > 0)
  }, [store, query])

  if (loading || (live && storeQuery.isLoading && !store)) {
    return <StoreSkeleton />
  }

  if (!store) {
    return <Navigate to="/order-now" replace />
  }

  function goBack() {
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/order-now')
  }

  function scrollToSection(id) {
    const node = document.getElementById(`menu-${id}`)
    if (!node) return
    setActiveTab(id)
    scrollingTo.current = true
    const top = node.getBoundingClientRect().top + window.scrollY - 108
    window.scrollTo({ top, behavior: 'smooth' })
    window.setTimeout(() => {
      scrollingTo.current = false
    }, 500)
  }

  function openProduct(item) {
    if (item.soldOut) return
    setProductSheet(item)
    setSheetOptions(defaultOptions(item))
    setSheetQty(1)
    setSheetNote('')
    setNutritionOpen(false)
  }

  function bumpProduct(productId, delta) {
    setStoreCart((prev) => {
      const lines = [...prev.items]
      const index = lines.findIndex((line) => line.productId === productId)
      if (index < 0) return prev
      const nextQty = lines[index].qty + delta
      if (nextQty <= 0) {
        lines.splice(index, 1)
      } else {
        lines[index] = { ...lines[index], qty: nextQty }
      }
      return {
        ...prev,
        storeId: lines.length ? prev.storeId : null,
        items: lines,
        promoCode: lines.length ? prev.promoCode : null,
      }
    })
  }

  function commitAdd(item, options, qty, note) {
    const price = unitPrice(item, options)
    const key = lineKey(item.id, options)
    setStoreCart((prev) => {
      const items = [...prev.items]
      const index = items.findIndex((line) => line.key === key)
      if (index >= 0) {
        items[index] = {
          ...items[index],
          qty: items[index].qty + qty,
          note: note || items[index].note,
        }
      } else {
        items.push({
          key,
          productId: item.id,
          productUuid: item.uuid || null,
          name: productName(item),
          image: item.image,
          options,
          note,
          qty,
          unitPrice: price,
          requiresPrescription: Boolean(item.requiresPrescription),
        })
      }
      return { ...prev, storeId: store.id, storeUuid: store.uuid || prev.storeUuid || null, items }
    })
    setProductSheet(null)
    setPendingAdd(null)
    setNewCartSheet(false)
  }

  function requestAdd(item, options, qty, note) {
    if (!store.open) return
    if (cart.storeId && cart.storeId !== store.id && cart.items.length > 0) {
      setPendingAdd({ item, options, qty, note })
      setNewCartSheet(true)
      return
    }
    commitAdd(item, options, qty, note)
  }

  function quickAdd(item) {
    if (!store.open || item.soldOut) return
    const existing = qtyForProduct(cart, item.id)
    if (existing > 0 && (!cart.storeId || cart.storeId === store.id)) {
      bumpProduct(item.id, 1)
      return
    }
    openProduct(item)
  }

  function renderAddControl(item) {
    const qty = qtyForProduct(cart, item.id)
    if (item.soldOut) {
      return <span className="store-sold-tag">{t('store.soldOut')}</span>
    }
    if (!store.open) {
      return (
        <button type="button" className="store-add-btn" disabled aria-label={t('store.storeClosed')}>
          <PlusIcon />
        </button>
      )
    }
    if (qty > 0 && cart.storeId === store.id) {
      return (
        <div className="store-stepper" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            aria-label={t('store.decreaseNamed', { name: productName(item) })}
            onClick={() => bumpProduct(item.id, -1)}
          >
            <MinusIcon />
          </button>
          <span>{qty}</span>
          <button
            type="button"
            aria-label={t('store.increaseNamed', { name: productName(item) })}
            onClick={() => bumpProduct(item.id, 1)}
          >
            <PlusIcon />
          </button>
        </div>
      )
    }
    return (
      <button
        type="button"
        className="store-add-btn"
        aria-label={t('store.addNamed', { name: productName(item) })}
        onClick={(event) => {
          event.stopPropagation()
          quickAdd(item)
        }}
      >
        <PlusIcon />
      </button>
    )
  }

  return (
    <div className={`store-page${store.open ? '' : ' is-closed'}`}>
      <section className="store-cover">
        <img src={store.cover} alt="" />
        <div className="store-cover-fade" aria-hidden="true" />
        <div className="store-cover-top">
          <button
            type="button"
            className="icon-button glass-btn"
            aria-label={t('common.back')}
            onClick={goBack}
          >
            <BackIcon />
          </button>
          <div className="store-cover-actions">
            <button
              type="button"
              className={`icon-button glass-btn${searchOpen ? ' active' : ''}`}
              aria-label={t('store.searchMenu')}
              aria-pressed={searchOpen}
              onClick={() => setSearchOpen((v) => !v)}
            >
              <SearchIcon />
            </button>
            <button
              type="button"
              className={`icon-button glass-btn${saved ? ' on' : ''}`}
              aria-label={saved ? t('store.unsaveStore') : t('store.saveStore')}
              onClick={() => setSaved((v) => !v)}
            >
              <HeartIcon filled={saved} />
            </button>
            <button type="button" className="icon-button glass-btn" aria-label={t('common.share')} onClick={shareStore}>
              <ShareIcon />
            </button>
          </div>
        </div>
      </section>

      <section className="store-info card">
        <img className="store-logo" src={store.logo} alt="" />
        <div className="store-info-head">
          <h1>
            {store.name}
            {store.verified ? (
              <span className="verified" aria-label={t('common.verified')}>
                <VerifiedIcon />
              </span>
            ) : null}
          </h1>
          <p className="caption">
            {tOr(`orders.storeCat.${store.category}`, store.category)} · {tOr(`store.specialty.${store.specialty}`, store.specialty)}
          </p>
        </div>

        <div className="store-meta-row">
          <Link
            to={`/orders/store/${store.id}/reviews`}
            className="store-meta-link"
            aria-label={t('store.ratingAria', { rating: store.rating, count: store.reviews })}
          >
            <StarIcon />
            <span>
              {store.rating} ({store.reviews})
            </span>
          </Link>
          <span>
            <ClockIcon />
            {store.eta.endsWith(' min') ? t('store.eta', { range: store.eta.replace(/\s*min$/, '') }) : store.eta}
          </span>
          <span>
            <ScooterIcon />
            {store.deliveryFeeEgp != null
              ? t('store.deliveryFee', { amount: money(store.deliveryFeeEgp) })
              : store.deliveryFee}
          </span>
          <span>
            <BagIcon />
            {t('store.minOrder', { amount: money(store.minOrder) })}
          </span>
        </div>

        <span className={`store-status ${store.open ? (store.busy ? 'busy' : 'open') : 'closed'}`}>
          {store.open
            ? store.busy
              ? tOr('vendor.status.busy', 'Busy')
              : t('store.openCloses', { time: formatHours(store.closesAt, loc) })
            : store.closedBanner || t('status.closed')}
        </span>
      </section>

      {storeReviews.length ? (
        <section className="store-reviews card" aria-label={t('store.reviews')}>
          <div className="store-reviews-head">
            <h2>{t('store.reviews')}</h2>
            <Link to={`/orders/store/${store.id}/reviews`} className="text-link">
              {t('store.writeReview')}
            </Link>
          </div>
          <ul className="store-reviews-list">
            {storeReviews.slice(0, 3).map((review) => (
              <li key={review.id}>
                <div className="store-review-top">
                  <strong>{review.name}</strong>
                  <span>
                    <StarIcon /> {review.rating}
                  </span>
                </div>
                {review.text ? <p>{review.text}</p> : null}
                {review.reply ? (
                  <div className="store-review-reply">
                    <strong>
                      {t('store.replyFrom', { name: review.storeName || store.name })}
                    </strong>
                    <p>{review.reply}</p>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!store.open ? (
        <div className="store-closed-banner" role="status">
          {store.closedBanner || t('store.closedBanner')}
        </div>
      ) : null}

      <div className="store-body">
        {searchOpen ? (
          <label className="field store-search">
            <SearchIcon />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('store.searchThisMenu')}
              autoFocus
            />
          </label>
        ) : null}

        {offers.length ? (
          <div className="store-offers" aria-label={t('store.offers')}>
            {offers.map((offer) => (
              <span key={offer} className="store-offer-pill">
                {tOr(`store.offer.${offer}`, offer)}
              </span>
            ))}
          </div>
        ) : null}

        <div className="segment store-fulfillment" role="tablist" aria-label={t('store.fulfillment')}>
          <button
            type="button"
            role="tab"
            aria-selected={fulfillment === 'delivery'}
            className={fulfillment === 'delivery' ? 'on' : ''}
            onClick={() => setFulfillment('delivery')}
          >
            {t('store.delivery')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={fulfillment === 'pickup'}
            className={fulfillment === 'pickup' ? 'on' : ''}
            onClick={() => setFulfillment('pickup')}
          >
            {t('store.pickup')}
          </button>
        </div>

        <div ref={tabsSentinel} className="store-tabs-sentinel" aria-hidden="true" />
        <div className={`store-tabs-wrap${tabsStuck ? ' stuck' : ''}`}>
          <div className="store-tabs" role="tablist" aria-label={t('store.menuSections')}>
            {store.tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={activeTab === tab.id ? 'on' : ''}
                onClick={() => scrollToSection(tab.id)}
              >
                {store.category === 'Pharmacy'
                  ? tOr(`pharmacy.cat.${tab.id}`, locale === 'ar' && tab.labelAr ? tab.labelAr : tab.label)
                  : locale === 'ar' && tab.labelAr
                    ? tab.labelAr
                    : tOr(`store.section.${tab.id}`, tab.label)}
              </button>
            ))}
          </div>
        </div>

        {visibleSections.map((section) => (
          <section
            key={section.id}
            id={`menu-${section.id}`}
            className="store-section"
            aria-labelledby={`title-${section.id}`}
          >
            <h2 id={`title-${section.id}`}>
              {store.category === 'Pharmacy'
                ? tOr(
                    `pharmacy.cat.${section.id}`,
                    locale === 'ar' && section.titleAr ? section.titleAr : section.title,
                  )
                : tOr(`store.section.${section.id}`, section.title)}
            </h2>

            {section.layout === 'cards' ? (
              <div className="store-popular-scroller">
                {section.items.map((item) => (
                  <article
                    key={`${section.id}-${item.id}`}
                    className={`store-popular-card${item.soldOut ? ' sold-out' : ''}`}
                  >
                    <button
                      type="button"
                      className="store-popular-hit"
                      onClick={() => openProduct(item)}
                      disabled={item.soldOut}
                    >
                      <div className="store-popular-media">
                        <img src={item.image} alt="" />
                        {item.tags?.[0] ? (
                          <span className="chip chip-info">{tOr(`store.tag.${item.tags[0]}`, item.tags[0])}</span>
                        ) : null}
                      </div>
                      <h3>{productName(item)}</h3>
                      <p className="store-price">
                        {money(item.price)}
                        {item.oldPrice ? <s>{money(item.oldPrice)}</s> : null}
                      </p>
                    </button>
                    {renderAddControl(item)}
                  </article>
                ))}
              </div>
            ) : (
              <div className="store-rows">
                {section.items.map((item) => (
                  <article
                    key={`${section.id}-${item.id}`}
                    className={`store-row${item.soldOut ? ' sold-out' : ''}`}
                  >
                    <button
                      type="button"
                      className="store-row-hit"
                      onClick={() => openProduct(item)}
                      disabled={item.soldOut}
                    >
                      <div className="store-row-copy">
                        <h3>{productName(item)}</h3>
                        <p className="caption">
                          {locale === 'ar' && item.descriptionAr ? item.descriptionAr : item.description}
                        </p>
                        {item.tags?.length ? (
                          <div className="store-item-tags">
                            {item.tags.map((tag) => (
                              <span key={tag} className="chip chip-info">
                                {tOr(`store.tag.${tag}`, tag)}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        <p className="store-price">
                          {money(item.price)}
                          {item.oldPrice ? <s>{money(item.oldPrice)}</s> : null}
                        </p>
                      </div>
                      <div className="store-row-media">
                        <img src={item.image} alt="" />
                      </div>
                    </button>
                    <div className="store-row-add">{renderAddControl(item)}</div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ))}

        {!visibleSections.length ? (
          <p className="caption store-empty-search">{t('store.noItems', { query })}</p>
        ) : null}

        <section className="store-details">
          <h2>{t('store.storeDetails')}</h2>
          <div className="store-details-card card">
            <div className="store-address">
              <div className="store-address-copy">
                <p className="label">{t('store.address')}</p>
                <p>
                  <PinIcon />
                  {store.address}
                </p>
              </div>
              <img className="store-map" src={store.mapImage} alt="" />
            </div>
            <div className="store-hours">
              <p className="label">{t('store.openingHours')}</p>
              {store.hours.map((row) => (
                <div key={row.label} className="store-hours-row">
                  <span>{tOr(`store.hoursLabel.${row.label}`, row.label)}</span>
                  <strong>{formatHours(row.value, loc)}</strong>
                </div>
              ))}
            </div>
            <Link to={`/orders/store/${store.id}/report`} className="text-link store-report">
              {t('store.reportProblem')}
            </Link>
          </div>
        </section>
      </div>

      {cartCount > 0 && cart.storeId === store.id
        ? createPortal(
            <Link
              to="/orders/cart"
              className="store-cart-bar"
              aria-label={t('store.viewCartAria', { count: cartCount, total: money(cartTotal) })}
            >
              <span>{t('store.itemsCount', { count: cartCount })}</span>
              <span>{t('store.viewCart')}</span>
              <span>{money(cartTotal)}</span>
            </Link>,
            document.body,
          )
        : null}

      <BottomSheet
        open={Boolean(productSheet)}
        title=""
        className="store-product-sheet"
        onClose={() => setProductSheet(null)}
      >
        {productSheet ? (
          <>
            <img className="store-sheet-image" src={productSheet.image} alt="" />
            <h2>{productName(productSheet)}</h2>
            <p className="caption">
              {locale === 'ar' && productSheet.descriptionAr
                ? productSheet.descriptionAr
                : productSheet.description}
            </p>
            <p className="store-price store-sheet-price">
              {money(unitPrice(productSheet, sheetOptions))}
              {productSheet.oldPrice ? <s>{money(productSheet.oldPrice)}</s> : null}
            </p>

            {productSheet.liveOptions ? (
              <>
                {productSheet.portions?.length ? (
                  <OptionChips
                    label={t('store.portion')}
                    value={sheetOptions.portion}
                    options={productSheet.portions}
                    disabled={!store.open}
                    onChange={(portion) => setSheetOptions((prev) => ({ ...prev, portion }))}
                  />
                ) : null}
                {productSheet.weights?.length ? (
                  <OptionChips
                    label={t('store.sizeWeight')}
                    value={sheetOptions.weight}
                    options={productSheet.weights}
                    disabled={!store.open}
                    onChange={(weight) => setSheetOptions((prev) => ({ ...prev, weight }))}
                  />
                ) : null}
              </>
            ) : productSheet.optionType === 'kitchen' ? (
              <>
                <OptionChips
                  label={t('store.petSize')}
                  value={sheetOptions.petSize}
                  options={productSheet.petSizes}
                  disabled={!store.open}
                  onChange={(petSize) => setSheetOptions((prev) => ({ ...prev, petSize }))}
                />
                <OptionChips
                  label={t('store.protein')}
                  value={sheetOptions.protein}
                  options={productSheet.proteins}
                  disabled={!store.open}
                  onChange={(protein) => setSheetOptions((prev) => ({ ...prev, protein }))}
                />
                <OptionChips
                  label={t('store.portion')}
                  value={sheetOptions.portion}
                  options={productSheet.portions}
                  disabled={!store.open}
                  onChange={(portion) => setSheetOptions((prev) => ({ ...prev, portion }))}
                />
              </>
            ) : (
              <OptionChips
                label={t('store.sizeWeight')}
                value={sheetOptions.weight}
                options={productSheet.weights}
                disabled={!store.open}
                onChange={(weight) => setSheetOptions((prev) => ({ ...prev, weight }))}
              />
            )}

            <button
              type="button"
              className="store-collapse"
              aria-expanded={nutritionOpen}
              onClick={() => setNutritionOpen((v) => !v)}
            >
              {t('store.ingredients')}
              <span aria-hidden="true">{nutritionOpen ? '−' : '+'}</span>
            </button>
            {nutritionOpen ? (
              <div className="store-nutrition">
                <p>{productSheet.ingredients}</p>
                <p className="caption">{productSheet.nutrition}</p>
              </div>
            ) : null}

            <label className="store-note">
              <span className="label">{t('store.specialNote')}</span>
              <textarea
                rows={2}
                value={sheetNote}
                disabled={!store.open}
                placeholder={t('store.notePlaceholder')}
                onChange={(event) => setSheetNote(event.target.value)}
              />
            </label>

            <div className="store-sheet-footer">
              <div className="store-stepper sheet">
                <button
                  type="button"
                  aria-label={t('store.decreaseQty')}
                  disabled={!store.open || sheetQty <= 1}
                  onClick={() => setSheetQty((q) => Math.max(1, q - 1))}
                >
                  <MinusIcon />
                </button>
                <span>{sheetQty}</span>
                <button
                  type="button"
                  aria-label={t('store.increaseQty')}
                  disabled={!store.open}
                  onClick={() => setSheetQty((q) => q + 1)}
                >
                  <PlusIcon />
                </button>
              </div>
              <button
                type="button"
                className="btn btn-primary store-sheet-add"
                disabled={!store.open}
                onClick={() =>
                  requestAdd(productSheet, sheetOptions, sheetQty, sheetNote.trim())
                }
              >
                {store.open
                  ? t('store.addToCart', { price: money(sheetPrice) })
                  : t('store.closedNow')}
              </button>
            </div>
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={newCartSheet}
        title={t('store.newCartTitle')}
        onClose={() => {
          setNewCartSheet(false)
          setPendingAdd(null)
        }}
      >
        <p className="caption store-newcart-copy">
          {t('store.newCartCopy')}
        </p>
        <div className="sheet-actions-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setNewCartSheet(false)
              setPendingAdd(null)
            }}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!pendingAdd) return
              const { item, options, qty, note } = pendingAdd
              const price = unitPrice(item, options)
              setStoreCart({
                storeId: store.id,
                storeUuid: store.uuid || null,
                promoCode: null,
                items: [
                  {
                    key: lineKey(item.id, options),
                    productId: item.id,
                    productUuid: item.uuid || null,
                    name: productName(item),
                    image: item.image,
                    options,
                    note,
                    qty,
                    unitPrice: price,
                    requiresPrescription: Boolean(item.requiresPrescription),
                  },
                ],
              })
              setProductSheet(null)
              setPendingAdd(null)
              setNewCartSheet(false)
            }}
          >
            {t('store.newCart')}
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default Store
