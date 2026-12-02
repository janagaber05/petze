import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  CameraIcon,
  ChatIcon,
  DoubleCheckIcon,
  ImageIcon,
  MicIcon,
  MoreIcon,
  MuteIcon,
  OfferIcon,
  PhoneIcon,
  PinIcon,
  SendIcon,
  ShieldIcon,
  TrashIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  attachActions,
  conversationQueryKey,
  fetchConversation,
  formatNow,
  getConversation,
  inboxQueryKey,
  markChatReadLive,
  nextAutoReply,
  quickReplies,
  sendChatMessageLive,
  setChatBlockedLive,
  setChatMutedLive,
  updateOfferStatus,
} from '../data/chat.js'
import CustomerRestrictedNotice from '../components/CustomerRestrictedNotice.jsx'
import { canCustomerPost } from '../data/adminUsers.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { uploadFile } from '../services/storage.service.js'
import { broadcastOn, subscribeChannelWithHandle } from '../services/realtime.service.js'
import { getAuthState } from '../services/auth.service.js'
import './ChatConversation.css'

const SAFETY_KEY = 'petze-chat-safety-dismissed'

function ChatConversation() {
  const { chatId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  const queryClient = useQueryClient()
  const convoQuery = useQuery({
    queryKey: conversationQueryKey(chatId),
    queryFn: () => fetchConversation(chatId, location.state || {}),
    enabled: live && Boolean(chatId),
    refetchOnWindowFocus: true,
    refetchInterval: live ? 12_000 : false,
  })
  const seed = useMemo(() => {
    if (live) return convoQuery.data || { messages: [], peer: {}, listing: null }
    return getConversation(chatId, location.state || {})
  }, [live, convoQuery.data, chatId, location.state])

  const [messages, setMessages] = useState(seed.messages || [])
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [blocked, setBlocked] = useState(Boolean(seed.blocked))
  const [muted, setMuted] = useState(Boolean(seed.muted))
  const [safetyOpen, setSafetyOpen] = useState(() => {
    try {
      return localStorage.getItem(SAFETY_KEY) !== '1'
    } catch {
      return true
    }
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [offerOpen, setOfferOpen] = useState(false)
  const [offerAmount, setOfferAmount] = useState('3000')
  const [actionMsg, setActionMsg] = useState(null)
  const [lightbox, setLightbox] = useState(null)
  const [replyIndex, setReplyIndex] = useState(0)
  const [showQuick, setShowQuick] = useState(seed.isNew || (seed.messages || []).length <= 1)

  const scrollerRef = useRef(null)
  const photoInputRef = useRef(null)
  const listingUnavailable =
    seed.listing && (seed.listing.status === 'sold' || seed.listing.status === 'adopted')
  const conversationId = seed.id || (live ? null : chatId)

  useEffect(() => {
    setMessages(seed.messages || [])
    setBlocked(Boolean(seed.blocked))
    setMuted(Boolean(seed.muted))
    setShowQuick(seed.isNew || (seed.messages || []).length <= 1)
  }, [seed])

  useEffect(() => {
    if (!live || !conversationId) return undefined
    markChatReadLive(conversationId).catch(() => {})
    return undefined
  }, [live, conversationId])

  const typingChannelRef = useRef(null)
  const typingTimerRef = useRef(null)
  const typingLastSentRef = useRef(0)

  useEffect(() => {
    if (!live || !conversationId) return undefined
    const me = getAuthState()?.user?.id
    const { channel, unsubscribe } = subscribeChannelWithHandle(`chat:${conversationId}`, {
      privateChannel: true,
      changes: [
        {
          event: 'INSERT',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
      ],
      invalidateKeys: [conversationQueryKey(chatId), inboxQueryKey({})],
      broadcastEvent: 'typing',
      onBroadcast: (payload) => {
        if (!payload || payload.userId === me) return
        setTyping(true)
        window.clearTimeout(typingTimerRef.current)
        typingTimerRef.current = window.setTimeout(() => setTyping(false), 1800)
      },
    })
    typingChannelRef.current = channel
    return () => {
      window.clearTimeout(typingTimerRef.current)
      typingChannelRef.current = null
      unsubscribe()
    }
  }, [live, conversationId, chatId])

  useEffect(() => {
    const node = scrollerRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [messages, typing])

  function onDraftChange(value) {
    setDraft(value)
    if (!live || !conversationId || !value.trim()) return
    const now = Date.now()
    if (now - typingLastSentRef.current < 2000) return
    typingLastSentRef.current = now
    const me = getAuthState()?.user?.id
    broadcastOn(typingChannelRef.current, 'typing', { userId: me }).catch(() => {})
  }

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/chat')
  }

  function dismissSafety() {
    setSafetyOpen(false)
    try {
      localStorage.setItem(SAFETY_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  async function pushMine(message) {
    if (!canCustomerPost()) {
      showToast(t('admin.userBanner.defaultReason'))
      return null
    }
    if (live) {
      if (!conversationId) return null
      try {
        const sent = await sendChatMessageLive(conversationId, {
          type: message.type || 'text',
          body: message.text || null,
          photoUrl: message.image || null,
          payload: message.amount != null ? { amount: message.amount } : {},
        })
        setMessages((prev) => [...prev, sent])
        setShowQuick(false)
        queryClient.invalidateQueries({ queryKey: conversationQueryKey(chatId) })
        return sent
      } catch (err) {
        showToast(err?.message || 'Could not send')
        return null
      }
    }
    const next = {
      id: `local-${Date.now()}`,
      from: 'me',
      time: formatNow(),
      day: 'Today',
      status: 'sent',
      ...message,
    }
    setMessages((prev) => [...prev, next])
    setShowQuick(false)
    window.setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) => (m.id === next.id ? { ...m, status: 'delivered' } : m)),
      )
    }, 600)
    window.setTimeout(() => {
      setMessages((prev) => prev.map((m) => (m.id === next.id ? { ...m, status: 'read' } : m)))
    }, 1400)
    scheduleReply()
    return next
  }

  function scheduleReply() {
    if (blocked || live) return
    setTyping(true)
    const reply = nextAutoReply(replyIndex)
    setReplyIndex((v) => v + 1)
    window.setTimeout(() => {
      setTyping(false)
      setMessages((prev) => [
        ...prev,
        {
          id: `auto-${Date.now()}`,
          from: 'them',
          type: 'text',
          text: reply,
          time: formatNow(),
          day: 'Today',
        },
      ])
    }, 1600)
  }

  function sendText(text) {
    const value = (text ?? draft).trim()
    if (!value || blocked) return
    pushMine({ type: 'text', text: value })
    setDraft('')
  }

  async function onChatPhotoFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const uploaded = await uploadFile('chat_photo', file, {
        entityId: conversationId || null,
      })
      const url = uploaded.url || uploaded.key
      if (url) await pushMine({ type: 'photo', image: url })
    } catch (err) {
      showToast(err?.message || 'Upload failed')
    }
  }

  function sendAttach(actionId) {
    setAttachOpen(false)
    if (actionId === 'offer') {
      setOfferOpen(true)
      return
    }
    if (actionId === 'photo' || actionId === 'camera') {
      photoInputRef.current?.click()
      return
    }
    if (actionId === 'location') {
      pushMine({
        type: 'location',
        label: 'Meet here',
        place: 'Maadi, St. 9',
        mapImage: '/photos/food-b.jpg',
      })
    }
  }

  function sendOffer() {
    const amount = Number(offerAmount)
    if (!amount) return
    pushMine({
      type: 'offer',
      amount: `${amount.toLocaleString('en-US')} EGP`,
      offerStatus: 'pending',
    })
    setOfferOpen(false)
  }

  function updateOffer(id, offerStatus) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, offerStatus } : m)))
    if (chat?.id) {
      updateOfferStatus(chat.id, id, offerStatus)
    }
  }

  function deleteMessage(id) {
    setMessages((prev) => prev.filter((m) => m.id !== id))
    setActionMsg(null)
  }

  function copyMessage(message) {
    if (message.text) navigator.clipboard?.writeText(message.text)
    setActionMsg(null)
  }

  const grouped = useMemo(() => {
    const days = []
    messages.forEach((message) => {
      const day = message.day || 'Today'
      const last = days[days.length - 1]
      if (!last || last.day !== day) days.push({ day, items: [message] })
      else last.items.push(message)
    })
    return days
  }, [messages])

  return (
    <div className="chat-thread">
      <header className="chat-thread-top">
        <button type="button" className="icon-button glass-btn" aria-label="Go back" onClick={goBack}>
          <BackIcon />
        </button>
        <div className="chat-thread-peer">
          <img src={seed.peer.avatar} alt="" className="chat-thread-avatar" />
          <div>
            <strong>
              {seed.peer.name}
              {seed.peer.verified ? (
                <span className="verified" aria-label="Verified">
                  <VerifiedIcon />
                </span>
              ) : null}
            </strong>
            <p className="caption">
              {seed.peer.online ? 'Online' : seed.peer.lastSeen || 'Last seen recently'}
            </p>
          </div>
        </div>
        <div className="chat-thread-actions">
          {seed.peer.phone ? (
            <a className="chat-call-btn" href={`tel:${seed.peer.phone}`} aria-label="Call">
              <PhoneIcon />
            </a>
          ) : null}
          <button
            type="button"
            className="icon-button glass-btn"
            aria-label="More options"
            onClick={() => setMenuOpen(true)}
          >
            <MoreIcon />
          </button>
        </div>
      </header>

      {seed.listing ? (
        <div className={`chat-pin-card${listingUnavailable ? ' unavailable' : ''}`}>
          <img src={seed.listing.photo} alt="" />
          <div className="chat-pin-copy">
            <strong>{seed.listing.title}</strong>
            <p className="caption">
              {seed.listing.price}
              {listingUnavailable ? ' · No longer available' : ''}
            </p>
            <span className={`chip chip-${seed.listing.tone || 'neutral'}`}>{seed.listing.badge}</span>
          </div>
          <Link to={`/marketplace/${seed.listing.id}`} className="btn btn-sm btn-ghost">
            View
          </Link>
        </div>
      ) : null}

      <div className="chat-thread-scroll" ref={scrollerRef}>
        {safetyOpen ? (
          <div className="chat-safety" role="status">
            <ShieldIcon />
            <p>Keep chats on Petze. Never pay before meeting the pet.</p>
            <button type="button" className="text-link" onClick={dismissSafety}>
              Got it
            </button>
          </div>
        ) : null}

        {grouped.map((group) => (
          <section key={group.day} className="chat-day-group">
            <p className="chat-day-label">{group.day}</p>
            {group.items.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                onLongPress={() => setActionMsg(message)}
                onOpenPhoto={setLightbox}
                onAcceptOffer={() => updateOffer(message.id, 'accepted')}
                onDeclineOffer={() => updateOffer(message.id, 'declined')}
              />
            ))}
          </section>
        ))}

        {typing ? (
          <div className="chat-bubble them typing" aria-label="Typing">
            <span />
            <span />
            <span />
          </div>
        ) : null}
      </div>

      {showQuick && !blocked && canCustomerPost() ? (
        <div className="chat-quick-row">
          {quickReplies.map((reply) => (
            <button key={reply} type="button" className="chip" onClick={() => sendText(reply)}>
              {reply}
            </button>
          ))}
        </div>
      ) : null}

      {!canCustomerPost() ? (
        <CustomerRestrictedNotice actionKey="admin.restrict.chat" />
      ) : blocked ? (
        <div className="chat-blocked-bar">
          You blocked this user ·{' '}
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setBlocked(false)
              if (live && conversationId) setChatBlockedLive(conversationId, false).catch(() => {})
            }}
          >
            Unblock
          </button>
        </div>
      ) : (
        <div className="chat-composer">
          <button
            type="button"
            className="icon-button glass-btn"
            aria-label="Add attachment"
            onClick={() => setAttachOpen(true)}
          >
            <span className="chat-plus">+</span>
          </button>
          <input
            className="chat-input"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                sendText()
              }
            }}
            placeholder="Type a message…"
            aria-label="Message"
          />
          {draft.trim() ? (
            <button
              type="button"
              className="chat-send"
              aria-label="Send message"
              onClick={() => sendText()}
            >
              <SendIcon />
            </button>
          ) : (
            <button
              type="button"
              className="icon-button glass-btn"
              aria-label="Record voice note"
              onClick={() => pushMine({ type: 'voice', duration: '0:08' })}
            >
              <MicIcon />
            </button>
          )}
        </div>
      )}

      <BottomSheet open={menuOpen} title="Chat options" onClose={() => setMenuOpen(false)}>
        <button
          type="button"
          className="sheet-action"
          onClick={() => {
            setMenuOpen(false)
            if (seed.listing) navigate(`/marketplace/${seed.listing.id}`)
          }}
        >
          <ChatIcon />
          View profile
        </button>
        <button
          type="button"
          className="sheet-action"
          onClick={() => {
            setMuted((v) => {
              const next = !v
              if (live && conversationId) setChatMutedLive(conversationId, next).catch(() => {})
              return next
            })
            setMenuOpen(false)
          }}
        >
          <MuteIcon />
          {muted ? 'Unmute' : 'Mute'}
        </button>
        <button
          type="button"
          className="sheet-action"
          onClick={() => {
            setBlocked(true)
            if (live && conversationId) setChatBlockedLive(conversationId, true).catch(() => {})
            setMenuOpen(false)
          }}
        >
          <ShieldIcon />
          Block
        </button>
        <button
          type="button"
          className="sheet-action danger"
          onClick={() => {
            setMenuOpen(false)
            navigate(`/chat/${seed.id || chatId}/report`)
          }}
        >
          <ShieldIcon />
          Report
        </button>
      </BottomSheet>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={onChatPhotoFile}
      />

      <BottomSheet open={attachOpen} title="Add to chat" onClose={() => setAttachOpen(false)}>
        {attachActions.map((action) => (
          <button
            key={action.id}
            type="button"
            className="sheet-action"
            onClick={() => sendAttach(action.id)}
          >
            {action.icon === 'image' ? <ImageIcon /> : null}
            {action.icon === 'camera' ? <CameraIcon /> : null}
            {action.icon === 'pin' ? <PinIcon /> : null}
            {action.icon === 'offer' ? <OfferIcon /> : null}
            {action.label}
          </button>
        ))}
      </BottomSheet>

      <BottomSheet open={offerOpen} title="Make an offer" onClose={() => setOfferOpen(false)}>
        <label className="sheet-field">
          <span className="label">Amount (EGP)</span>
          <input
            inputMode="numeric"
            value={offerAmount}
            onChange={(event) => setOfferAmount(event.target.value.replace(/[^\d]/g, ''))}
          />
        </label>
        <button type="button" className="btn btn-primary" onClick={sendOffer}>
          Send offer
        </button>
      </BottomSheet>

      <BottomSheet
        open={Boolean(actionMsg)}
        title="Message"
        onClose={() => setActionMsg(null)}
      >
        <button type="button" className="sheet-action" onClick={() => copyMessage(actionMsg)}>
          Copy
        </button>
        <button
          type="button"
          className="sheet-action"
          onClick={() => {
            if (actionMsg?.text) setDraft((prev) => (prev ? prev : `Re: ${actionMsg.text}`))
            setActionMsg(null)
          }}
        >
          Reply
        </button>
        <button
          type="button"
          className="sheet-action danger"
          onClick={() => deleteMessage(actionMsg.id)}
        >
          <TrashIcon />
          Delete
        </button>
      </BottomSheet>

      {lightbox ? (
        <button type="button" className="chat-lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="" />
        </button>
      ) : null}
    </div>
  )
}

function MessageBubble({
  message,
  onLongPress,
  onOpenPhoto,
  onAcceptOffer,
  onDeclineOffer,
}) {
  const mine = message.from === 'me'
  const timer = useRef(null)

  function startPress() {
    timer.current = window.setTimeout(() => onLongPress?.(), 480)
  }

  function endPress() {
    if (timer.current) window.clearTimeout(timer.current)
  }

  return (
    <div
      className={`chat-bubble-wrap${mine ? ' mine' : ' theirs'}`}
      onPointerDown={startPress}
      onPointerUp={endPress}
      onPointerLeave={endPress}
      onPointerCancel={endPress}
      onContextMenu={(event) => {
        event.preventDefault()
        onLongPress?.()
      }}
    >
      <div className={`chat-bubble${mine ? ' mine' : ' them'}`}>
        {message.type === 'text' ? <p>{message.text}</p> : null}

        {message.type === 'photo' ? (
          <button type="button" className="chat-photo" onClick={() => onOpenPhoto(message.image)}>
            <img src={message.image} alt="" />
          </button>
        ) : null}

        {message.type === 'voice' ? (
          <div className="chat-voice">
            <span className="chat-voice-play" aria-hidden="true">
              ▶
            </span>
            <span className="chat-voice-wave" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="caption">{message.duration}</span>
          </div>
        ) : null}

        {message.type === 'location' ? (
          <div className="chat-location">
            <img src={message.mapImage} alt="" />
            <div>
              <strong>{message.label}</strong>
              <p className="caption">{message.place}</p>
            </div>
          </div>
        ) : null}

        {message.type === 'offer' ? (
          <div className="chat-offer">
            <div className="chat-offer-head">
              <h3>Offer · {message.amount}</h3>
              <span className={`chip chip-${offerTone(message.offerStatus)}`}>
                {labelOffer(message.offerStatus)}
              </span>
            </div>
            {!mine && message.offerStatus === 'pending' ? (
              <div className="chat-offer-actions">
                <button type="button" className="btn btn-sm btn-primary" onClick={onAcceptOffer}>
                  Accept
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={onDeclineOffer}>
                  Decline
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {mine ? (
        <div className="chat-meta">
          <span className="caption">{message.time}</span>
          <span className={`chat-ticks ${message.status || 'sent'}`} aria-hidden="true">
            <DoubleCheckIcon />
          </span>
        </div>
      ) : (
        <div className="chat-meta theirs">
          <span className="caption">{message.time}</span>
        </div>
      )}
    </div>
  )
}

function labelOffer(status) {
  if (status === 'accepted') return 'Accepted'
  if (status === 'declined') return 'Declined'
  return 'Pending'
}

function offerTone(status) {
  if (status === 'accepted') return 'success'
  if (status === 'declined') return 'danger'
  return 'info'
}

export default ChatConversation
