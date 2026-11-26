import { useMemo, useState } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAllCategories,
  reorderCategories,
  saveCategory,
  setCategoryEnabled,
} from '../data/adminCms.js'
import AdminToggle from './AdminToggle.jsx'
import { movedIds } from './adminDates.js'
import './AdminPanel.css'

const GROUPS = ['orderNow', 'marketplace', 'services']

export default function AdminContentCategories({ rev }) {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.content.${k}`, f)
  const [group, setGroup] = useState('orderNow')
  const [nameEn, setNameEn] = useState('')
  const [nameAr, setNameAr] = useState('')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => getAllCategories(group), [group, rev])
  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))

  function rename(cat, key, value) {
    const v = value.trim()
    if (!v || v === cat[key]) return
    saveCategory(group, { id: cat.id, [key]: v })
    saved()
  }

  function move(id, dir) {
    const ids = movedIds(rows, id, dir)
    if (!ids) return
    reorderCategories(group, ids)
    saved()
  }

  function add(e) {
    e.preventDefault()
    if (!nameEn.trim()) return
    saveCategory(group, { nameEn: nameEn.trim(), nameAr: nameAr.trim() || nameEn.trim(), icon: 'paw' })
    setNameEn('')
    setNameAr('')
    saved()
  }

  return (
    <>
      <div className="admin-toolbar">
        <label className="admin-field">
          <span>{L('group', 'Group')}</span>
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {GROUPS.map((g) => (
              <option key={g} value={g}>
                {L(`groups.${g}`, g)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              {['nameEn', 'nameAr', 'order', 'enabled'].map((c) => (
                <th key={c}>{L(`col.${c}`, c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c, i) => (
              <tr key={c.id}>
                <td>
                  <input
                    className="admin-inline-input wide"
                    defaultValue={c.nameEn}
                    key={`${c.id}-en-${c.nameEn}`}
                    aria-label={L('col.nameEn', 'Name (EN)')}
                    onBlur={(e) => rename(c, 'nameEn', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    className="admin-inline-input wide"
                    dir="rtl"
                    defaultValue={c.nameAr}
                    key={`${c.id}-ar-${c.nameAr}`}
                    aria-label={L('col.nameAr', 'Name (AR)')}
                    onBlur={(e) => rename(c, 'nameAr', e.target.value)}
                  />
                </td>
                <td>
                  <span className="admin-order-btns">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={i === 0}
                      aria-label={L('moveUp', 'Move up')}
                      onClick={() => move(c.id, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={i === rows.length - 1}
                      aria-label={L('moveDown', 'Move down')}
                      onClick={() => move(c.id, 1)}
                    >
                      ↓
                    </button>
                  </span>
                </td>
                <td>
                  <AdminToggle
                    on={c.enabled !== false}
                    label={L('col.enabled', 'Enabled')}
                    onChange={(on) => {
                      setCategoryEnabled(group, c.id, on)
                      saved()
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form className="admin-card" onSubmit={add}>
        <h3>{L('addCategory', 'Add category')}</h3>
        <div className="admin-filters">
          <label className="admin-field">
            <span>{L('col.nameEn', 'Name (EN)')}</span>
            <input type="text" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </label>
          <label className="admin-field">
            <span>{L('col.nameAr', 'Name (AR)')}</span>
            <input type="text" dir="rtl" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!nameEn.trim()}>
            {L('add', 'Add')}
          </button>
        </div>
      </form>
    </>
  )
}
