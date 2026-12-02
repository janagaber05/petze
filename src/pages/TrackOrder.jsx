import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  BagIcon,
  ChatIcon,
  CheckIcon,
  ChevronIcon,
  HelpIcon,
  PhoneIcon,
  PinIcon,
  ScooterIcon,
  StarIcon,
  StoreIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import TrackMap from '../components/TrackMap.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { cancelCustomerOrder } from '../data/orderBridge.js'
import {
  fetchMyOrder,
  getMyOrder,
  myOrderQueryKey,
  rateMyOrder,
  subscribeMyOrders,
} from '../data/myOrders.js'
import {
  cancelReasons,
  formatTrackClock,
  fromMyOrder,
  getTrackOrder,
  helpTopics,
  statusCopy,
  statusTimeline,
  stepIndex,
  storeRatingChips,
  trackSteps,
} from '../data/trackOrder.js'
import SubHeader from '../components/SubHeader.jsx'
import { subscribeChannel } from '../services/realtime.service.js'
import './TrackOrder.css'

const COLLAPSED = 0.46
const EXPANDED = 0.88

function TrackOrder() {
  const params = useParams()
  const orderId = params.orderId || params.id
  const navigate = useNavigate()
  const { t, locale } = useLocale()
  const liveBackend = useLiveBackend()
  useSyncExternalStore(subscribeMyOrders, () => getMyOrder(orderId)?.status || '', () => '')
  const orderQuery = useQuery({
    queryKey: myOrderQueryKey(orderId),
    queryFn: () => fetchMyOrder(orderId),
    enabled: liveBackend && Boolean(orderId),
  })

  useEffect(() => {
    if (!liveBackend || !orderId) return undefined
    return subscribeChannel(`order:${orderId}`, {
      privateChannel: true,
      changes: [
        { event: '*', table: 'orders', filter: `id=eq.${orderId}` },
        { event: 'INSERT', table: 'order_status_history', filter: `order_id=eq.${orderId}` },
      ],
      broadcastEvent: ['INSERT', 'UPDATE'],
      onBroadcast: () => {},
      invalidateKeys: [myOrderQueryKey(orderId), ['my-orders']],
    })
  }, [liveBackend, orderId])
  const liveMine = liveBackend ? orderQuery.data || getMyOrder(orderId) : getMyOrder(orderId)
  const base = useMemo(() => {
    if (liveMine) return fromMyOrder(liveMine)
    if (liveBackend) {
      return {
        id: orderId,
        number: '',
        storeId: '',
        storeName: '',
        storeLogo: '/photos/seller1.jpg',
        storeVerified: false,
        status: 'placed',
        customerStatus: 'placed',
        statusLabel: 'Loading…',
        etaMinutes: 0,
        etaClock: '',
        deliveredAt: '',
        delayed: false,
        contactless: false,
        address: { label: '', line: '', detail: '' },
        riderNote: '',
        paymentMethod: '',
        rider: null,
        items: [],
        totals: { subtotal: 0, deliveryFee: 0, serviceFee: 0, discount: 0, total: 0 },
        live: true,
      }
    }
    return getTrackOrder(orderId)
  }, [
    orderId,
    liveBackend,
    liveMine,
    liveMine?.status,
    liveMine?.eta,
    liveMine?.statusLabel,
    liveMine?.prepMin,
    liveMine?.etaAtMs,
    liveMine?.deliveredAtMs,
    liveMine?.deliveredAt,
  ])
  const isLive = Boolean(base.live || liveMine)

  const [status, setStatus] = useState(base.status)
  const [etaMinutes, setEtaMinutes] = useState(base.etaMinutes)
  const [etaClock, setEtaClock] = useState(base.etaClock)
  const [delayed, setDelayed] = useState(Boolean(base.delayed))
  const [sheetExpanded, setSheetExpanded] = useState(false)
  const [sheetHeight, setSheetHeight] = useState(COLLAPSED)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState(null)
  const [cancelled, setCancelled] = useState(base.customerStatus === 'cancelled' || liveMine?.status === 'cancelled')
  const [storeStars, setStoreStars] = useState(0)
  const [riderStars, setRiderStars] = useState(0)
  const [storeChips, setStoreChips] = useState([])
  const [comment, setComment] = useState('')
  const [riderProgress, setRiderProgress] = useState(base.status === 'on_the_way' ? 0.35 : 0)

  const dragRef = useRef(null)
  const sheetRef = useRef(null)
  const stickyArrivalMs = useRef(null)

  if (base.status === 'on_the_way') {
    if (base.etaAtMs) stickyArrivalMs.current = base.etaAtMs
    else if (!stickyArrivalMs.current) {
      stickyArrivalMs.current = Date.now() + (base.etaMinutes || 15) * 60 * 1000
    }
  } else if (base.status !== 'on_the_way') {
    stickyArrivalMs.current = null
  }

  const deliveredClock =
    base.deliveredAtMs
      ? formatTrackClock(base.deliveredAtMs, locale)
      : base.deliveredAt || ''
  const arrivalClock = stickyArrivalMs.current
    ? formatTrackClock(stickyArrivalMs.current, locale)
    : etaClock || base.etaClock || ''

  useEffect(() => {
    setStatus(base.status)
    setEtaMinutes(base.etaMinutes)
    setEtaClock(base.etaAtMs ? formatTrackClock(base.etaAtMs, locale) : base.etaClock)
    setDelayed(Boolean(base.delayed))
    if (base.customerStatus === 'cancelled' || liveMine?.status === 'cancelled') setCancelled(true)
    if (base.status === 'on_the_way') setRiderProgress((p) => Math.max(p, 0.2))
    if (base.status === 'delivered') setRiderProgress(1)
  }, [
    base.status,
    base.etaMinutes,
    base.etaClock,
    base.etaAtMs,
    base.delayed,
    base.customerStatus,
    liveMine?.status,
    locale,
  ])

  const order = {
    ...base,
    status,
    etaMinutes,
    etaClock: arrivalClock,
    deliveredAt: deliveredClock || base.deliveredAt,
    delayed,
  }
  const copy = statusCopy(order)
  const etaCaption =
    status === 'preparing' || status === 'placed'
      ? t('track.estimatedReady', { min: etaMinutes || 15 })
      : status === 'on_the_way'
        ? t('track.estimatedArrival', { time: arrivalClock })
        : null
  const activeStep = stepIndex(status === 'delayed' ? 'on_the_way' : status)
  const showRider = status === 'on_the_way' || status === 'delivered'
  const mapFaded = status === 'delivered' || cancelled

  useEffect(() => {
    if (isLive) return undefined
    if (base.status === 'delivered') {
      setRiderProgress(1)
      return undefined
    }
    const startAt = base.status === 'placed' ? 0 : statusTimeline.findIndex((s) => s.status === base.status)
    const offset = startAt > 0 ? statusTimeline[startAt].at : 0
    const timers = statusTimeline
      .filter((entry) => entry.at >= offset)
      .map((entry) =>
        window.setTimeout(
          () => {
            if (entry.status === 'delayed') {
              setDelayed(true)
              setEtaMinutes(entry.etaMinutes)
              setEtaClock(entry.etaClock)
              return
            }
            if (entry.delayed === false) setDelayed(false)
            setStatus(entry.status)
            setEtaMinutes(entry.etaMinutes)
            setEtaClock(entry.etaClock)
            if (entry.status === 'on_the_way') setRiderProgress((prev) => Math.max(prev, 0.2))
            if (entry.status === 'delivered') setRiderProgress(1)
          },
          Math.max(0, entry.at - offset),
        ),
      )
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [base.status, orderId, isLive])

  useEffect(() => {
    if (status !== 'on_the_way') return undefined
    const id = window.setInterval(() => {
      setRiderProgress((prev) => Math.min(0.92, prev + 0.035))
    }, 900)
    return () => window.clearInterval(id)
  }, [status])

  useEffect(() => {
    setSheetHeight(sheetExpanded ? EXPANDED : COLLAPSED)
  }, [sheetExpanded])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/orders')
  }

  function onSheetPointerDown(event) {
    if (event.button != null && event.button !== 0) return
    dragRef.current = { startY: event.clientY, startH: sheetHeight, moved: false }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onSheetPointerMove(event) {
    if (!dragRef.current) return
    const dy = dragRef.current.startY - event.clientY
    if (Math.abs(dy) > 6) dragRef.current.moved = true
    const next = Math.min(EXPANDED, Math.max(COLLAPSED, dragRef.current.startH + dy / window.innerHeight))
    setSheetHeight(next)
  }

  function onSheetPointerUp() {
    if (!dragRef.current) return
    const { moved } = dragRef.current
    dragRef.current = null
    if (!moved) {
      setSheetExpanded((prev) => {
        const next = !prev
        setSheetHeight(next ? EXPANDED : COLLAPSED)
        return next
      })
      return
    }
    const snap = sheetHeight > (COLLAPSED + EXPANDED) / 2
    setSheetExpanded(snap)
    setSheetHeight(snap ? EXPANDED : COLLAPSED)
  }

  function toggleChip(chip) {
    setStoreChips((prev) => (prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]))
  }

  async function confirmCancel() {
    if (!cancelReason) return
    const result = await cancelCustomerOrder(order.id, cancelReason)
    if (result?.ok === false) {
      setCancelOpen(false)
      return
    }
    if (liveBackend) await orderQuery.refetch()
    setCancelled(true)
    setCancelOpen(false)
  }

  function submitRating() {
    rateMyOrder(order.id, {
      store: storeStars,
      rider: riderStars,
      tags: storeChips,
      comment,
    })
    navigate(`/orders/${order.id}`)
  }

  if (cancelled) {
    return (
      <div className="track-page track-cancelled">
        <SubHeader title="Track order" onBack={goBack} />
        <div className="track-cancel-card card">
          <span className="track-cancel-icon" aria-hidden="true">
            <BagIcon />
          </span>
          <h1>Order cancelled</h1>
          <p className="caption">Your order was cancelled. You can reorder anytime.</p>
          <Link to={`/orders/store/${order.storeId}`} className="btn btn-primary">
            Reorder
          </Link>
          <Link to="/order-now" className="btn btn-ghost">
            Back to Order Now
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className={`track-page${mapFaded ? ' is-delivered' : ''}`}>
      <section className="track-map" aria-label="Live delivery map">
        <TrackMap
          mapData={order.map}
          storeLogo={order.storeLogo}
          status={status}
          riderProgress={riderProgress}
          showRider={showRider}
          faded={mapFaded}
        />

        <div className="track-map-top">
          <button type="button" className="icon-button glass-btn" aria-label="Go back" onClick={goBack}>
            <BackIcon />
          </button>
          <button
            type="button"
            className="glass-btn track-help-btn"
            onClick={() => setHelpOpen(true)}
          >
            Help
          </button>
        </div>

        {status !== 'delivered' ? (
          <div className="track-eta-pill glass-btn">{copy.pill}</div>
        ) : null}

        {status === 'delivered' ? (
          <div className="track-delivered-badge" aria-hidden="true">
            <CheckIcon />
          </div>
        ) : null}
      </section>

      <section
        ref={sheetRef}
        className={`track-sheet${sheetExpanded ? ' expanded' : ''}`}
        style={{ height: `${sheetHeight * 100}svh` }}
        aria-label="Order status"
      >
        <div
          className="track-sheet-grab"
          onPointerDown={onSheetPointerDown}
          onPointerMove={onSheetPointerMove}
          onPointerUp={onSheetPointerUp}
          onPointerCancel={onSheetPointerUp}
          role="button"
          tabIndex={0}
          aria-label={sheetExpanded ? 'Collapse details' : 'Expand details'}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setSheetExpanded((v) => !v)
            }
          }}
        >
          <span className="sheet-handle" aria-hidden="true" />
        </div>

        <div className="track-sheet-body">
          {delayed && status === 'on_the_way' ? (
            <div className="track-delay" role="status">
              Running a bit late · New ETA {order.delayedEta || etaClock}
            </div>
          ) : null}

          {status === 'delivered' ? (
            <div className="track-status-head delivered">
              <span className="track-check" aria-hidden="true">
                <CheckIcon />
              </span>
              <h2>
                {deliveredClock
                  ? t('track.deliveredAt', { time: deliveredClock })
                  : copy.title}
              </h2>
              <p className="caption">{t('track.thanks')}</p>
            </div>
          ) : (
            <div className="track-status-head">
              <p className="track-eta-display">{copy.etaLabel}</p>
              {etaCaption ? <p className="caption">{etaCaption}</p> : null}
              <h3>{copy.title}</h3>
            </div>
          )}

          <ol className="track-steps" aria-label="Order progress">
            {trackSteps.map((step, index) => {
              const state =
                index < activeStep ? 'done' : index === activeStep ? 'current' : 'upcoming'
              return (
                <li key={step.id} className={`track-step ${state}`}>
                  <span className="track-step-dot" aria-hidden="true">
                    {state === 'done' ? <CheckIcon /> : stepIcon(step.id)}
                  </span>
                  <span className="track-step-label">{step.label}</span>
                </li>
              )
            })}
            <span
              className="track-steps-line"
              style={{ '--progress': `${(activeStep / (trackSteps.length - 1)) * 100}%` }}
              aria-hidden="true"
            />
          </ol>

          {showRider && status !== 'delivered' ? (
            <article className="track-rider card">
              <img src={order.rider.photo} alt="" className="track-rider-photo" />
              <div className="track-rider-copy">
                <strong>{order.rider.name}</strong>
                <p className="caption">
                  ★ {order.rider.rating} · {order.rider.vehicle} · {order.rider.plate}
                </p>
              </div>
              <div className="track-rider-actions">
                <a className="track-call" href={`tel:${order.address.phone || ''}`} aria-label="Call rider">
                  <PhoneIcon />
                </a>
                <Link
                  className="track-chat"
                  to={`/chat/rider-${order.id}`}
                  state={{ name: order.rider.name }}
                  aria-label="Chat with rider"
                >
                  <ChatIcon />
                </Link>
              </div>
            </article>
          ) : null}

          {(sheetExpanded || status === 'delivered') && status !== 'delivered' ? (
            <>
              <section className="track-details card" aria-label="Delivery details">
                <div className="track-detail-row">
                  <span className="list-icon">
                    <PinIcon />
                  </span>
                  <div>
                    <strong>
                      {order.address.label} · {order.address.line}
                    </strong>
                    <p className="caption">{order.address.detail}</p>
                  </div>
                </div>
                {order.riderNote ? (
                  <div className="track-detail-row">
                    <span className="list-icon">
                      <ChatIcon />
                    </span>
                    <div>
                      <strong>Note for rider</strong>
                      <p className="caption">{order.riderNote}</p>
                    </div>
                  </div>
                ) : null}
                {order.contactless ? (
                  <span className="chip chip-info track-contactless">Contactless delivery</span>
                ) : null}
              </section>

              <section className="track-summary card">
                <button
                  type="button"
                  className="track-summary-head"
                  aria-expanded={summaryOpen}
                  onClick={() => setSummaryOpen((v) => !v)}
                >
                  <img src={order.storeLogo} alt="" className="track-store-logo" />
                  <div className="track-summary-copy">
                    <strong>
                      {order.storeName}
                      {order.storeVerified ? (
                        <span className="track-verified" aria-label="Verified">
                          <VerifiedIcon />
                        </span>
                      ) : null}
                    </strong>
                    <span className="caption">
                      Order {String(order.number || order.id || '').replace(/^#/, '')}
                    </span>
                  </div>
                  <span className={`checkout-chev${summaryOpen ? ' open' : ''}`} aria-hidden="true">
                    <ChevronIcon />
                  </span>
                </button>

                {summaryOpen ? (
                  <ul className="checkout-item-list">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        <span>
                          {item.qty}× {item.name}
                        </span>
                        <strong>{item.price * item.qty} EGP</strong>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="checkout-totals">
                  <div className="checkout-total-row">
                    <span>Subtotal</span>
                    <strong>{order.totals.subtotal} EGP</strong>
                  </div>
                  <div className="checkout-total-row">
                    <span>Delivery fee</span>
                    <strong>{order.totals.deliveryFee} EGP</strong>
                  </div>
                  <div className="checkout-total-row">
                    <span>Service fee</span>
                    <strong>{order.totals.serviceFee} EGP</strong>
                  </div>
                  <div className="checkout-total-divider" aria-hidden="true" />
                  <div className="checkout-total-row total">
                    <span>Total</span>
                    <strong>{order.totals.total} EGP</strong>
                  </div>
                  <div className="track-pay-row">
                    <span className="caption">Payment</span>
                    <strong>{order.paymentMethod}</strong>
                  </div>
                </div>
              </section>

              <div className="track-actions">
                {status === 'placed' || order.customerStatus === 'scheduled' ? (
                  <button
                    type="button"
                    className="btn btn-ghost track-cancel-btn"
                    onClick={() => setCancelOpen(true)}
                  >
                    Cancel order
                  </button>
                ) : null}
                <button type="button" className="btn btn-ghost" onClick={() => setHelpOpen(true)}>
                  Get help
                </button>
              </div>
            </>
          ) : null}

          {status === 'delivered' ? (
            <section className="track-rating card" aria-label="Rate your order">
              <h3>Rate the store</h3>
              <StarRow value={storeStars} onChange={setStoreStars} />
              <div className="track-chip-row">
                {storeRatingChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${storeChips.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleChip(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <h3>Rate the rider</h3>
              <StarRow value={riderStars} onChange={setRiderStars} />

              <label className="track-comment">
                <span className="label">Comment (optional)</span>
                <textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Anything else to share?"
                  rows={3}
                />
              </label>

              <button
                type="button"
                className="btn btn-primary"
                disabled={!storeStars || !riderStars}
                onClick={submitRating}
              >
                Submit
              </button>
              <Link to={`/orders/store/${order.storeId}`} className="btn btn-ghost">
                Reorder
              </Link>
            </section>
          ) : null}
        </div>
      </section>

      <BottomSheet open={helpOpen} title="Get help" onClose={() => setHelpOpen(false)}>
        {helpTopics.map((topic) => (
          <button
            key={topic.id}
            type="button"
            className="sheet-action"
            onClick={() => {
              setHelpOpen(false)
              if (topic.id === 'support') navigate('/profile/help')
            }}
          >
            <HelpIcon />
            {topic.label}
          </button>
        ))}
      </BottomSheet>

      <BottomSheet open={cancelOpen} title="Cancel order?" onClose={() => setCancelOpen(false)}>
        <p className="caption sheet-copy">Tell us why you&apos;re cancelling.</p>
        <div className="track-cancel-reasons">
          {cancelReasons.map((reason) => (
            <button
              key={reason.id}
              type="button"
              className={`sheet-action${cancelReason === reason.id ? ' on' : ''}`}
              onClick={() => setCancelReason(reason.id)}
            >
              {reason.label}
            </button>
          ))}
        </div>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-secondary" onClick={() => setCancelOpen(false)}>
            Keep order
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!cancelReason}
            onClick={confirmCancel}
          >
            Cancel order
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

function StarRow({ value, onChange }) {
  return (
    <div className="track-stars" role="radiogroup" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          className={value >= star ? 'on' : ''}
          onClick={() => onChange(star)}
          aria-label={`${star} stars`}
        >
          <StarIcon />
        </button>
      ))}
    </div>
  )
}

function stepIcon(id) {
  if (id === 'placed') return <BagIcon />
  if (id === 'preparing') return <StoreIcon />
  if (id === 'on_the_way') return <ScooterIcon />
  return <CheckIcon />
}

export default TrackOrder
