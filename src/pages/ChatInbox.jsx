import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import { getAuthState } from '../services/auth.service.js'
import {
  ArchiveIcon,
  ChatIcon,
  MuteIcon,
  PencilIcon,
  SearchIcon,
  TrashIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  fetchInboxThreads,
  getInboxThreads,
  inboxFilters,
  inboxQueryKey,
  setChatArchivedLive,
  setChatMutedLive,
} from '../data/chat.js'
import './ChatInbox.css'

const ACTION_WIDTH = 216

function InboxRow({ thread, onArchive, onMute, onDelete }) {
  const { t } = useLocale()
  const drag = useRef(null)
  const [offset, setOffset] = useState(0)
  const navigate = useNavigate()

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
    setOffset(Math.min(0, Math.max(-ACTION_WIDTH, state.origin + dx)))
  }

  function onPointerUp(event) {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const moved = state.moved
    drag.current = null
    setOffset(offset < -ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0)
    if (!moved) {
      navigate(`/chat/${thread.id}`, {
        state: { listingId: thread.listingId, name: thread.peer.name },
      })
    }
  }

  return (
    <div className="chat-inbox-shell">
      <div className="chat-inbox-actions" aria-hidden={offset === 0}>
        <button
          type="button"
          className="chat-swipe archive"
          aria-label={t('chat.archive')}
          onClick={() => onArchive(thread.id)}
        >
          <ArchiveIcon />
        </button>
        <button
          type="button"
          className="chat-swipe mute"
          aria-label={t('chat.mute')}
          onClick={() => onMute(thread.id)}
        >
          <MuteIcon />
        </button>
        <button
          type="button"
          className="chat-swipe delete"
          aria-label={t('common.delete')}
          onClick={() => onDelete(thread.id)}
        >
          <TrashIcon />
        </button>
      </div>
      <button
        type="button"
        className={`chat-inbox-row${thread.unread ? ' unread' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null
          setOffset(0)
        }}
      >
        <div className="chat-inbox-media">
          <span className="chat-inbox-avatar-wrap">
            <img src={thread.peer.avatar} alt="" className="chat-inbox-avatar" />
            {thread.peer.online ? <span className="chat-online-dot" aria-label={t('chat.online')} /> : null}
          </span>
          {thread.listing ? (
            <img src={thread.listing.photo} alt="" className="chat-inbox-listing-thumb" />
          ) : null}
        </div>

        <div className="chat-inbox-copy">
          <div className="chat-inbox-top">
            <strong>
              {thread.peer.name}
              {thread.peer.verified ? (
                <span className="verified" aria-label={t('common.verified')}>
                  <VerifiedIcon />
                </span>
              ) : null}
            </strong>
            <span className="caption chat-inbox-time">{thread.updatedAt}</span>
          </div>
          <div className="chat-inbox-bottom">
            <p className={`chat-inbox-preview${thread.unread ? ' unread' : ''}`}>{thread.preview}</p>
            {thread.unread ? <span className="chat-unread-badge">{thread.unread}</span> : null}
          </div>
        </div>
      </button>
    </div>
  )
}

function ChatInbox() {
  const { t } = useLocale()
  const live = useLiveBackend()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [hidden, setHidden] = useState([])
  const [muted, setMuted] = useState([])
  const [selectMode, setSelectMode] = useState(false)

  const inboxQuery = useQuery({
    queryKey: inboxQueryKey({ filter, query }),
    queryFn: () => fetchInboxThreads({ filter, query }),
    enabled: live,
    refetchOnWindowFocus: true,
    refetchInterval: live ? 60_000 : false,
  })
  const threads = (live ? inboxQuery.data || [] : getInboxThreads({ filter, query })).filter(
    (thread) => !hidden.includes(thread.id),
  )

  useEffect(() => {
    if (!live) return undefined
    const uid = getAuthState()?.user?.id
    if (!uid) return undefined
    return subscribeChannel(`chat-inbox:${uid}`, {
      changes: [
        {
          event: '*',
          table: 'conversation_participants',
          filter: `profile_id=eq.${uid}`,
        },
      ],
      invalidateKeys: [inboxQueryKey({})],
    })
  }, [live])

  return (
    <div className="chat-inbox">
      <MainHeader
        title={t('messages.title')}
        actions={
          <button
            type="button"
            className={`icon-button glass-btn${selectMode ? ' on' : ''}`}
            aria-label={t('chat.edit')}
            aria-pressed={selectMode}
            onClick={() => setSelectMode((v) => !v)}
          >
            <PencilIcon />
          </button>
        }
      />

      <form className="field chat-inbox-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('chat.search')}
          aria-label={t('chat.search')}
        />
      </form>

      <div className="chat-filter-row" role="tablist" aria-label={t('chat.filters')}>
        {inboxFilters.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`chip${filter === item.id ? ' on' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {t(`chat.filter.${item.id}`)}
          </button>
        ))}
      </div>

      {threads.length ? (
        <div className="chat-inbox-list card">
          {threads.map((thread) => (
            <InboxRow
              key={thread.id}
              thread={{
                ...thread,
                muted: muted.includes(thread.id) || thread.muted,
              }}
              onArchive={(id) => {
                setHidden((prev) => [...prev, id])
                if (live) setChatArchivedLive(id, true).catch(() => {})
              }}
              onMute={(id) => {
                setMuted((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                if (live) {
                  const next = !muted.includes(id)
                  setChatMutedLive(id, next).catch(() => {})
                }
              }}
              onDelete={(id) => setHidden((prev) => [...prev, id])}
            />
          ))}
        </div>
      ) : (
        <div className="chat-inbox-empty">
          <span className="chat-inbox-empty-icon" aria-hidden="true">
            <ChatIcon />
          </span>
          <h2>{t('chat.empty')}</h2>
          <p className="caption">{t('chat.emptyText')}</p>
          <Link to="/market" className="btn btn-primary">
            {t('chat.browseMarket')}
          </Link>
        </div>
      )}
    </div>
  )
}

export default ChatInbox
