import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  PinIcon,
  ScooterIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  buildReorderCart,
  fetchMyOrder,
  getMyOrder,
  myOrderQueryKey,
  orderHelpTopics,
  rateMyOrder,
  subscribeMyOrders,
} from '../data/myOrders.js'
import { setStoreCart } from '../data/storeCart.js'
import SubHeader from '../components/SubHeader.jsx'
import './OrderDetails.css'

function OrderDetails() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const live = useLiveBackend()
  const mockOrder = useSyncExternalStore(
    subscribeMyOrders,
    () => getMyOrder(orderId),
    () => getMyOrder(orderId),
  )
  const orderQuery = useQuery({
    queryKey: myOrderQueryKey(orderId),
    queryFn: () => fetchMyOrder(orderId),
    enabled: live && Boolean(orderId),
  })
  const order = live ? orderQuery.data || mockOrder : mockOrder
  const [helpOpen, setHelpOpen] = useState(false)
  const [rateOpen, setRateOpen] = useState(false)
  const [stars, setStars] = useState(5)
  const [comment, setComment] = useState('')
  const [toast, setToast] = useState('')

  const statusClass = useMemo(() => {
    if (!order) return 'info'
    if (order.status === 'delivered') return 'success'
    if (order.status === 'cancelled') return 'neutral'
    if (order.status === 'refunded') return 'amber'
    return 'info'
  }, [order])

  if (live && orderQuery.isLoading && !order) {
    return (
      <div className="od-page">
        <SubHeader title="Order details" onBack={() => navigate(-1)} />
        <div className="od-block card">
          <span className="skeleton" style={{ display: 'block', height: 72 }} />
        </div>
      </div>
    )
  }

  if (!order && !(live && orderQuery.isLoading)) return <Navigate to="/orders" replace />
  if (!order) return null

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/orders')
  }

  function reorder() {
    const next = buildReorderCart(order)
    if (!next.items.length) {
      setToast(
        next.unavailable.length
          ? `Unavailable: ${next.unavailable.map((item) => item.name).join(', ')}`
          : 'Nothing available to reorder',
      )
      return
    }
    setStoreCart({ storeId: next.storeId, promoCode: null, items: next.items })
    if (next.unavailable.length) {
      setToast(`Skipped unavailable: ${next.unavailable.map((item) => item.name).join(', ')}`)
    }
    navigate('/orders/cart')
  }

  function submitRating() {
    rateMyOrder(order.id, { stars, comment: comment.trim() })
    setRateOpen(false)
  }

  return (
    <div className="od-page">
      {toast ? (
        <div className="od-toast" role="status">
          {toast}
          <button type="button" onClick={() => setToast('')}>
            OK
          </button>
        </div>
      ) : null}

      <SubHeader
        title="Order details"
        onBack={goBack}
      />

      <section className={`od-status card ${statusClass}`}>
        <span className={`chip od-pill ${statusClass}`}>{order.statusLabel}</span>
        {order.issueLabel ? (
          <span className="chip od-pill">{order.issueLabel}</span>
        ) : null}
        <p className="caption">
          {order.placedAt} · #{String(order.number || order.id || '').replace(/^#/, '')}
        </p>
      </section>

      {Array.isArray(order.history) && order.history.length ? (
        <section className="od-block card">
          <h2>Status history</h2>
          <ul className="od-items">
            {order.history.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.to || entry.from}</strong>
                  {entry.note ? <span className="caption">{entry.note}</span> : null}
                </div>
                <span className="caption">
                  {entry.at ? new Date(entry.at).toLocaleString('en-EG') : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="od-block card">
        <Link to={`/orders/store/${order.storeId}`} className="od-store">
          <img src={order.storeLogo} alt="" />
          <div>
            <strong>
              {order.storeName}
              {order.storeVerified ? (
                <span className="verified" aria-label="Verified">
                  <VerifiedIcon />
                </span>
              ) : null}
            </strong>
            <span className="caption">View store</span>
          </div>
        </Link>
      </section>

      <section className="od-block card">
        <h2>Delivery</h2>
        <div className="od-row">
          <PinIcon />
          <div>
            <strong>{order.address.label}</strong>
            <p className="caption">
              {order.address.line}
              {order.address.detail ? ` · ${order.address.detail}` : ''}
            </p>
          </div>
        </div>
        {order.rider && order.status === 'delivered' ? (
          <div className="od-row">
            <img src={order.rider.photo} alt="" className="od-rider" />
            <div>
              <strong>{order.rider.name}</strong>
              <p className="caption">
                {order.rider.vehicle} · {order.rider.plate} · {order.rider.rating}
              </p>
            </div>
          </div>
        ) : null}
        {order.status === 'on_the_way' || order.status === 'preparing' ? (
          <div className="od-row">
            <ScooterIcon />
            <div>
              <strong>{order.statusLabel}</strong>
              <p className="caption">{order.eta}</p>
            </div>
          </div>
        ) : null}
      </section>

      <section className="od-block card">
        <h2>Items</h2>
        <ul className="od-items">
          {order.items.map((item) => (
            <li key={item.id}>
              <img src={item.image} alt="" />
              <div>
                <strong>
                  {item.qty}× {item.name}
                </strong>
                {item.options ? <span className="caption">{item.options}</span> : null}
              </div>
              <span>{item.price * item.qty} EGP</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="od-block card">
        <h2>Payment summary</h2>
        <div className="od-totals">
          <div>
            <span>Subtotal</span>
            <span>{order.totals.subtotal} EGP</span>
          </div>
          <div>
            <span>Delivery</span>
            <span>{order.totals.deliveryFee} EGP</span>
          </div>
          <div>
            <span>Service fee</span>
            <span>{order.totals.serviceFee} EGP</span>
          </div>
          {order.totals.discount ? (
            <div>
              <span>Discount</span>
              <span>-{order.totals.discount} EGP</span>
            </div>
          ) : null}
          <div className="od-total">
            <strong>Total</strong>
            <strong>{order.totals.total} EGP</strong>
          </div>
        </div>
        <div className="od-pay-method">
          <span className="caption">Paid with</span>
          <strong>{order.paymentMethod}</strong>
        </div>
      </section>

      {order.status === 'delivered' ? (
        <section className="od-block card">
          <h2>Your rating</h2>
          {order.rated && order.rating ? (
            <div className="od-rating">
              <div className="od-stars" aria-label={`${order.rating.stars} stars`}>
                {Array.from({ length: 5 }).map((_, index) => (
                  <span key={index} className={index < order.rating.stars ? 'on' : ''}>
                    <StarIcon />
                  </span>
                ))}
              </div>
              {order.rating.comment ? <p>{order.rating.comment}</p> : null}
            </div>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setRateOpen(true)}>
              Rate this order
            </button>
          )}
        </section>
      ) : null}

      <div className="od-actions">
        {order.status !== 'cancelled' ? (
          <button type="button" className="btn btn-primary" onClick={reorder}>
            Reorder
          </button>
        ) : null}
        <button type="button" className="btn btn-ghost" onClick={() => setHelpOpen(true)}>
          Get help
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setToast('Receipt saved (demo)')}
        >
          Download receipt
        </button>
      </div>

      <BottomSheet open={helpOpen} title="Get help" onClose={() => setHelpOpen(false)}>
        <div className="od-help-list">
          {orderHelpTopics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className="sheet-action"
              onClick={() => {
                setHelpOpen(false)
                setToast(`${topic.label} submitted (demo)`)
              }}
            >
              {topic.label}
            </button>
          ))}
          <button
            type="button"
            className="sheet-action danger"
            onClick={() => {
              setHelpOpen(false)
              navigate(`/orders/${order.id}/report`)
            }}
          >
            Report
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={rateOpen} title="Rate this order" onClose={() => setRateOpen(false)}>
        <div className="od-rate-sheet">
          <div className="od-stars interactive">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className={value <= stars ? 'on' : ''}
                aria-label={`${value} stars`}
                onClick={() => setStars(value)}
              >
                <StarIcon />
              </button>
            ))}
          </div>
          <label className="od-comment">
            <span className="caption">Comment</span>
            <textarea
              rows={3}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="How was packaging and freshness?"
            />
          </label>
          <button type="button" className="btn btn-primary" onClick={submitRating}>
            Submit rating
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default OrderDetails
