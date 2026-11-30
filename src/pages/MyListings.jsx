import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  ChatIcon,
  EyeIcon,
  HeartIcon,
  MoreIcon,
  PlusIcon,
  ShareIcon,
  TagIcon,
  TrashIcon,
} from '../components/Icons.jsx'
import {
  deleteMyListing,
  fetchMyListings,
  filterMyListings,
  getMyListingStats,
  getMyListings,
  listingSegments,
  listingStatusMeta,
  markListingClosed,
  myListingsQueryKey,
  subscribeMyListings,
} from '../data/myListings.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLiveBackend } from '../lib/env.js'
import './MyListings.css'

const EMPTY_MY_LISTINGS = []

function getSnapshot() {
  const rows = getMyListings()
  return rows.length ? rows : EMPTY_MY_LISTINGS
}

function MyListingsSkeleton() {
  return (
    <div className="myl-list" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="myl-skel card">
          <span className="skeleton myl-skel-photo" />
          <div className="myl-skel-copy">
            <span className="skeleton myl-skel-line" />
            <span className="skeleton myl-skel-line short" />
          </div>
        </div>
      ))}
    </div>
  )
}

function MyListings() {
  const navigate = useNavigate()
  const live = useLiveBackend()
  const mockListings = useSyncExternalStore(subscribeMyListings, getSnapshot, getSnapshot)
  const listQuery = useQuery({
    queryKey: myListingsQueryKey,
    queryFn: () => fetchMyListings(),
    enabled: live,
  })
  const [segment, setSegment] = useState('live')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [menuItem, setMenuItem] = useState(null)
  const [deleteItem, setDeleteItem] = useState(null)
  const [pull, setPull] = useState(0)
  const scrollRef = useRef(null)
  const pullRef = useRef(null)
  const allListings = live ? listQuery.data || EMPTY_MY_LISTINGS : mockListings
  const stats = getMyListingStats(allListings)
  const list = filterMyListings(segment, allListings)

  useEffect(() => {
    if (live) {
      setLoading(Boolean(listQuery.isLoading && !listQuery.data))
      return undefined
    }
    const timer = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(timer)
  }, [live, listQuery.isLoading, listQuery.data])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function refresh() {
    setRefreshing(true)
    if (live) {
      listQuery.refetch().finally(() => setRefreshing(false))
      return
    }
    window.setTimeout(() => setRefreshing(false), 650)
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
    if (dy > 0) setPull(Math.min(64, dy * 0.4))
  }

  function onPullEnd() {
    const should = pull > 42
    pullRef.current = null
    setPull(0)
    if (should) refresh()
  }

  async function shareListing(item) {
    const text = `${item.title} · ${item.price} · on Petze`
    const url = `${window.location.origin}/marketplace/${item.id}`
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text, url })
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${text}\n${url}`)
      }
    } catch {
      /* ignore */
    }
    setMenuItem(null)
  }

  return (
    <div className="myl-page">
      <SubHeader
        title="My listings"
        onBack={goBack}
        action={
          <Link to="/marketplace/new" className="icon-button myl-add" aria-label="Create listing">
            <PlusIcon />
          </Link>
        }
      />

      <div className="myl-stats">
        <div className="myl-stat card">
          <strong>{stats.active}</strong>
          <span className="caption">Active</span>
        </div>
        <div className="myl-stat card">
          <strong>{stats.views}</strong>
          <span className="caption">Views</span>
        </div>
        <div className="myl-stat card">
          <strong>{stats.chats}</strong>
          <span className="caption">Chats</span>
        </div>
      </div>

      <div className="myl-segments" role="tablist" aria-label="Listing filters">
        {listingSegments.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={segment === item.id}
            className={`chip${segment === item.id ? ' on' : ''}`}
            onClick={() => setSegment(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        className="myl-scroll"
        ref={scrollRef}
        onTouchStart={onPullStart}
        onTouchMove={onPullMove}
        onTouchEnd={onPullEnd}
      >
        <div
          className={`myl-refresh${pull > 8 || refreshing ? ' show' : ''}`}
          style={{ height: pull || (refreshing ? 32 : 0) }}
        >
          <span className="caption">{refreshing ? 'Refreshing…' : 'Pull to refresh'}</span>
        </div>

        {loading || refreshing ? (
          <MyListingsSkeleton />
        ) : list.length === 0 ? (
          <div className="myl-empty">
            <span className="myl-empty-icon" aria-hidden="true">
              <TagIcon />
            </span>
            <h2>You haven&apos;t listed anything yet</h2>
            <p className="caption">Sell, adopt, or swap pets with verified Petze members.</p>
            <Link to="/marketplace/new" className="btn btn-primary">
              Post a listing
            </Link>
          </div>
        ) : (
          <div className="myl-list">
            {list.map((item) => {
              const meta = listingStatusMeta(item.listStatus)
              return (
                <article key={item.id} className="myl-card card">
                  <Link to={`/marketplace/${item.id}`} className="myl-main">
                    <span className="myl-photo">
                      <img src={item.photo} alt="" />
                      <span className={`chip chip-${item.tone}`}>{item.badge}</span>
                    </span>
                    <div className="myl-copy">
                      <div className="myl-title-row">
                        <strong>{item.title}</strong>
                        <span className={`chip myl-status ${meta.tone}`}>{meta.label}</span>
                      </div>
                      <span className="caption">
                        {item.age} · {item.gender}
                      </span>
                      <span className="myl-price">{item.price}</span>
                      {item.listStatus === 'rejected' && item.rejectReason ? (
                        <span className="caption myl-reason">{item.rejectReason}</span>
                      ) : null}
                      {item.listStatus !== 'draft' ? (
                        <span className="myl-metrics caption">
                          <span>
                            <EyeIcon /> {item.views} views
                          </span>
                          <span>
                            <HeartIcon /> {item.saves} saves
                          </span>
                          <span>
                            <ChatIcon /> {item.chats} chats
                          </span>
                        </span>
                      ) : null}
                      {item.listStatus === 'live' && item.expiresInDays != null && item.expiresInDays <= 5 ? (
                        <span className="chip myl-expire">
                          Expires in {item.expiresInDays} days · Renew
                        </span>
                      ) : null}
                    </div>
                  </Link>

                  <div className="myl-actions">
                    {item.listStatus === 'draft' ? (
                      <Link to={`/marketplace/${item.id}/edit`} className="btn btn-sm btn-ghost">
                        Continue editing
                      </Link>
                    ) : null}
                    {item.listStatus === 'rejected' ? (
                      <Link to={`/marketplace/${item.id}/edit`} className="btn btn-sm btn-primary">
                        Fix and resubmit
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="icon-button myl-more"
                      aria-label="Listing options"
                      onClick={() => setMenuItem(item)}
                    >
                      <MoreIcon />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <BottomSheet
        open={Boolean(menuItem)}
        title={menuItem?.title || 'Listing'}
        onClose={() => setMenuItem(null)}
      >
        {menuItem ? (
          <div className="myl-sheet">
            <Link
              to={`/marketplace/${menuItem.id}/edit`}
              className="sheet-action"
              onClick={() => setMenuItem(null)}
            >
              Edit
            </Link>
            {menuItem.listStatus === 'live' ? (
              <button
                type="button"
                className="sheet-action"
                onClick={() => {
                  Promise.resolve(markListingClosed(menuItem.id)).then(() => {
                    if (live) listQuery.refetch()
                    setMenuItem(null)
                  })
                }}
              >
                Mark as {menuItem.type === 'adopt' ? 'adopted' : 'sold'}
              </button>
            ) : null}
            <button type="button" className="sheet-action" disabled>
              Boost
              <span className="caption">Coming soon</span>
            </button>
            <button type="button" className="sheet-action" onClick={() => shareListing(menuItem)}>
              <ShareIcon />
              Share
            </button>
            <button
              type="button"
              className="sheet-action danger"
              onClick={() => {
                setDeleteItem(menuItem)
                setMenuItem(null)
              }}
            >
              <TrashIcon />
              Delete
            </button>
          </div>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={Boolean(deleteItem)}
        title="Delete listing?"
        onClose={() => setDeleteItem(null)}
      >
        <p className="caption sheet-copy">
          {deleteItem
            ? `“${deleteItem.title}” will be removed from My listings. This demo delete can be reset by clearing site data.`
            : null}
        </p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-secondary" onClick={() => setDeleteItem(null)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              Promise.resolve(deleteMyListing(deleteItem.id)).then(() => {
                if (live) listQuery.refetch()
                setDeleteItem(null)
              })
            }}
          >
            Delete
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default MyListings
