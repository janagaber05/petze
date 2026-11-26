import { useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import { BagIcon, HeartIcon, WalletIcon } from '../components/Icons.jsx'
import {
  getWallet,
  groupWalletTransactions,
  payFromWallet,
  subscribeProfile,
  topUpWallet,
} from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatMoney } from '../utils/money.js'
import './PetzeWallet.css'

function getSnapshot() {
  return getWallet()
}

function txIcon(type) {
  if (type === 'payment') return BagIcon
  if (type === 'refund') return WalletIcon
  return HeartIcon
}

function PetzeWallet() {
  const navigate = useNavigate()
  const { t, locale } = useLocale()
  const wallet = useSyncExternalStore(subscribeProfile, getSnapshot, getSnapshot)
  const groups = groupWalletTransactions(wallet.transactions)
  const [toast, setToast] = useState('')
  const [payOpen, setPayOpen] = useState(false)

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  function showToast(message) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }

  function onTopUp() {
    topUpWallet(50)
    showToast(t('wallet.added', { amount: 50 }))
  }

  function onPay() {
    const next = payFromWallet(20, 'Demo payment')
    setPayOpen(false)
    if (!next) {
      showToast(t('wallet.notEnough'))
      return
    }
    showToast(t('wallet.paid', { amount: 20 }))
  }

  return (
    <div className="pw-page">
      {toast ? (
        <div className="pw-toast" role="status">
          {toast}
        </div>
      ) : null}

      <SubHeader
        title={t('profile.wallet')}
        onBack={goBack}
      />

      <section className="pw-balance">
        <p className="label">{t('wallet.available')}</p>
        <strong>{formatMoney(wallet.balance, locale)}</strong>
        <div className="pw-actions">
          <button type="button" className="btn btn-secondary" onClick={onTopUp}>
            {t('profile.topUp')}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setPayOpen(true)}>
            {t('wallet.pay')}
          </button>
        </div>
      </section>

      <section className="pw-tx">
        <h2>{t('wallet.transactions')}</h2>
        {groups.length ? (
          groups.map((group) => (
            <div key={group.date} className="pw-group">
              <p className="label">{group.label}</p>
              <div className="pw-group-list">
                {group.items.map((tx) => {
                  const Icon = txIcon(tx.type)
                  const positive = tx.amount >= 0
                  return (
                    <article key={tx.id} className="card pw-tx-row">
                      <span className={`pw-tx-icon ${tx.type}`} aria-hidden="true">
                        <Icon />
                      </span>
                      <div>
                        <strong>{tx.title}</strong>
                        <p className="caption">{tx.dateLabel}</p>
                      </div>
                      <span className={`pw-amount${positive ? ' plus' : ' minus'}`}>
                        {positive ? '+' : ''}
                        {tx.amount.toLocaleString('en-EG')} {wallet.currency}
                      </span>
                    </article>
                  )
                })}
              </div>
            </div>
          ))
        ) : (
          <div className="pw-empty card">
            <p>{t('wallet.empty')}</p>
            <p className="caption">{t('wallet.emptyText')}</p>
            <button type="button" className="btn btn-sm btn-primary" onClick={onTopUp}>
              {t('profile.topUp')}
            </button>
          </div>
        )}
      </section>

      <BottomSheet open={payOpen} title={t('wallet.payTitle')} onClose={() => setPayOpen(false)}>
        <p className="caption pw-pay-copy">{t('wallet.payCopy', { amount: 20 })}</p>
        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={() => setPayOpen(false)}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-primary" onClick={onPay}>
            {t('wallet.payAmount', { amount: 20 })}
          </button>
        </div>
      </BottomSheet>
    </div>
  )
}

export default PetzeWallet
