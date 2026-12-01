import { useQuery } from '@tanstack/react-query'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BagIcon,
  ChevronIcon,
  InfoIcon,
  MinusIcon,
  PlusIcon,
  TicketIcon,
  TrashIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { getPetSummaries } from '../data/pets.js'
import {
  cartTotals,
  clearStoreCart,
  getStoreCart,
  previewCartPromo,
  removeCartLine,
  setCartPromo,
  setStoreCart,
  subscribeStoreCart,
  updateCartLineQty,
} from '../data/storeCart.js'
import { getServiceFeeEgp } from '../data/adminFinance.js'
import { validatePlatformPromo } from '../data/adminCms.js'
import {
  fetchStore,
  formatProductOptions,
  getStore,
  getStoreProduct,
  getStoreSuggestions,
  storeQueryKey,
} from '../data/stores.js'
import { getVendorRevision, subscribeVendor, validateCartPromoCode } from '../data/vendor.js'
import '../data/orderBridge.js'
import { formatMoney } from '../utils/money.js'
import SubHeader from '../components/SubHeader.jsx'
import './Cart.css'

const pets = getPetSummaries()

function defaultOptions(item) {
  if (!item) return {}
  if (item.optionType === 'kitchen') {
    return {
      petSize: item.petSizes?.[0] || 'Medium',
      protein: item.proteins?.[0] || 'Chicken',
      portion: item.portions?.[0]?.id || 'single',
    }
  }
  return { weight: item.weights?.[0]?.id || '1kg' }
}

function unitPrice(item, options) {
  if (!item) return 0
  let price = item.price
  if (item.optionType === 'kitchen') {
    const portion = item.portions?.find((p) => p.id === options.portion)
    price += portion?.priceDelta || 0
  } else {
    const weight = item.weights?.find((w) => w.id === options.weight)
    price += weight?.priceDelta || 0
  }
  return price
}

function lineKey(productId, options) {
  return `${productId}::${JSON.stringify(options)}`
}

function productName(product, line, locale) {
  if (locale === 'ar' && product?.nameAr) return product.nameAr
  return line.name || product?.name || ''
}

function CartRow({ line, product, onBump, onRemove }) {
  const { t, locale } = useLocale()
  const drag = useRef(null)
  const [offset, setOffset] = useState(0)
  const soldOut = Boolean(product?.soldOut)
  const optionsLabel = formatProductOptions(product, line.options)
  const name = productName(product, line, locale)

  function onPointerDown(event) {
    if (event.button === 2) return
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      origin: offset,
      moved: false,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event) {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const dx = event.clientX - state.startX
    if (Math.abs(dx) > 6) state.moved = true
    const next = Math.min(0, Math.max(-88, state.origin + dx))
    setOffset(next)
  }

  function onPointerUp(event) {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    drag.current = null
    setOffset(offset < -44 ? -88 : 0)
  }

  return (
    <div className={`cart-row-shell${soldOut ? ' sold-out' : ''}`}>
      <button
        type="button"
        className="cart-row-delete"
        aria-label={t('cart.removeNamed', { name })}
        onClick={() => onRemove(line.key)}
      >
        <TrashIcon />
      </button>
      <div
        className="cart-row"
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null
          setOffset(0)
        }}
      >
        <img src={line.image} alt="" className="cart-row-img" draggable={false} />
        <div className="cart-row-copy">
          <h3>{name}</h3>
          {optionsLabel ? <p className="caption">{optionsLabel}</p> : null}
          {line.note ? <p className="cart-note">{line.note}</p> : null}
          {soldOut ? (
            <button
              type="button"
              className="chip chip-neutral cart-sold-chip"
              onClick={() => onRemove(line.key)}
            >
              {t('cart.soldOutRemove')}
            </button>
          ) : (
            <p className="cart-price">{formatMoney(line.unitPrice * line.qty, locale)}</p>
          )}
        </div>
        {!soldOut ? (
          <div className="cart-stepper" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              aria-label={
                line.qty <= 1
                  ? t('cart.removeNamed', { name })
                  : t('cart.decreaseNamed', { name })
              }
              onClick={() => onBump(line.key, line.qty - 1)}
            >
              {line.qty <= 1 ? <TrashIcon /> : <MinusIcon />}
            </button>
            <span>{line.qty}</span>
            <button
              type="button"
              aria-label={t('cart.increaseNamed', { name })}
              onClick={() => onBump(line.key, line.qty + 1)}
            >
              <PlusIcon />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function Cart() {
  const navigate = useNavigate()
  const { t, locale } = useLocale()
  const live = useLiveBackend()
  const cart = useSyncExternalStore(subscribeStoreCart, getStoreCart, getStoreCart)
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const storeQuery = useQuery({
    queryKey: storeQueryKey(cart.storeId),
    queryFn: () => fetchStore(cart.storeId, locale),
    enabled: live && Boolean(cart.storeId),
  })
  const store = cart.storeId ? (live ? storeQuery.data : getStore(cart.storeId)) : null

  const [petId, setPetId] = useState(pets[0]?.id || null)
  const [promoDraft, setPromoDraft] = useState('')
  const [promoError, setPromoError] = useState('')
  const [promoSheet, setPromoSheet] = useState(false)
  const [clearSheet, setClearSheet] = useState(false)
  const [deliveryNote, setDeliveryNote] = useState('')
  const [feeInfo, setFeeInfo] = useState(false)

  const { itemCount, subtotal } = useMemo(() => cartTotals(cart), [cart])
  const promoQuery = useQuery({
    queryKey: ['cart-promo-preview', cart.promoCode, store?.uuid || store?.id, subtotal],
    queryFn: () =>
      previewCartPromo(cart.promoCode, {
        storeId: store?.uuid || store?.id,
        subtotal,
      }),
    enabled: live && Boolean(cart.promoCode) && Boolean(store?.id),
  })
  const promo = useMemo(() => {
    if (!cart.promoCode) return null
    if (live) {
      const preview = promoQuery.data
      if (!preview?.ok) return null
      return {
        code: preview.code,
        label: `${preview.code} · −${preview.discountEgp || preview.value}${
          preview.type === 'percent' ? '%' : ' EGP'
        }`,
        type: preview.type,
        value: preview.value,
        maxDiscount: preview.maxDiscount,
        freeDelivery: preview.freeDelivery,
        discountType: preview.discountType,
        source: 'live',
      }
    }
    if (store?.id) {
      const vendor = validateCartPromoCode(store.id, cart.promoCode, subtotal)
      if (vendor.ok) return { ...vendor.promo, source: 'vendor' }
    }
    const platform = validatePlatformPromo(cart.promoCode, subtotal, { storeId: store?.id })
    if (platform.ok) return platform.promo
    return null
  }, [cart.promoCode, store?.id, subtotal, live, promoQuery.data])
  const deliveryFee = store?.deliveryFeeEgp || 0
  const serviceFee = live ? 0 : itemCount > 0 ? getServiceFeeEgp() : 0
  const discount = useMemo(() => {
    if (!promo || subtotal <= 0) return 0
    if (promo.source === 'live' && promoQuery.data?.discountEgp != null && !promo.freeDelivery) {
      return promoQuery.data.discountEgp
    }
    let amount =
      promo.type === 'percent' ? Math.round((subtotal * promo.value) / 100) : Math.min(subtotal, promo.value)
    if (promo.maxDiscount != null) amount = Math.min(amount, promo.maxDiscount)
    if (promo.freeDelivery || promo.discountType === 'free_delivery') {
      return deliveryFee
    }
    return amount
  }, [promo, subtotal, deliveryFee, promoQuery.data])
  const total = Math.max(0, subtotal + deliveryFee + serviceFee - discount)
  const minOrder = store?.minOrder || 0
  const belowMin = itemCount > 0 && subtotal < minOrder
  const amountLeft = Math.max(0, minOrder - subtotal)

  const suggestions = useMemo(() => {
    if (!store) return []
    const exclude = cart.items.map((line) => line.productId)
    return getStoreSuggestions(store.id, exclude, 6)
  }, [store, cart.items])

  function goBack() {
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/order-now')
  }

  function bumpLine(key, qty) {
    updateCartLineQty(key, qty)
  }

  function quickAddSuggestion(item) {
    if (!store || item.soldOut) return
    const options = defaultOptions(item)
    const key = lineKey(item.id, options)
    const price = unitPrice(item, options)
    const existing = cart.items.find((line) => line.key === key)
    if (existing) {
      updateCartLineQty(key, existing.qty + 1)
      return
    }
    setStoreCart((prev) => ({
      ...prev,
      storeId: store.id,
      items: [
        ...prev.items,
        {
          key,
          productId: item.id,
          name: item.name,
          image: item.image,
          options,
          note: '',
          qty: 1,
          unitPrice: price,
        },
      ],
    }))
  }

  async function applyPromo() {
    const code = promoDraft.trim().toUpperCase()
    if (live) {
      const preview = await previewCartPromo(code, {
        storeId: store?.uuid || store?.id,
        subtotal,
      })
      if (!preview?.ok) {
        const err = String(preview?.error || '')
        setPromoError(
          /min order/i.test(err)
            ? t('cart.promoMin', { amount: formatMoney(150, locale) })
            : /expired/i.test(err)
              ? t('cart.promoInactive')
              : t('cart.promoNotFound'),
        )
        return
      }
      setCartPromo(preview.code)
      setPromoError('')
      setPromoSheet(false)
      setPromoDraft('')
      return
    }
    if (store?.id) {
      const result = validateCartPromoCode(store.id, code, subtotal)
      if (result.ok) {
        setCartPromo(result.promo.code)
        setPromoError('')
        setPromoSheet(false)
        setPromoDraft('')
        return
      }
      if (result.error === 'minOrder') {
        setPromoError(t('cart.promoMin', { amount: formatMoney(result.minOrder, locale) }))
        return
      }
      if (result.error === 'inactive' || result.error === 'limit' || result.error === 'unsupported') {
        setPromoError(
          result.error === 'limit'
            ? t('cart.promoLimit')
            : result.error === 'unsupported'
              ? t('cart.promoUnsupported')
              : t('cart.promoInactive'),
        )
        return
      }
    }
    const platform = validatePlatformPromo(code, subtotal, { storeId: store?.id })
    if (!platform.ok) {
      setPromoError(
        platform.error === 'minOrder'
          ? t('cart.promoMin', { amount: formatMoney(platform.minOrder || 0, locale) })
          : t('cart.promoNotFound'),
      )
      return
    }
    setCartPromo(platform.promo.code)
    setPromoError('')
    setPromoSheet(false)
    setPromoDraft('')
  }

  if (!itemCount) {
    return (
      <div className="cart-page cart-empty-page">
        <SubHeader title={t('cart.title')} onBack={goBack} />
        <div className="cart-empty">
          <span className="cart-empty-icon" aria-hidden="true">
            <BagIcon />
          </span>
          <h2>{t('cart.emptyTitle')}</h2>
          <p className="caption">{t('cart.emptyText')}</p>
          <Link to="/order-now" className="btn btn-primary">
            {t('cart.browse')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="cart-page">
      <SubHeader
        title={t('cart.title')}
        onBack={goBack}
        action={
          <button type="button" className="cart-clear" onClick={() => setClearSheet(true)}>
            {t('cart.clear')}
          </button>
        }
      />

      {!store?.open ? (
        <div className="cart-banner" role="status">
          {t('cart.closedBanner')}
        </div>
      ) : null}

      {store ? (
        <section className="cart-store card">
          <img src={store.logo} alt="" className="cart-store-logo" />
          <div className="cart-store-copy">
            <h2>
              {locale === 'ar' && store.nameAr ? store.nameAr : store.name}
              {store.verified ? (
                <span className="verified" aria-label={t('cart.verified')}>
                  <VerifiedIcon />
                </span>
              ) : null}
            </h2>
            <p className="caption">
              {store.eta} · {t('cart.delivery')}
            </p>
          </div>
          <Link to={`/orders/store/${store.id}`} className="btn btn-sm btn-ghost">
            {t('cart.addItems')}
          </Link>
        </section>
      ) : null}

      <section className="cart-items card" aria-label={t('cart.itemsAria')}>
        {cart.items.map((line) => (
          <CartRow
            key={line.key}
            line={line}
            product={getStoreProduct(cart.storeId, line.productId)}
            onBump={bumpLine}
            onRemove={removeCartLine}
          />
        ))}
      </section>

      <section className="cart-pets card" aria-label={t('cart.orderingFor')}>
        <p className="label">{t('cart.orderingFor')}</p>
        <div className="cart-pet-chips">
          {pets.map((pet) => (
            <button
              key={pet.id}
              type="button"
              className={`cart-pet-chip${petId === pet.id ? ' on' : ''}`}
              onClick={() => setPetId(pet.id)}
            >
              <img src={pet.photo} alt="" />
              <span>{pet.name}</span>
            </button>
          ))}
        </div>
      </section>

      {suggestions.length ? (
        <section className="cart-suggest">
          <h2>{t('cart.alsoLike')}</h2>
          <div className="cart-suggest-scroller">
            {suggestions.map((item) => {
              const name = locale === 'ar' && item.nameAr ? item.nameAr : item.name
              return (
                <article key={item.id} className="cart-suggest-card card">
                  <img src={item.image} alt="" />
                  <h3>{name}</h3>
                  <p className="cart-price">{formatMoney(item.price, locale)}</p>
                  <button
                    type="button"
                    className="cart-suggest-add"
                    aria-label={t('cart.addNamed', { name })}
                    onClick={() => quickAddSuggestion(item)}
                  >
                    <PlusIcon />
                  </button>
                </article>
              )
            })}
          </div>
        </section>
      ) : null}

      <section className="cart-promo card">
        {promo ? (
          <div className="cart-promo-applied">
            <span className="chip chip-success">
              {locale === 'ar' && promo.labelAr ? promo.labelAr : promo.label}
            </span>
            <button
              type="button"
              className="text-link"
              aria-label={t('cart.removePromo')}
              onClick={() => setCartPromo(null)}
            >
              ×
            </button>
          </div>
        ) : (
          <button type="button" className="cart-promo-btn" onClick={() => setPromoSheet(true)}>
            <TicketIcon />
            <span>{t('cart.addPromo')}</span>
            <ChevronIcon />
          </button>
        )}
      </section>

      <label className="cart-note-field card">
        <span className="label">{t('cart.deliveryNote')}</span>
        <input
          value={deliveryNote}
          onChange={(event) => setDeliveryNote(event.target.value)}
          placeholder={t('cart.deliveryNotePh')}
        />
      </label>

      <section className="cart-summary card">
        <div className="cart-summary-row">
          <span>{t('cart.subtotal')}</span>
          <strong>{formatMoney(subtotal, locale)}</strong>
        </div>
        <div className="cart-summary-row">
          <span>{t('cart.deliveryFee')}</span>
          <strong>{formatMoney(deliveryFee, locale)}</strong>
        </div>
        <div className="cart-summary-row">
          <span className="cart-fee-label">
            {t('cart.serviceFee')}
            <button
              type="button"
              className="cart-info"
              aria-label={t('cart.serviceFeeAbout')}
              aria-expanded={feeInfo}
              onClick={() => setFeeInfo((v) => !v)}
            >
              <InfoIcon />
            </button>
          </span>
          <strong>{formatMoney(serviceFee, locale)}</strong>
        </div>
        {feeInfo ? <p className="caption cart-fee-tip">{t('cart.serviceFeeTip')}</p> : null}
        {discount > 0 ? (
          <div className="cart-summary-row discount">
            <span>{t('cart.discount')}</span>
            <strong>−{formatMoney(discount, locale)}</strong>
          </div>
        ) : null}
        <div className="cart-summary-divider" aria-hidden="true" />
        <div className="cart-summary-row total">
          <span>{t('cart.total')}</span>
          <strong>{formatMoney(total, locale)}</strong>
        </div>
        {belowMin ? (
          <p className="cart-min-warn" role="status">
            {t('cart.minWarn', { amount: formatMoney(amountLeft, locale) })}
          </p>
        ) : null}
      </section>

      <div className="cart-bar-spacer" aria-hidden="true" />

      <div className="cart-checkout-bar">
        <div className="cart-checkout-total">
          <span className="caption">{t('cart.total')}</span>
          <strong>{formatMoney(total, locale)}</strong>
        </div>
        <Link
          to="/orders/checkout"
          className={`btn btn-primary${belowMin || !store?.open ? ' is-disabled' : ''}`}
          aria-disabled={belowMin || !store?.open}
          onClick={(event) => {
            if (belowMin || !store?.open) event.preventDefault()
          }}
        >
          {t('cart.checkout')}
        </Link>
      </div>

      <BottomSheet open={clearSheet} title={t('cart.clearTitle')} onClose={() => setClearSheet(false)}>
        <p className="caption">{t('cart.clearText')}</p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-secondary" onClick={() => setClearSheet(false)}>
            {t('cart.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              clearStoreCart()
              setClearSheet(false)
            }}
          >
            {t('cart.clear')}
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={promoSheet}
        title={t('cart.addPromo')}
        onClose={() => {
          setPromoSheet(false)
          setPromoError('')
        }}
      >
        <label className="cart-promo-field">
          <span className="label">{t('cart.promoCode')}</span>
          <input
            value={promoDraft}
            onChange={(event) => {
              setPromoDraft(event.target.value)
              setPromoError('')
            }}
            placeholder={t('cart.promoPh')}
            autoCapitalize="characters"
          />
        </label>
        {promoError ? <p className="cart-promo-error">{promoError}</p> : null}
        <button type="button" className="btn btn-primary" onClick={applyPromo}>
          {t('cart.apply')}
        </button>
      </BottomSheet>
    </div>
  )
}

export default Cart
