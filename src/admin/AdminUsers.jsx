import { useMemo, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  banAdminUser,
  getAdminUser,
  getAdminUsers,
  getAdminUsersRevision,
  reinstateAdminUser,
  subscribeAdminUsers,
  suspendAdminUser,
  warnAdminUser,
} from '../data/adminUsers.js'
import { getMyListings } from '../data/myListings.js'
import { getMyLostFoundPosts } from '../data/lostFound.js'
import { getMyOrders } from '../data/myOrders.js'
import { getPetSummaries } from '../data/pets.js'
import { formatArea } from '../utils/areas.js'
import { formatMoney } from '../utils/money.js'
import AdminConfirm from './AdminConfirm.jsx'
import './AdminPanel.css'

const STATUSES = ['all', 'active', 'warned', 'suspended', 'banned']
const DRAWER_TABS = ['profile', 'pets', 'orders', 'listings', 'lostFound', 'reviews', 'reports']
const TAB_LABEL = {
  profile: 'Profile',
  pets: 'Pets',
  orders: 'Orders',
  listings: 'Listings',
  lostFound: 'Lost & Found',
  reviews: 'Reviews',
  reports: 'Reports',
}
const PAGE_SIZE = 8
const chipTone = { active: 'ok', warned: 'warn', suspended: 'warn', banned: 'danger' }

function AdminUsers() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState('profile')
  const [modal, setModal] = useState(null) // warn | suspend | ban | reinstate
  const [text, setText] = useState('')
  const [days, setDays] = useState(7)

  const rev = useSyncExternalStore(subscribeAdminUsers, getAdminUsersRevision, getAdminUsersRevision)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => getAdminUsers({ query, status, page, pageSize: PAGE_SIZE }), [query, status, page, rev])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const user = useMemo(() => (params.get('id') ? getAdminUser(params.get('id')) : null), [params, rev])

  const statusLabel = (s) => tOr(`admin.status.${s}`, s[0].toUpperCase() + s.slice(1))
  const fmtDate = (ms) =>
    ms
      ? new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '—'

  function openUser(id) {
    setTab('profile')
    setParams({ id })
  }
  function closeDrawer() {
    setParams({})
    closeModal()
  }
  function closeModal() {
    setModal(null)
    setText('')
    setDays(7)
  }

  const needsText = modal === 'warn' || modal === 'ban'
  function submit() {
    const value = text.trim()
    if (needsText && !value) return
    let res = null
    if (modal === 'warn') res = warnAdminUser(user.id, value)
    else if (modal === 'suspend') res = suspendAdminUser(user.id, { days, reason: value })
    else if (modal === 'ban') res = banAdminUser(user.id, value)
    else if (modal === 'reinstate') res = reinstateAdminUser(user.id)
    showToast(
      res
        ? tOr(`admin.users.done.${modal}`, 'Action applied')
        : tOr('admin.common.error', 'Something went wrong'),
    )
    closeModal()
  }

  function renderTab() {
    const demo = !!user.isDemo
    const emptyHint = tOr('admin.users.noData', 'No items to show')
    const simple = (items, render) =>
      items.length ? (
        <ul className="admin-top-list">{items.map(render)}</ul>
      ) : (
        <div className="admin-empty">{emptyHint}</div>
      )

    if (tab === 'profile') {
      const rows = [
        ['phone', 'Phone', user.phone],
        ['area', 'Area', formatArea(user.area, locale, tOr)],
        ['joined', 'Joined', fmtDate(user.joinedAt)],
        ['pets', 'Pets', user.pets],
        ['orders', 'Orders', user.orders],
        ['listings', 'Listings', user.listings],
        ['reports', 'Reports against', user.reportsAgainst],
      ]
      if (user.warningMessage) rows.push(['warning', 'Warning', user.warningMessage])
      if (user.suspendUntil) rows.push(['until', 'Suspended until', fmtDate(user.suspendUntil)])
      if (user.suspendReason) rows.push(['suspendReason', 'Suspend reason', user.suspendReason])
      if (user.banReason) rows.push(['banReason', 'Ban reason', user.banReason])
      return (
        <ul className="admin-top-list">
          {rows.map(([k, label, v]) => (
            <li key={k}>
              <span>{tOr(`admin.users.field.${k}`, label)}</span>
              <strong>{v}</strong>
            </li>
          ))}
        </ul>
      )
    }
    if (tab === 'pets' && demo)
      return simple(getPetSummaries(), (p) => (
        <li key={p.id}>
          <span>{p.name}</span>
          <strong>{p.breed}</strong>
        </li>
      ))
    if (tab === 'orders' && demo)
      return simple(getMyOrders().slice(0, 8), (o) => (
        <li key={o.id}>
          <span>{o.number || o.id}</span>
          <strong>{formatMoney(o.totalEgp ?? o.totals?.total ?? 0, locale)}</strong>
        </li>
      ))
    if (tab === 'listings' && demo)
      return simple(getMyListings(), (l) => (
        <li key={l.id}>
          <span>{l.title}</span>
          <strong>{l.listStatus}</strong>
        </li>
      ))
    if (tab === 'lostFound' && demo)
      return simple(getMyLostFoundPosts(), (p) => (
        <li key={p.id}>
          <span>{p.name || p.title || p.id}</span>
          <strong>{p.type}</strong>
        </li>
      ))
    const counts = { pets: user.pets, orders: user.orders, listings: user.listings, reports: user.reportsAgainst }
    if (counts[tab] != null)
      return (
        <div className="admin-kpi">
          <span>{tOr(`admin.users.tab.${tab}`, TAB_LABEL[tab])}</span>
          <strong>{counts[tab]}</strong>
        </div>
      )
    return <div className="admin-empty">{emptyHint}</div>
  }

  const modalTitle = modal
    ? tOr(`admin.users.modal.${modal}`, modal[0].toUpperCase() + modal.slice(1))
    : ''

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div className="admin-filters">
          <input
            type="search"
            value={query}
            placeholder={tOr('admin.users.search', 'Search name, phone, area')}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
          />
          <label className="admin-field">
            <span>{tOr('admin.common.status', 'Status')}</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? tOr('admin.filters.allStatuses', 'All statuses') : statusLabel(s)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {list.rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tOr('admin.users.name', 'Name')}</th>
                <th>{tOr('admin.users.field.phone', 'Phone')}</th>
                <th>{tOr('admin.users.field.area', 'Area')}</th>
                <th>{tOr('admin.users.joined', 'Joined')}</th>
                <th>{tOr('admin.users.pets', 'Pets')}</th>
                <th>{tOr('admin.users.orders', 'Orders')}</th>
                <th>{tOr('admin.users.listings', 'Listings')}</th>
                <th>{tOr('admin.users.reports', 'Reports')}</th>
                <th>{tOr('admin.common.status', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((u) => (
                <tr key={u.id} className="admin-row-click" onClick={() => openUser(u.id)}>
                  <td className="admin-wrap">
                    <button type="button" className="text-link" onClick={() => openUser(u.id)}>
                      {u.name}
                    </button>
                  </td>
                  <td className="admin-nowrap">{u.phone}</td>
                  <td className="admin-wrap">{formatArea(u.area, locale, tOr)}</td>
                  <td className="admin-nowrap">{fmtDate(u.joinedAt)}</td>
                  <td>{u.pets}</td>
                  <td>{u.orders}</td>
                  <td>{u.listings}</td>
                  <td>{u.reportsAgainst}</td>
                  <td>
                    <span className={`admin-chip ${chipTone[u.status] || ''}`}>{statusLabel(u.status)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{tOr('admin.users.empty', 'No users match')}</div>
      )}

      <div className="admin-pager">
        <span className="caption">
          {list.total} · {list.page}/{list.pages}
        </span>
        <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          {tOr('admin.common.prev', 'Prev')}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={page >= list.pages}
          onClick={() => setPage(page + 1)}
        >
          {tOr('admin.common.next', 'Next')}
        </button>
      </div>

      {user ? (
        <div className="admin-drawer-root">
          <button
            type="button"
            className="admin-drawer-backdrop"
            aria-label={tOr('admin.common.close', 'Close')}
            onClick={closeDrawer}
          />
          <aside className="admin-drawer" aria-label={user.name}>
            <header>
              <div>
                <h2>{user.name}</h2>
                <span className={`admin-chip ${chipTone[user.status] || ''}`}>{statusLabel(user.status)}</span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeDrawer}>
                {tOr('admin.common.close', 'Close')}
              </button>
            </header>
            <div className="admin-tabs" role="tablist" style={{ marginBlockEnd: 12 }}>
              {DRAWER_TABS.map((k) => (
                <button key={k} type="button" role="tab" className={tab === k ? 'on' : undefined} onClick={() => setTab(k)}>
                  {tOr(`admin.users.tab.${k}`, TAB_LABEL[k])}
                </button>
              ))}
            </div>
            {renderTab()}
            <div className="admin-drawer-actions">
              {user.status === 'active' ? null : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setModal('reinstate')}>
                  {tOr('admin.users.reinstate', 'Reinstate')}
                </button>
              )}
              {user.status !== 'banned' ? (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModal('warn')}>
                    {tOr('admin.users.warn', 'Warn')}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModal('suspend')}>
                    {tOr('admin.users.suspend', 'Suspend')}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setModal('ban')}>
                    {tOr('admin.users.ban', 'Ban')}
                  </button>
                </>
              ) : null}
            </div>
          </aside>
        </div>
      ) : null}

      <AdminConfirm
        open={!!modal && !!user}
        title={modalTitle}
        confirmLabel={tOr(`admin.users.${modal}`, 'Confirm')}
        danger={modal === 'ban' || modal === 'suspend'}
        disabled={needsText && !text.trim()}
        onConfirm={submit}
        onClose={closeModal}
      >
        {modal === 'suspend' ? (
          <label className="admin-field">
            <span>{tOr('admin.users.days', 'Duration')}</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>{tOr('admin.users.day1', '1 day')}</option>
              <option value={7}>{tOr('admin.users.day7', '7 days')}</option>
              <option value={30}>{tOr('admin.users.day30', '30 days')}</option>
            </select>
          </label>
        ) : null}
        {modal && modal !== 'reinstate' ? (
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              needsText
                ? tOr('admin.users.reasonPh', 'Message / reason (required)')
                : tOr('admin.users.reasonOpt', 'Reason (optional)')
            }
          />
        ) : (
          <p>{tOr('admin.users.reinstateBody', 'Restore full access for this user?')}</p>
        )}
      </AdminConfirm>
    </div>
  )
}

export default AdminUsers
