import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  ClockIcon,
  PinIcon,
  PlusIcon,
  TrashIcon,
} from '../components/Icons.jsx'
import {
  deleteLostFoundPost,
  fetchMyLostFoundPosts,
  getMyLostFoundPosts,
  markPostReunited,
  myLostFoundQueryKey,
  subscribeLostFound,
} from '../data/lostFound.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { formatArea } from '../utils/areas.js'
import './MyLostFound.css'
import './LostFound.css'

const MODE_TAG = {
  lost: { label: 'Lost', className: 'lf-tag-lost' },
  found: { label: 'Found', className: 'lf-tag-found' },
  reunited: { label: 'Reunited', className: 'lf-tag-reunited' },
}

function getSnapshot() {
  return getMyLostFoundPosts()
}

function MyLostFound() {
  const navigate = useNavigate()
  const { locale, tOr } = useLocale()
  const live = useLiveBackend()
  const queryClient = useQueryClient()
  const mockPosts = useSyncExternalStore(subscribeLostFound, getSnapshot, getSnapshot)
  const myQuery = useQuery({
    queryKey: myLostFoundQueryKey,
    queryFn: () => fetchMyLostFoundPosts({ locale }),
    enabled: live,
  })
  const posts = live ? myQuery.data || [] : mockPosts
  const [tab, setTab] = useState('active')
  const [deleteTarget, setDeleteTarget] = useState(null)

  const visible = useMemo(() => {
    if (tab === 'resolved') return posts.filter((p) => p.mode === 'reunited')
    return posts.filter((p) => p.mode !== 'reunited')
  }, [posts, tab])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    await deleteLostFoundPost(deleteTarget.id)
    if (live) queryClient.invalidateQueries({ queryKey: myLostFoundQueryKey })
    setDeleteTarget(null)
  }

  return (
    <div className="mlf-page">
      <SubHeader
        title="Lost & Found"
        onBack={goBack}
      />

      <div className="segment mlf-tabs" role="tablist" aria-label="Your posts">
        {[
          { id: 'active', label: 'Active' },
          { id: 'resolved', label: 'Resolved' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'on' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length ? (
        <div className="mlf-list">
          {visible.map((post) => {
            const tag = MODE_TAG[post.mode] || MODE_TAG.lost
            return (
              <article key={post.id} className="card lf-card">
                <Link
                  to={`/lost-found/${post.id}`}
                  className="lf-card-link"
                  aria-label={`Open ${post.name}`}
                />
                <div className="lf-card-photo">
                  <img src={post.photo} alt="" />
                  <span className={`chip ${tag.className}`}>{tag.label}</span>
                </div>
                <div className="lf-card-body">
                  <h3>{post.name}</h3>
                  <p className="caption">
                    {post.breed} · {post.color} · {post.gender}
                  </p>
                  <p className="lf-info-row">
                    <span>
                      <PinIcon /> {formatArea(post.area, locale, tOr)}
                    </span>
                    <span>
                      <ClockIcon /> {post.ago}
                    </span>
                  </p>
                  <p className="lf-desc">{post.description}</p>
                  <div className="mlf-actions">
                    {post.mode !== 'reunited' ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={async (event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          await markPostReunited(post.id)
                          if (live) queryClient.invalidateQueries({ queryKey: myLostFoundQueryKey })
                          setTab('resolved')
                        }}
                      >
                        Mark reunited
                      </button>
                    ) : null}
                    <Link
                      to={`/lost-found/${post.id}`}
                      className="btn btn-sm btn-ghost"
                      onClick={(event) => event.stopPropagation()}
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost mlf-delete"
                      onClick={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        setDeleteTarget(post)
                      }}
                    >
                      <TrashIcon />
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="mlf-empty card">
          <p>{tab === 'resolved' ? 'No resolved posts yet' : 'No active posts'}</p>
          <p className="caption">
            {tab === 'resolved'
              ? 'When a pet is home again, it will show here.'
              : 'Post a lost or found pet to alert neighbors nearby.'}
          </p>
        </div>
      )}

      <div className="mlf-bar">
        <Link to="/lost-found/new" className="btn btn-primary mlf-add">
          <PlusIcon />
          Post lost or found pet
        </Link>
      </div>

      <BottomSheet
        open={Boolean(deleteTarget)}
        title="Delete post?"
        onClose={() => setDeleteTarget(null)}
      >
        <p className="caption mlf-delete-copy">
          {deleteTarget
            ? `Remove your ${deleteTarget.mode} post for ${deleteTarget.name}?`
            : null}
        </p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmDelete}>
            Delete
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default MyLostFound
