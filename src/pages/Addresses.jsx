import { useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import { CheckIcon, PlusIcon, TrashIcon } from '../components/Icons.jsx'
import {
  deleteAddress,
  formatAddressDetail,
  formatAddressLine,
  getAddresses,
  setDefaultAddress,
  subscribeProfile,
} from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import './Addresses.css'

function addressLineLocalized(item, locale, tOr) {
  const line = formatAddressLine(item)
  if (!item?.area) return line
  const localized = formatArea(item.area, locale, tOr)
  if (!localized || localized === item.area) return line
  return line.replace(item.area, localized)
}

function getSnapshot() {
  return getAddresses()
}

function Addresses() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const addresses = useSyncExternalStore(subscribeProfile, getSnapshot, getSnapshot)
  const [deleteTarget, setDeleteTarget] = useState(null)

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function confirmDelete() {
    if (!deleteTarget) return
    deleteAddress(deleteTarget.id)
    setDeleteTarget(null)
  }

  return (
    <div className="addr-page">
      <SubHeader
        title={t('profile.rows.addresses')}
        onBack={goBack}
      />

      {addresses.length ? (
        <div className="addr-list">
          {addresses.map((item) => (
            <article key={item.id} className="card addr-card">
              <header className="addr-card-head">
                <div>
                  <strong>{tOr(`addrLabel.${item.label}`, item.label)}</strong>
                  {item.isDefault ? <span className="chip chip-info">{t('addresses.default')}</span> : null}
                </div>
                {item.outOfZone ? <span className="chip chip-danger">{t('addresses.outside')}</span> : null}
              </header>
              <p>{addressLineLocalized(item, locale, tOr)}</p>
              {formatAddressDetail(item) ? (
                <p className="caption">{formatAddressDetail(item)}</p>
              ) : null}

              <div className="addr-actions">
                {!item.isDefault ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setDefaultAddress(item.id)}
                  >
                    <CheckIcon />
                    {t('addresses.setDefault')}
                  </button>
                ) : (
                  <span className="caption addr-default-note">{t('addresses.defaultNote')}</span>
                )}
                <Link to={`/profile/addresses/${item.id}/edit`} className="btn btn-sm btn-ghost">
                  {t('common.edit')}
                </Link>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost addr-delete"
                  aria-label={t('addresses.deleteNamed', { name: tOr(`addrLabel.${item.label}`, item.label) })}
                  onClick={() => setDeleteTarget(item)}
                >
                  <TrashIcon />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="addr-empty card">
          <p>{t('addresses.empty')}</p>
          <p className="caption">{t('addresses.emptyText')}</p>
        </div>
      )}

      <div className="addr-bar">
        <Link to="/profile/addresses/new" className="btn btn-primary addr-add">
          <PlusIcon />
          {t('addresses.add')}
        </Link>
      </div>

      <BottomSheet
        open={Boolean(deleteTarget)}
        title={t('addresses.deleteQ')}
        onClose={() => setDeleteTarget(null)}
      >
        <p className="caption addr-delete-copy">
          {deleteTarget
            ? t('addresses.deleteCopy', { address: `${tOr(`addrLabel.${deleteTarget.label}`, deleteTarget.label)} · ${formatAddressLine(deleteTarget)}` })
            : null}
        </p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmDelete}>
            {t('common.delete')}
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default Addresses
