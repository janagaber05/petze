import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  ApplePayIcon,
  CardIcon,
  CheckIcon,
  ChevronIcon,
  InfoIcon,
  PhoneIcon,
  PinIcon,
  PlusIcon,
} from '../components/Icons.jsx'
import {
  addressLabels,
  addressesQueryKey,
  fetchCheckoutAddresses,
  fetchCheckoutPaymentMethods,
  getCheckoutAddresses,
  getCheckoutPaymentMethods,
  getScheduleDays,
  scheduleSlots,
} from '../data/checkout.js'
import CustomerRestrictedNotice from '../components/CustomerRestrictedNotice.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import { canCustomerPost } from '../data/adminUsers.js'
import { useLiveBackend } from '../lib/env.js'
import { fetchStore, getStore, storeQueryKey } from '../data/stores.js'
import { uploadFile } from '../services/storage.service.js'

function checkoutAddressLine(entry, locale, tOr) {
  if (!entry) return ''
  if (entry.area) {
    const localized = formatArea(entry.area, locale, tOr)
    const line = entry.line1 || entry.line || ''
    if (localized && line.includes(entry.area)) return line.replace(entry.area, localized)
    if (localized && !line) {
      return [localized, entry.street, entry.building ? `Building ${entry.building}` : null]
        .filter(Boolean)
        .join(', ')
    }
  }
  return entry.line1 || entry.line || ''
}
import { placeSharedOrder, isAddressInDeliveryArea } from '../data/orderBridge.js'
import { fetchPetSummaries, getPetSummaries, petsQueryKey } from '../data/pets.js'
import { addPaymentCard, saveAddress, subscribeProfile } from '../data/profile.js'
import {
  cartTotals,
  clearStoreCart,
  getStoreCart,
  previewCartPromo,
  subscribeStoreCart,
} from '../data/storeCart.js'
import { getServiceFeeEgp } from '../data/adminFinance.js'
import { validatePlatformPromo } from '../data/adminCms.js'
import { formatProductOptions, getStoreProduct } from '../data/stores.js'
import { validateCartPromoCode } from '../data/vendor.js'
import SubHeader from '../components/SubHeader.jsx'
import './Checkout.css'

const scheduleDays = getScheduleDays()

function allowsContactless(method) {
  return method?.type === 'card' || method?.type === 'apple-pay'
}

function Checkout() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const cart = useSyncExternalStore(subscribeStoreCart, getStoreCart, getStoreCart)
  const mockAddresses = useSyncExternalStore(subscribeProfile, getCheckoutAddresses, getCheckoutAddresses)
  const mockPayments = useSyncExternalStore(
    subscribeProfile,
    getCheckoutPaymentMethods,
    getCheckoutPaymentMethods,
  )
  const addressesQuery = useQuery({
    queryKey: addressesQueryKey,
    queryFn: fetchCheckoutAddresses,
    enabled: live,
  })
  const paymentsQuery = useQuery({
    queryKey: ['checkout-payments'],
    queryFn: fetchCheckoutPaymentMethods,
    enabled: live,
  })
  const storeQuery = useQuery({
    queryKey: storeQueryKey(cart.storeId),
    queryFn: () => fetchStore(cart.storeId, locale),
    enabled: live && Boolean(cart.storeId),
  })
  const addresses = live ? addressesQuery.data || [] : mockAddresses
  const payments = live ? paymentsQuery.data || [] : mockPayments
  const store = cart.storeId ? (live ? storeQuery.data : getStore(cart.storeId)) : null
  const petsQuery = useQuery({
    queryKey: petsQueryKey,
    queryFn: () => fetchPetSummaries(locale),
    initialData: getPetSummaries(),
  })
  const pets = petsQuery.data || []

  const [addressId, setAddressId] = useState(null)
  const [paymentId, setPaymentId] = useState('cash')

  useEffect(() => {
    if (!addressId && addresses[0]?.id) setAddressId(addresses[0].id)
  }, [addresses, addressId])
  useEffect(() => {
    if (!payments.find((p) => p.id === paymentId) && payments[0]) {
      setPaymentId(payments.find((p) => p.type === 'cash')?.id || payments[0].id)
    }
  }, [payments, paymentId])
  const [timing, setTiming] = useState('now')
  const [scheduleDay, setScheduleDay] = useState(scheduleDays[0]?.id || null)
  const [scheduleSlot, setScheduleSlot] = useState(scheduleSlots[4]?.id || null)
  const [contactless, setContactless] = useState(false)
  const [phone, setPhone] = useState(() => getCheckoutAddresses()[0]?.phone || '+20 114 112 0002')
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [feeInfo, setFeeInfo] = useState(false)

  const [addressSheet, setAddressSheet] = useState(false)
  const [newAddressSheet, setNewAddressSheet] = useState(false)
  const [scheduleSheet, setScheduleSheet] = useState(false)
  const [phoneSheet, setPhoneSheet] = useState(false)
  const [cardSheet, setCardSheet] = useState(false)
  const [phoneDraft, setPhoneDraft] = useState(phone)
  const [cardName, setCardName] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [newLabel, setNewLabel] = useState('Home')
  const [newStreet, setNewStreet] = useState('')
  const [newBuilding, setNewBuilding] = useState('')
  const [newDetail, setNewDetail] = useState('')
  const [newPhone, setNewPhone] = useState(() => getCheckoutAddresses()[0]?.phone || '+20 114 112 0002')
  const [addressError, setAddressError] = useState('')

  const [placing, setPlacing] = useState(false)
  const [toast, setToast] = useState('')
  const [success, setSuccess] = useState(null)
  const [rxPetId, setRxPetId] = useState(() => getPetSummaries()?.[0]?.id || '')
  const [rxImage, setRxImage] = useState('')

  useEffect(() => {
    if (!rxPetId && pets[0]?.id) setRxPetId(pets[0].id)
  }, [pets, rxPetId])

  const address = addresses.find((entry) => entry.id === addressId) || addresses[0] || null
  const payment = payments.find((entry) => entry.id === paymentId) || null
  const cartLines = useMemo(() => {
    if (!store) return cart.items || []
    return (cart.items || []).map((line) => {
      const product = getStoreProduct(store.id, line.productId)
      return {
        ...line,
        requiresPrescription: Boolean(product?.requiresPrescription || line.requiresPrescription),
      }
    })
  }, [cart.items, store])

  const needsRx = cartLines.some((line) => line.requiresPrescription)

  const { itemCount, subtotal } = useMemo(() => cartTotals(cart), [cart])
  const promoQuery = useQuery({
    queryKey: ['checkout-promo-preview', cart.promoCode, store?.uuid || store?.id, subtotal],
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
        type: preview.type,
        value: preview.value,
        maxDiscount: preview.maxDiscount,
        freeDelivery: preview.freeDelivery,
        discountType: preview.discountType,
        discountEgp: preview.discountEgp,
        source: 'live',
      }
    }
    if (store?.id) {
      const vendor = validateCartPromoCode(store.id, cart.promoCode, subtotal)
      if (vendor.ok) return vendor.promo
    }
    const platform = validatePlatformPromo(cart.promoCode, subtotal, { storeId: store?.id })
    return platform.ok ? platform.promo : null
  }, [cart.promoCode, store?.id, subtotal, live, promoQuery.data])
  const deliveryFee = store?.deliveryFeeEgp || 0
  const serviceFee = live ? 0 : itemCount > 0 ? getServiceFeeEgp() : 0
  const discount = useMemo(() => {
    if (!promo || subtotal <= 0) return 0
    if (promo.source === 'live' && promo.discountEgp != null && !promo.freeDelivery) {
      return promo.discountEgp
    }
    let amount =
      promo.type === 'percent' ? Math.round((subtotal * promo.value) / 100) : Math.min(subtotal, promo.value)
    if (promo.maxDiscount != null) amount = Math.min(amount, promo.maxDiscount)
    if (promo.freeDelivery || promo.discountType === 'free_delivery') {
      return deliveryFee
    }
    return amount
  }, [promo, subtotal, deliveryFee])
  const total = Math.max(0, subtotal + deliveryFee + serviceFee - discount)
  const outOfZone = live
    ? Boolean(address?.outOfZone)
    : Boolean(address?.outOfZone) ||
      (store && address ? !isAddressInDeliveryArea(store.id, address) : false)
  const paymentOk = !contactless || allowsContactless(payment)
  const rxOk = !needsRx || (Boolean(rxImage) && Boolean(rxPetId || pets?.[0]))
  const closedBlocksNow = Boolean(store?.tempClosed || !store?.open) && timing !== 'schedule'
  const canPlace =
    Boolean(address) && !outOfZone && itemCount > 0 && !placing && paymentOk && rxOk && !closedBlocksNow

  const scheduleLabel = useMemo(() => {
    const day = scheduleDays.find((entry) => entry.id === scheduleDay)
    const slot = scheduleSlots.find((entry) => entry.id === scheduleSlot)
    if (!day || !slot) return 'Schedule'
    return `${day.label} · ${slot.label}`
  }, [scheduleDay, scheduleSlot])

  if (!itemCount && !success) {
    return <Navigate to="/orders/cart" replace />
  }

  function goBack() {
    if (success) {
      navigate('/')
      return
    }
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/orders/cart')
  }

  function showToast(message) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  function selectAddress(id) {
    setAddressId(id)
    const next = addresses.find((entry) => entry.id === id)
    if (next?.phone) setPhone(next.phone)
    setAddressSheet(false)
  }

  function openNewAddress() {
    setNewLabel('Home')
    setNewStreet('')
    setNewBuilding('')
    setNewDetail('')
    setNewPhone(phone || '+20 114 112 0002')
    setAddressError('')
    setAddressSheet(false)
    setNewAddressSheet(true)
  }

  function saveNewAddress() {
    const street = newStreet.trim()
    const building = newBuilding.trim()
    if (!street || !building) {
      setAddressError('Add street and building / apartment')
      return
    }
    const saved = saveAddress({
      label: newLabel,
      area: street.includes(',') ? street.split(',')[0].trim() : street,
      street,
      building,
      floor: '',
      apartment: '',
      landmark: newDetail.trim(),
      isDefault: addresses.length === 0,
      mapImage: '/photos/food.jpg',
      phone: newPhone.trim() || phone,
      outOfZone: false,
    })
    setAddressId(saved.id)
    setPhone(saved.phone)
    setNewAddressSheet(false)
    setAddressError('')
  }

  function saveCard() {
    const digits = cardNumber.replace(/\s/g, '')
    if (digits.length < 4) return
    const next = addPaymentCard({
      number: digits,
      expiry: cardExpiry,
      name: cardName,
    })
    if (!next) return
    setPaymentId(next.id)
    setCardSheet(false)
    setCardName('')
    setCardNumber('')
    setCardExpiry('')
    setCardCvv('')
  }

  async function placeOrder() {
    if (!canPlace || !canCustomerPost()) return
    if (payment?.type === 'wallet' && total > (payment.balance || 0)) {
      showToast(t('checkout.paymentFailedWallet'))
      return
    }

    setPlacing(true)
    try {
      const pet = pets?.find((p) => p.id === rxPetId) || pets?.[0] || null
      const result = await placeSharedOrder({
        storeId: store.id,
        cart: { ...cart, items: cartLines },
        address,
        phone,
        payment,
        timing: store.open || timing === 'schedule' ? timing : 'schedule',
        scheduleLabel,
        contactless,
        riderNote: '',
        pet: pet
          ? {
              id: pet.id || pet.uuid,
              name: pet.name,
              species: pet.species || pet.type || 'Dog',
              weightKg: pet.weightKg || 0,
            }
          : null,
        promo: promo ? { ...promo, code: promo.code || cart.promoCode } : cart.promoCode
          ? { code: cart.promoCode }
          : null,
        totals: { subtotal, deliveryFee, serviceFee, discount, total },
        prescriptionImage: rxImage,
      })
      clearStoreCart()
      if (!result) {
        showToast(t('checkout.placeFailed'))
        return
      }
      const serverTotal = result.totals?.total
      setSuccess({
        orderId: result.orderId,
        number: result.number || result.orderId,
        eta: result.eta,
        needsRx,
        total: serverTotal != null ? serverTotal : total,
      })
    } catch (err) {
      const code = err?.code || ''
      const msg =
        code === 'store_closed'
          ? t('checkout.storeClosed') || 'Store is closed'
          : code === 'below_minimum'
            ? t('checkout.belowMin') || 'Below minimum order'
            : code === 'out_of_zone'
              ? t('checkout.outOfZone') || 'Address out of delivery zone'
              : code === 'promo_invalid'
                ? t('checkout.promoInvalid') || 'Promo code is invalid'
                : code === 'insufficient_wallet'
                  ? t('checkout.paymentFailedWallet')
                  : code === 'out_of_stock'
                    ? t('checkout.outOfStock') || 'An item is out of stock'
                    : err?.message || t('checkout.placeFailed')
      showToast(msg)
    } finally {
      setPlacing(false)
    }
  }

  if (success) {
    return (
      <div className="checkout-page checkout-success">
        <div className="checkout-success-card">
          <span className="checkout-success-icon" aria-hidden="true">
            <CheckIcon />
          </span>
          <h1>{t('checkout.placedTitle')}</h1>
          <p className="caption">
            {timing === 'now'
              ? t('checkout.arrivingIn', { eta: success.eta })
              : t('checkout.scheduledFor', { eta: success.eta })}
          </p>
          {success.needsRx ? (
            <p className="caption">{t('checkout.rxPendingNote')}</p>
          ) : null}
          <p className="caption checkout-order-id">
            {t('checkout.orderId', { id: success.number || success.orderId })}
          </p>
          <Link to={`/orders/track/${success.orderId}`} className="btn btn-primary">
            {t('checkout.trackOrder')}
          </Link>
          <Link to="/" className="btn btn-ghost">
            {t('checkout.backHome')}
          </Link>
        </div>
      </div>
    )
  }

  if (!canCustomerPost()) {
    return (
      <div className="checkout-page">
        <SubHeader title={t('checkout.title')} onBack={goBack} />
        <CustomerRestrictedNotice actionKey="admin.restrict.checkout" />
      </div>
    )
  }

  return (
    <div className="checkout-page">
      <SubHeader title={t('checkout.title')} onBack={goBack} />

      {store?.closedBanner || store?.tempClosed ? (
        <p className="checkout-closed-banner" role="status">
          {store.closedBanner || t('checkout.closedNow')}
          {store.scheduleAllowed ? ` · ${t('checkout.scheduleAllowed')}` : null}
        </p>
      ) : null}

      {needsRx ? (
        <section className="checkout-card checkout-rx">
          <h2>{t('checkout.rxTitle')}</h2>
          <p className="caption">{t('checkout.rxSub')}</p>
          <label className="checkout-rx-upload">
            <span>{rxImage ? t('checkout.rxUploaded') : t('checkout.rxUpload')}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  const uploaded = await uploadFile('prescription', file)
                  setRxImage(uploaded.url || uploaded.key || '')
                } catch (err) {
                  setToast(err?.message || 'Upload failed')
                }
              }}
            />
          </label>
          {rxImage ? (
            <img src={rxImage} alt="" className="checkout-rx-preview" />
          ) : null}
          <label>
            <span className="caption">{t('checkout.rxPet')}</span>
            {petsQuery.isLoading ? <p className="muted">Loading…</p> : null}
            {petsQuery.isError ? <p className="muted">Couldn’t load pets.</p> : null}
            <select value={rxPetId} onChange={(e) => setRxPetId(e.target.value)}>
              {(pets || []).map((pet) => (
                <option key={pet.id} value={pet.id}>
                  {pet.name}
                </option>
              ))}
              {!(pets || []).length ? <option value="">{t('checkout.rxNoPets')}</option> : null}
            </select>
          </label>
        </section>
      ) : null}

      <nav className="checkout-steps" aria-label="Checkout progress">
        <span className="done">
          Cart <CheckIcon />
        </span>
        <span className="sep" aria-hidden="true">
          ·
        </span>
        <span className="on">Checkout</span>
        <span className="sep" aria-hidden="true">
          ·
        </span>
        <span>Track</span>
      </nav>

      {outOfZone ? (
        <div className="checkout-banner" role="status">
          This store doesn&apos;t deliver to this address
        </div>
      ) : null}

      {address ? (
        <section className="checkout-address card">
          <div className="checkout-map">
            <img src={address.mapImage} alt="" />
            <span className="checkout-pin" aria-hidden="true">
              <PinIcon />
            </span>
          </div>
          <div className="checkout-address-body">
            <div className="checkout-address-copy">
              <span className="chip chip-info">{address.label}</span>
              <h2>{checkoutAddressLine(address, locale, tOr)}</h2>
              <p className="caption">{address.detail}</p>
            </div>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAddressSheet(true)}>
              Change
            </button>
          </div>
        </section>
      ) : (
        <button
          type="button"
          className="checkout-address-empty"
          onClick={() => setAddressSheet(true)}
        >
          <PlusIcon />
          Add delivery address
        </button>
      )}

      <section className="checkout-timing">
        <h2 className="checkout-section-title">Delivery time</h2>
        <div className="segment" role="tablist" aria-label="Delivery time">
          <button
            type="button"
            role="tab"
            aria-selected={timing === 'now'}
            className={timing === 'now' ? 'on' : ''}
            onClick={() => setTiming('now')}
          >
            Now ({store?.eta || '25–35 min'})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={timing === 'schedule'}
            className={timing === 'schedule' ? 'on' : ''}
            onClick={() => {
              setTiming('schedule')
              setScheduleSheet(true)
            }}
          >
            {timing === 'schedule' ? scheduleLabel : 'Schedule'}
          </button>
        </div>
      </section>

      <section className="checkout-contact card">
        <div className="checkout-contact-row">
          <span className="checkout-contact-icon" aria-hidden="true">
            <PhoneIcon />
          </span>
          <strong>{phone}</strong>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setPhoneDraft(phone)
              setPhoneSheet(true)
            }}
          >
            Edit
          </button>
        </div>
        <div className="checkout-toggle-block">
          <label className="checkout-toggle-row">
            <span>Contactless delivery (leave at door)</span>
            <button
              type="button"
              className={`toggle${contactless ? ' on' : ''}`}
              role="switch"
              aria-checked={contactless}
              onClick={() => {
                setContactless((on) => {
                  const next = !on
                  if (next) {
                    const current = payments.find((entry) => entry.id === paymentId)
                    if (!allowsContactless(current)) {
                      const fallback =
                        payments.find((entry) => entry.type === 'card') ||
                        payments.find((entry) => entry.type === 'apple-pay')
                      if (fallback) setPaymentId(fallback.id)
                    }
                  }
                  return next
                })
              }}
            >
              <span className="toggle-knob" />
            </button>
          </label>
          {contactless ? (
            <p className="caption checkout-contactless-hint">
              Contactless requires Card or Apple Pay — cash on delivery isn’t available.
            </p>
          ) : null}
        </div>
      </section>

      <section className="checkout-payment card" aria-label="Payment method">
        <h2 className="checkout-section-title inset">Payment method</h2>
        <div className="checkout-pay-list">
          {payments.map((method) => {
            const blocked = contactless && !allowsContactless(method)
            return (
            <button
              key={method.id}
              type="button"
              className={`checkout-pay-row${paymentId === method.id ? ' on' : ''}${blocked ? ' is-disabled' : ''}`}
              disabled={blocked}
              onClick={() => {
                if (blocked) return
                setPaymentId(method.id)
              }}
            >
              <span className={`checkout-radio${paymentId === method.id ? ' on' : ''}`} aria-hidden="true" />
              <span className="checkout-pay-copy">
                <strong>{method.title}</strong>
                {method.subtitle ? <span className="caption">{method.subtitle}</span> : null}
                {blocked ? (
                  <span className="caption checkout-pay-block-note">Not available for contactless</span>
                ) : null}
              </span>
              {method.type === 'card' || method.type === 'apple-pay' ? (
                <span className="checkout-pay-badge" aria-hidden="true">
                  {method.type === 'apple-pay' ? <ApplePayIcon /> : <CardIcon />}
                </span>
              ) : null}
            </button>
            )
          })}
          <button type="button" className="checkout-pay-row add" onClick={() => setCardSheet(true)}>
            <span className="checkout-pay-add" aria-hidden="true">
              <PlusIcon />
            </span>
            <strong>Add card</strong>
          </button>
        </div>
      </section>

      <section className="checkout-summary card">
        <button
          type="button"
          className="checkout-summary-head"
          aria-expanded={summaryOpen}
          onClick={() => setSummaryOpen((v) => !v)}
        >
          <img src={store?.logo} alt="" className="checkout-store-logo" />
          <div className="checkout-summary-copy">
            <strong>{store?.name}</strong>
            <span className="caption">
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </span>
          </div>
          <span className={`checkout-chev${summaryOpen ? ' open' : ''}`} aria-hidden="true">
            <ChevronIcon />
          </span>
        </button>

        {summaryOpen ? (
          <ul className="checkout-item-list">
            {cart.items.map((line) => {
              const product = getStoreProduct(cart.storeId, line.productId)
              const options = formatProductOptions(product, line.options)
              return (
                <li key={line.key}>
                  <span>
                    {line.qty}× {line.name}
                    {options ? <em> · {options}</em> : null}
                  </span>
                  <strong>{line.unitPrice * line.qty} EGP</strong>
                </li>
              )
            })}
          </ul>
        ) : null}

        <div className="checkout-totals">
          <div className="checkout-total-row">
            <span>Subtotal</span>
            <strong>{subtotal} EGP</strong>
          </div>
          <div className="checkout-total-row">
            <span>Delivery fee</span>
            <strong>{deliveryFee} EGP</strong>
          </div>
          <div className="checkout-total-row">
            <span className="checkout-fee-label">
              Service fee
              <button
                type="button"
                className="checkout-info"
                aria-label="About service fee"
                aria-expanded={feeInfo}
                onClick={() => setFeeInfo((v) => !v)}
              >
                <InfoIcon />
              </button>
            </span>
            <strong>{serviceFee} EGP</strong>
          </div>
          {feeInfo ? (
            <p className="caption checkout-fee-tip">Helps cover support and payment processing.</p>
          ) : null}
          {discount > 0 ? (
            <div className="checkout-total-row discount">
              <span>Discount</span>
              <strong>−{discount} EGP</strong>
            </div>
          ) : null}
          <div className="checkout-total-divider" aria-hidden="true" />
          <div className="checkout-total-row total">
            <span>Total</span>
            <strong>{total} EGP</strong>
          </div>
        </div>
      </section>

      <p className="checkout-terms">By placing this order you agree to Petze&apos;s Terms.</p>

      <div className="checkout-bar-spacer" aria-hidden="true" />

      <div className="checkout-bar">
        <div className="checkout-bar-total">
          <span className="caption">Total</span>
          <strong>{total} EGP</strong>
        </div>
        <button
          type="button"
          className={`btn btn-primary${canPlace ? '' : ' is-disabled'}`}
          disabled={!canPlace}
          onClick={placeOrder}
        >
          {placing ? <span className="checkout-spinner" aria-hidden="true" /> : null}
          {placing ? t('checkout.placing') : t('checkout.placeOrder')}
        </button>
      </div>

      {toast ? (
        <div className="checkout-toast" role="status">
          {toast}
        </div>
      ) : null}

      <BottomSheet open={addressSheet} title="Delivery address" onClose={() => setAddressSheet(false)}>
        <div className="checkout-sheet-list">
          {addresses.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`checkout-sheet-row${addressId === entry.id ? ' on' : ''}`}
              onClick={() => selectAddress(entry.id)}
            >
              <span className={`checkout-radio${addressId === entry.id ? ' on' : ''}`} />
              <span>
                <strong>
                  {entry.label}
                  {entry.outOfZone ? ' · Outside zone' : ''}
                </strong>
                <span className="caption">{checkoutAddressLine(entry, locale, tOr)}</span>
              </span>
            </button>
          ))}
          <button type="button" className="checkout-sheet-row add" onClick={openNewAddress}>
            <PlusIcon />
            <strong>Add new address</strong>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={newAddressSheet}
        title="Add new address"
        onClose={() => setNewAddressSheet(false)}
      >
        <p className="label">Label</p>
        <div className="checkout-chip-row wrap">
          {addressLabels.map((label) => (
            <button
              key={label}
              type="button"
              className={newLabel === label ? 'on' : ''}
              onClick={() => setNewLabel(label)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="checkout-field">
          <span className="label">Street / area</span>
          <input
            value={newStreet}
            onChange={(event) => {
              setNewStreet(event.target.value)
              setAddressError('')
            }}
            placeholder="Maadi, St. 9"
          />
        </label>
        <label className="checkout-field">
          <span className="label">Building / apartment</span>
          <input
            value={newBuilding}
            onChange={(event) => {
              setNewBuilding(event.target.value)
              setAddressError('')
            }}
            placeholder="Building 12, Apt 4"
          />
        </label>
        <label className="checkout-field">
          <span className="label">Floor / landmark</span>
          <input
            value={newDetail}
            onChange={(event) => setNewDetail(event.target.value)}
            placeholder="Floor 4 · Near the bakery"
          />
        </label>
        <label className="checkout-field">
          <span className="label">Contact phone</span>
          <input
            value={newPhone}
            onChange={(event) => setNewPhone(event.target.value)}
            inputMode="tel"
          />
        </label>
        {addressError ? <p className="checkout-address-error">{addressError}</p> : null}
        <button type="button" className="btn btn-primary" onClick={saveNewAddress}>
          Save address
        </button>
      </BottomSheet>

      <BottomSheet
        open={scheduleSheet}
        title="Schedule delivery"
        onClose={() => setScheduleSheet(false)}
      >
        <p className="label">Day</p>
        <div className="checkout-chip-row">
          {scheduleDays.map((day) => (
            <button
              key={day.id}
              type="button"
              className={scheduleDay === day.id ? 'on' : ''}
              onClick={() => setScheduleDay(day.id)}
            >
              {day.label}
            </button>
          ))}
        </div>
        <p className="label checkout-slot-label">Time</p>
        <div className="checkout-chip-row wrap">
          {scheduleSlots.map((slot) => (
            <button
              key={slot.id}
              type="button"
              className={scheduleSlot === slot.id ? 'on' : ''}
              onClick={() => setScheduleSlot(slot.id)}
            >
              {slot.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setTiming('schedule')
            setScheduleSheet(false)
          }}
        >
          Confirm time
        </button>
      </BottomSheet>

      <BottomSheet open={phoneSheet} title="Contact phone" onClose={() => setPhoneSheet(false)}>
        <label className="checkout-field">
          <span className="label">Phone number</span>
          <input
            value={phoneDraft}
            onChange={(event) => setPhoneDraft(event.target.value)}
            inputMode="tel"
          />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setPhone(phoneDraft.trim() || phone)
            setPhoneSheet(false)
          }}
        >
          Save
        </button>
      </BottomSheet>

      <BottomSheet open={cardSheet} title="Add card" onClose={() => setCardSheet(false)}>
        <label className="checkout-field">
          <span className="label">Name on card</span>
          <input value={cardName} onChange={(event) => setCardName(event.target.value)} />
        </label>
        <label className="checkout-field">
          <span className="label">Card number</span>
          <input
            value={cardNumber}
            onChange={(event) => setCardNumber(event.target.value)}
            inputMode="numeric"
            placeholder="•••• •••• •••• 4417"
          />
        </label>
        <div className="checkout-field-row">
          <label className="checkout-field">
            <span className="label">Expiry</span>
            <input
              value={cardExpiry}
              onChange={(event) => setCardExpiry(event.target.value)}
              placeholder="MM/YY"
            />
          </label>
          <label className="checkout-field">
            <span className="label">CVV</span>
            <input
              value={cardCvv}
              onChange={(event) => setCardCvv(event.target.value)}
              inputMode="numeric"
              placeholder="•••"
            />
          </label>
        </div>
        <button type="button" className="btn btn-primary" onClick={saveCard}>
          Save card
        </button>
      </BottomSheet>
    </div>
  )
}

export default Checkout
