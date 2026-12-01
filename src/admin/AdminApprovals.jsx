import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { DocIcon, VerifiedIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  decideApproval,
  getAdminApprovalsRevision,
  getApprovalCounts,
  getExpiringDocuments,
  getPendingApprovals,
  notifyExpiringDocument,
  subscribeAdminApprovals,
} from '../data/adminApprovals.js'
import { formatArea } from '../utils/areas.js'
import AdminConfirm from './AdminConfirm.jsx'
import './AdminPanel.css'

const TABS = ['vendors', 'providers', 'kennels', 'pharmacists', 'documents']
const CHECKS = ['docs', 'identity', 'address', 'license']
const CHECK_LABELS = {
  docs: 'Documents are legible and valid',
  identity: 'Owner identity matches documents',
  address: 'Business address verified',
  license: 'License / permit is current',
}

function AdminApprovals() {
  const { tOr, locale } = useLocale()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab = TABS.includes(rawTab) ? rawTab : 'vendors'

  const rev = useSyncExternalStore(
    subscribeAdminApprovals,
    getAdminApprovalsRevision,
    getAdminApprovalsRevision,
  )

  const [selected, setSelected] = useState(null)
  const [checked, setChecked] = useState({})
  const [modal, setModal] = useState(null) // 'reject' | 'request_info'
  const [text, setText] = useState('')
  const [viewDoc, setViewDoc] = useState(null)

  /* eslint-disable react-hooks/exhaustive-deps */
  const counts = useMemo(() => getApprovalCounts(), [rev])
  const docsCount = useMemo(() => getExpiringDocuments(30).length, [rev])
  const rows = useMemo(
    () => (tab === 'documents' ? [] : getPendingApprovals(tab)),
    [tab, rev],
  )
  const docs = useMemo(() => (tab === 'documents' ? getExpiringDocuments(30) : []), [tab, rev])
  /* eslint-enable react-hooks/exhaustive-deps */

  // Close drawer if the selected row has been decided / removed
  const current = selected ? rows.find((r) => r.id === selected) || null : null
  useEffect(() => {
    if (selected && !current && tab !== 'documents') setSelected(null)
  }, [selected, current, tab])

  function openRow(id) {
    setChecked({})
    setSelected(id)
  }

  function closeDrawer() {
    setSelected(null)
    setModal(null)
    setText('')
  }

  function fail() {
    showToast(tOr('admin.common.error', 'Something went wrong'))
  }

  async function approve() {
    try {
      const res = await decideApproval(current.id, 'approve')
      if (res?.ok) {
        showToast(tOr('admin.approvals.approved', 'Approved'))
        closeDrawer()
      } else fail()
    } catch {
      fail()
    }
  }

  async function submitModal() {
    const value = text.trim()
    if (!value) return
    try {
      const res =
        modal === 'reject'
          ? await decideApproval(current.id, 'reject', { reason: value })
          : await decideApproval(current.id, 'request_info', { message: value })
      if (res?.ok) {
        showToast(
          modal === 'reject'
            ? tOr('admin.approvals.rejected', 'Rejected')
            : tOr('admin.approvals.infoRequested', 'Info request sent'),
        )
        closeDrawer()
      } else fail()
    } catch {
      fail()
    }
  }

  function notifyDoc(doc) {
    const res = notifyExpiringDocument(doc)
    showToast(
      res?.ok
        ? tOr('admin.approvals.notified', 'Partner notified')
        : tOr('admin.common.error', 'Something went wrong'),
    )
  }

  const allChecked = CHECKS.every((k) => checked[k])
  const fmtDate = (ms) =>
    new Date(ms).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  const tabCount = (k) => (k === 'documents' ? docsCount : counts[k])
  const typeLabel = (type) =>
    tOr(`admin.approvals.category.${String(type || '').toLowerCase()}`, type)

  return (
    <div className="admin-page">
      <div className="admin-tabs" role="tablist">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'on' : undefined}
            onClick={() => setParams({ tab: k })}
          >
            {tOr(`admin.approvals.tab.${k}`, k[0].toUpperCase() + k.slice(1))} ({tabCount(k)})
          </button>
        ))}
      </div>

      {tab === 'documents' ? (
        docs.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{tOr('admin.approvals.partner', 'Partner')}</th>
                  <th>{tOr('admin.approvals.document', 'Document')}</th>
                  <th>{tOr('admin.approvals.expires', 'Expires')}</th>
                  <th>{tOr('admin.common.status', 'Status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => {
                  const expired = new Date(d.expires).getTime() < Date.now()
                  return (
                    <tr key={d.id}>
                      <td>{d.storeName}</td>
                      <td>{d.name}</td>
                      <td>{d.expires}</td>
                      <td>
                        <span className={`admin-chip ${expired ? 'danger' : 'warn'}`}>
                          {expired
                            ? tOr('admin.status.expired', 'Expired')
                            : tOr('admin.status.expiring', 'Expiring')}
                        </span>
                      </td>
                      <td>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => notifyDoc(d)}>
                          {tOr('admin.approvals.notify', 'Notify')}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="admin-empty">{tOr('admin.approvals.noDocs', 'No documents expiring soon')}</div>
        )
      ) : rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tOr('admin.approvals.business', 'Business')}</th>
                <th>{tOr('admin.approvals.contact', 'Contact')}</th>
                <th>{tOr('admin.approvals.area', 'Area')}</th>
                <th>{tOr('admin.approvals.submitted', 'Submitted')}</th>
                <th>{tOr('admin.common.status', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="admin-row-click" onClick={() => openRow(r.id)}>
                  <td className="admin-wrap">
                    <button type="button" className="text-link" onClick={() => openRow(r.id)}>
                      {r.businessName}
                    </button>
                  </td>
                  <td className="admin-wrap">{r.contactName}</td>
                  <td className="admin-wrap">{formatArea(r.area, locale, tOr)}</td>
                  <td className="admin-nowrap">{fmtDate(r.submittedAt)}</td>
                  <td>
                    <span className="admin-chip warn">{tOr('admin.status.pending', 'Pending')}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{tOr('admin.approvals.empty', 'No pending requests')}</div>
      )}

      {current ? (
        <div className="admin-drawer-root">
          <button
            type="button"
            className="admin-drawer-backdrop"
            aria-label={tOr('admin.common.close', 'Close')}
            onClick={closeDrawer}
          />
          <aside className="admin-drawer" aria-label={current.businessName}>
            <header>
              <div>
                <h2>{current.businessName}</h2>
                <span className="admin-chip">{typeLabel(current.type)}</span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeDrawer}>
                {tOr('admin.common.close', 'Close')}
              </button>
            </header>

            <h3>{tOr('admin.approvals.businessInfo', 'Business info')}</h3>
            <ul className="admin-top-list">
              {[
                ['contact', 'Contact', current.contactName],
                ['email', 'Email', current.email],
                ['phone', 'Phone', current.phone],
                ['area', 'Area', formatArea(current.area, locale, tOr)],
                ['address', 'Address', current.address],
                ['submitted', 'Submitted', fmtDate(current.submittedAt)],
              ].map(([k, label, v]) => (
                <li key={k}>
                  <span>{tOr(`admin.approvals.${k}`, label)}</span>
                  <strong>{v}</strong>
                </li>
              ))}
            </ul>

            <h3 style={{ marginBlockStart: 16 }}>{tOr('admin.approvals.documents', 'Documents')}</h3>
            <ul className="admin-doc-list">
              {(current.docs || []).map((d) => (
                <li key={d.id} className="admin-doc-row">
                  <span className="admin-doc-icon" aria-hidden="true">
                    <DocIcon />
                  </span>
                  <span className="admin-doc-meta">
                    <strong>{d.name}</strong>
                    <em>{d.type || 'PDF'}</em>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setViewDoc(d)}
                  >
                    {tOr('admin.approvals.viewDoc', 'View')}
                  </button>
                </li>
              ))}
            </ul>

            <h3 style={{ marginBlockStart: 16 }}>{tOr('admin.approvals.checklist', 'Checklist')}</h3>
            <div className="admin-check-list">
              {CHECKS.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={!!checked[k]}
                    onChange={(e) => setChecked((c) => ({ ...c, [k]: e.target.checked }))}
                  />
                  {tOr(`admin.approvals.check.${k}`, CHECK_LABELS[k])}
                </label>
              ))}
            </div>

            <div className="admin-drawer-actions">
              <button type="button" className="btn btn-primary btn-sm" disabled={!allChecked} onClick={approve}>
                <VerifiedIcon /> {tOr('admin.approvals.approve', 'Approve')}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModal('request_info')}>
                {tOr('admin.approvals.requestInfo', 'Request info')}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setModal('reject')}>
                {tOr('admin.approvals.reject', 'Reject')}
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      <AdminConfirm
        open={!!modal && !!current}
        title={
          modal === 'reject'
            ? tOr('admin.approvals.rejectTitle', 'Reject application')
            : tOr('admin.approvals.requestInfoTitle', 'Request more information')
        }
        confirmLabel={
          modal === 'reject'
            ? tOr('admin.approvals.reject', 'Reject')
            : tOr('admin.approvals.send', 'Send request')
        }
        danger={modal === 'reject'}
        disabled={!text.trim()}
        onConfirm={submitModal}
        onClose={() => {
          setModal(null)
          setText('')
        }}
      >
        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            modal === 'reject'
              ? tOr('admin.approvals.reasonPh', 'Reason (required)')
              : tOr('admin.approvals.messagePh', 'Message to partner (required)')
          }
        />
      </AdminConfirm>

      {viewDoc
        ? createPortal(
            <div className="admin-modal-root" role="presentation">
              <button
                type="button"
                className="admin-modal-backdrop"
                aria-label={tOr('admin.common.close', 'Close')}
                onClick={() => setViewDoc(null)}
              />
              <div className="admin-modal admin-doc-modal" role="dialog" aria-modal="true" aria-label={viewDoc.name}>
                <header className="admin-doc-modal-head">
                  <div>
                    <h3>{viewDoc.name}</h3>
                    <p className="caption">{viewDoc.type || 'PDF'}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewDoc(null)}>
                    {tOr('admin.common.close', 'Close')}
                  </button>
                </header>
                <img
                  className="admin-doc-full"
                  src={viewDoc.url || '/docs/placeholder.svg'}
                  alt={viewDoc.name}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

export default AdminApprovals
