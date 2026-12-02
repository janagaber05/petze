import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { subscribeChannel } from '../services/realtime.service.js'
import { getAuthState } from '../services/auth.service.js'
import { useToast } from '../components/Toast.jsx'
import {
  BellIcon,
  CheckIcon,
  GearIcon,
  MarketIcon,
  PawIcon,
  PhoneIcon,
  ScooterIcon,
  ShieldCheckIcon,
  StarIcon,
  SyringeIcon,
  TicketIcon,
  TrashIcon,
} from '../components/Icons.jsx'
import {
  deleteNotification,
  fetchNotifications,
  filterNotifications,
  getFilterUnreadCounts,
  getPushEnabled,
  groupNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  muteNotificationType,
  notificationFilters,
  notifications as notificationsSource,
  notificationsQueryKey,
  setPushEnabled,
  subscribeNotifications,
  toggleNotificationRead,
} from '../data/notifications.js'
import { formatTimeAgo } from '../utils/localeFormat.js'
import './Notifications.css'

const SWIPE_MARK = 72
const SWIPE_DELETE = 72
const LONG_PRESS_MS = 480

const typeMeta = {
  orders: { icon: ScooterIcon, tone: 'navy' },
  health: { icon: SyringeIcon, tone: 'green' },
  'lost-found': { icon: PawIcon, tone: 'red' },
  marketplace: { icon: MarketIcon, tone: 'sky' },
  offers: { icon: TicketIcon, tone: 'amber' },
  sos: { icon: PhoneIcon, tone: 'red' },
  reviews: { icon: StarIcon, tone: 'amber' },
  system: { icon: ShieldCheckIcon, tone: 'sky' },
}

function getSnapshot() {
  return notificationsSource
}

function getPushSnapshot() {
  return getPushEnabled()
}

// live list injected below in Notifications()

function TypeGlyph({ type }) {
  const meta = typeMeta[type] || typeMeta.system
  const Icon = meta.icon
  return (
    <span className={`notif-type notif-type-${meta.tone}`} aria-hidden="true">
      <Icon />
    </span>
  )
}

function NotificationRow({
  item,
  onOpen,
  onToggleRead,
  onDelete,
  onLongPress,
  onAction,
  onRate,
}) {
  const { t, tOr, locale } = useLocale()
  const drag = useRef(null)
  const longTimer = useRef(null)
  const [offset, setOffset] = useState(0)
  const meta = typeMeta[item.type] || typeMeta.system
  const TypeIcon = meta.icon

  function clearLongPress() {
    if (longTimer.current) {
      window.clearTimeout(longTimer.current)
      longTimer.current = null
    }
  }

  function onPointerDown(event) {
    if (event.button === 2) return
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: offset,
      moved: false,
      locked: null,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    longTimer.current = window.setTimeout(() => {
      const state = drag.current
      if (!state || state.moved) return
      state.moved = true
      setOffset(0)
      onLongPress(item)
    }, LONG_PRESS_MS)
  }

  function onPointerMove(event) {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (state.locked === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      state.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (state.locked === 'y') clearLongPress()
    }
    if (state.locked !== 'x') return
    clearLongPress()
    if (Math.abs(dx) > 6) state.moved = true
    setOffset(Math.min(SWIPE_MARK, Math.max(-SWIPE_DELETE, state.origin + dx)))
  }

  function finishPointer(event) {
    const state = drag.current
    clearLongPress()
    if (!state || state.pointerId !== event.pointerId) return
    const moved = state.moved
    const finalOffset = offset
    drag.current = null

    if (finalOffset >= SWIPE_MARK * 0.55) {
      setOffset(0)
      onToggleRead(item.id)
      return
    }
    if (finalOffset <= -SWIPE_DELETE * 0.55) {
      setOffset(0)
      onDelete(item.id)
      return
    }
    setOffset(0)
    if (!moved) onOpen(item)
  }

  return (
    <div
      className={`notif-shell${item.urgent && item.unread ? ' urgent' : ''}${item.unread ? ' unread' : ''}`}
    >
      <div className="notif-underlay" aria-hidden="true">
        <span className="notif-underlay-mark">
          <CheckIcon />
          {item.unread ? t('notifications.read') : t('notifications.unread')}
        </span>
        <span className="notif-underlay-delete">
          <TrashIcon />
          {t('common.delete')}
        </span>
      </div>
      <div
        className="notif-row"
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={() => {
          clearLongPress()
          drag.current = null
          setOffset(0)
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen(item)
          }
        }}
      >
        <div className="notif-media">
          {item.image ? (
            <span className="notif-photo-wrap">
              <img src={item.image} alt="" className="notif-photo" />
              <span className={`notif-badge notif-type-${meta.tone}`} aria-hidden="true">
                <TypeIcon />
              </span>
            </span>
          ) : (
            <TypeGlyph type={item.type} />
          )}
        </div>

        <div className="notif-copy">
          <div className="notif-title-row">
            <strong className={item.unread ? 'unread-title' : ''}>
              {locale === 'ar' ? item.titleAr || item.title : item.title}
            </strong>
            {item.unread ? <span className="notif-dot" aria-label={t('notifications.unread')} /> : null}
          </div>
          <p className="notif-body">{locale === 'ar' ? item.bodyAr || item.body : item.body}</p>
          <span className="caption notif-time">
            {item.createdAt ? formatTimeAgo(item.createdAt, locale) : tOr(`notifications.time.${item.time}`, item.time)}
          </span>

          {item.rating ? (
            <div className="notif-stars" role="group" aria-label={t('notifications.rateOrder')}>
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  className="notif-star"
                  aria-label={t('common.starsCount', { count: value })}
                  onClick={(event) => {
                    event.stopPropagation()
                    onRate(item, value)
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <StarIcon />
                </button>
              ))}
            </div>
          ) : null}

          {item.actions?.length ? (
            <div className="notif-actions">
              {item.actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className={`btn btn-sm ${
                    action.tone === 'danger'
                      ? 'btn-danger'
                      : action.tone === 'ghost'
                        ? 'btn-ghost'
                        : 'btn-primary'
                  }`}
                  onClick={(event) => {
                    event.stopPropagation()
                    onAction(item, action)
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  {locale === 'ar'
                    ? action.labelAr || tOr(`notifications.action.${action.id}`, action.label)
                    : tOr(`notifications.action.${action.id}`, action.label)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function NotificationsSkeleton() {
  return (
    <div className="notif-list card" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="notif-skel">
          <span className="skeleton notif-skel-media" />
          <div className="notif-skel-copy">
            <span className="skeleton notif-skel-line" />
            <span className="skeleton notif-skel-line short" />
            <span className="skeleton notif-skel-line tiny" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Notifications() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const mockList = useSyncExternalStore(subscribeNotifications, getSnapshot, getSnapshot)
  const notifQuery = useQuery({
    queryKey: notificationsQueryKey({ locale }),
    queryFn: () => fetchNotifications({ locale }),
    enabled: live,
    refetchOnWindowFocus: true,
    refetchInterval: live ? 60_000 : false,
  })
  const list = live ? notifQuery.data || [] : mockList
  const pushEnabled = useSyncExternalStore(subscribeNotifications, getPushSnapshot, getPushSnapshot)
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [sheetItem, setSheetItem] = useState(null)
  const [pull, setPull] = useState(0)
  const scrollRef = useRef(null)
  const pullRef = useRef(null)

  useEffect(() => {
    if (!live) return undefined
    const uid = getAuthState()?.user?.id
    if (!uid) return undefined
    return subscribeChannel(`notifications:${uid}`, {
      changes: [
        { event: '*', table: 'notifications', filter: `profile_id=eq.${uid}` },
      ],
      invalidateKeys: [notificationsQueryKey({}), ['home-unread']],
      onChange: (payload) => {
        if (payload?.eventType === 'INSERT') {
          const title = payload.new?.title_en || payload.new?.title || 'New notification'
          showToast(title)
        }
      },
    })
  }, [live, showToast])

  useEffect(() => {
    if (live) {
      setLoading(notifQuery.isLoading)
      return undefined
    }
    const timer = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(timer)
  }, [live, notifQuery.isLoading])

  const filtered = filterNotifications(list, filter)
  const groups = groupNotifications(filtered)
  const unreadCounts = getFilterUnreadCounts(list)
  const urgentPinned = filtered.filter((item) => item.urgent && item.unread)
  const groupedWithoutPinned = groupNotifications(
    filtered.filter((item) => !(item.urgent && item.unread)),
  )


  function openItem(item) {
    Promise.resolve(markNotificationRead(item.id, true)).then(() => {
      if (live) queryClient.invalidateQueries({ queryKey: notificationsQueryKey({ locale }) })
    })
    if (item.to) navigate(item.to)
  }

  function runAction(item, action) {
    markNotificationRead(item.id, true)
    if (action.id === 'remind') return
    if (item.to) navigate(item.to)
  }

  function rateItem(item) {
    markNotificationRead(item.id, true)
    if (item.to) navigate(item.to)
  }

  function refreshList() {
    setRefreshing(true)
    window.setTimeout(() => setRefreshing(false), 700)
  }

  function onPullStart(event) {
    const node = scrollRef.current
    if (!node || node.scrollTop > 0) return
    pullRef.current = { startY: event.touches[0].clientY, active: true }
  }

  function onPullMove(event) {
    const state = pullRef.current
    const node = scrollRef.current
    if (!state?.active || !node || node.scrollTop > 0) {
      setPull(0)
      return
    }
    const dy = event.touches[0].clientY - state.startY
    if (dy > 0) setPull(Math.min(72, dy * 0.45))
  }

  function onPullEnd() {
    const shouldRefresh = pull > 48
    pullRef.current = null
    setPull(0)
    if (shouldRefresh) refreshList()
  }

  const emptyLabel =
    filter === 'all'
      ? null
      : t(`notifications.filter.${filter}`)

  return (
    <div className="notif-page">
      <MainHeader
        title={t('notifications.title')}
        actions={
          <>
            <button
              type="button"
              className="btn btn-sm btn-ghost notif-mark-all"
              onClick={() => markAllNotificationsRead()}
              disabled={!list.some((item) => item.unread)}
            >
              {t('notifications.markAll')}
            </button>
            <Link
              to="/notifications/settings"
              className="icon-button glass-btn"
              aria-label={t('notifications.settings')}
            >
              <GearIcon />
            </Link>
          </>
        }
      />

      {!pushEnabled ? (
        <section className="notif-push card">
          <div>
            <strong>{t('notifications.pushPrompt')}</strong>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setPushEnabled(true)}>
            {t('common.enable')}
          </button>
        </section>
      ) : null}

      <div className="notif-filters" role="tablist" aria-label={t('notifications.filters')}>
        {notificationFilters.map((item) => {
          const count = unreadCounts[item.id] || 0
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={`chip${filter === item.id ? ' on' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {t(`notifications.filter.${item.id}`)}
              {count > 0 ? <span className="notif-filter-count">{count}</span> : null}
            </button>
          )
        })}
      </div>

      <div
        className="notif-scroll"
        ref={scrollRef}
        onTouchStart={onPullStart}
        onTouchMove={onPullMove}
        onTouchEnd={onPullEnd}
      >
        <div className={`notif-refresh${pull > 8 || refreshing ? ' show' : ''}`} style={{ height: pull || (refreshing ? 36 : 0) }}>
          <span className="caption">{refreshing ? t('notifications.refreshing') : t('notifications.pull')}</span>
        </div>

        {loading || refreshing ? (
          <NotificationsSkeleton />
        ) : filtered.length === 0 ? (
          <div className="notif-empty">
            <span className="notif-empty-icon" aria-hidden="true">
              <BellIcon />
            </span>
            {filter === 'all' ? (
              <>
                <h2>{t('notifications.caughtUp')}</h2>
                <p className="caption">{t('notifications.caughtUpText')}</p>
              </>
            ) : (
              <>
                <h2>{t('notifications.emptyCategory', { category: emptyLabel })}</h2>
                <p className="caption">{t('notifications.emptyCategoryText')}</p>
              </>
            )}
          </div>
        ) : (
          <>
            {urgentPinned.length ? (
              <section className="notif-urgent-block" aria-label={t('notifications.urgent')}>
                {urgentPinned.map((item) => (
                  <NotificationRow
                    key={item.id}
                    item={item}
                    onOpen={openItem}
                    onToggleRead={toggleNotificationRead}
                    onDelete={deleteNotification}
                    onLongPress={setSheetItem}
                    onAction={runAction}
                    onRate={rateItem}
                  />
                ))}
              </section>
            ) : null}

            {(urgentPinned.length ? groupedWithoutPinned : groups).map((group) => (
              <section key={group.id} className="notif-group">
                <h2 className="notif-group-label">{tOr(`notifications.group.${group.label}`, group.label)}</h2>
                <div className="notif-list card">
                  {group.items.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      onOpen={openItem}
                      onToggleRead={toggleNotificationRead}
                      onDelete={deleteNotification}
                      onLongPress={setSheetItem}
                      onAction={runAction}
                      onRate={rateItem}
                    />
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </div>

      <BottomSheet
        open={Boolean(sheetItem)}
        title={t('notifications.single')}
        onClose={() => setSheetItem(null)}
      >
        {sheetItem ? (
          <div className="notif-sheet-actions">
            <button
              type="button"
              className="sheet-action"
              onClick={() => {
                toggleNotificationRead(sheetItem.id)
                setSheetItem(null)
              }}
            >
              <CheckIcon />
              {sheetItem.unread ? t('notifications.markRead') : t('notifications.markUnread')}
            </button>
            <button
              type="button"
              className="sheet-action"
              onClick={() => {
                muteNotificationType(sheetItem.type)
                setSheetItem(null)
              }}
            >
              <BellIcon />
              {t('notifications.turnOffType')}
            </button>
            <button
              type="button"
              className="sheet-action danger"
              onClick={() => {
                deleteNotification(sheetItem.id)
                setSheetItem(null)
              }}
            >
              <TrashIcon />
              {t('common.delete')}
            </button>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  )
}

export default Notifications
