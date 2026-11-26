import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { DocIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getAdminFinanceRevision,
  getLiveVendorPayouts,
  subscribeAdminFinance,
} from '../data/adminFinance.js'
import {
  getVendorPayoutSummary,
  getVendorPayoutTransactions,
  payoutTransactionsToCsv,
} from '../data/vendor.js'
import { formatMoney } from '../utils/money.js'
import './VendorPayouts.css'

function VendorPayouts() {
  const { store } = useOutletContext()
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  const rev = useSyncExternalStore(subscribeAdminFinance, getAdminFinanceRevision, getAdminFinanceRevision)
  const summary = useMemo(() => getVendorPayoutSummary(store?.id), [store?.id])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const payouts = useMemo(() => getLiveVendorPayouts(store?.id), [store?.id, rev])
  const [selectedId, setSelectedId] = useState(payouts[0]?.id)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const selected = payouts.find((p) => p.id === selectedId) || payouts[0]

  if (!store) return null

  function requestPayout() {
    setConfirmOpen(false)
    showToast(t('vendor.payouts.toastRequested'))
  }

  return (
    <div className="vp-page">
      <section className="vp-balance card">
        <div>
          <span className="label">{t('vendor.payouts.available')}</span>
          <strong>{formatMoney(summary.available, locale)}</strong>
          <p>
            {t('vendor.payouts.nextPayout')}: <b>{summary.nextPayout}</b>
          </p>
          <p className="vp-bank">
            {t('vendor.payouts.bank')}: <bdi>{summary.bankMasked}</bdi>
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => setConfirmOpen(true)}>
          {t('vendor.payouts.request')}
        </button>
      </section>

      <section className="vp-summary">
        <article className="card">
          <span className="label">{t('vendor.payouts.monthEarnings')}</span>
          <strong>{formatMoney(summary.monthEarnings, locale)}</strong>
        </article>
        <article className="card">
          <span className="label">{t('vendor.payouts.commission')}</span>
          <strong>{formatMoney(summary.commission, locale)}</strong>
        </article>
        <article className="card">
          <span className="label">{t('vendor.payouts.refunds')}</span>
          <strong>{formatMoney(summary.refunds, locale)}</strong>
        </article>
      </section>

      <div className="vp-grid">
        <div className="vp-table-wrap card">
          <table className="vp-table">
            <thead>
              <tr>
                <th>{t('vendor.payouts.col.date')}</th>
                <th>{t('vendor.payouts.col.period')}</th>
                <th>{t('vendor.payouts.col.orders')}</th>
                <th>{t('vendor.payouts.col.gross')}</th>
                <th>{t('vendor.payouts.col.commission')}</th>
                <th>{t('vendor.payouts.col.net')}</th>
                <th>{t('vendor.payouts.col.status')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {payouts.map((row) => (
                <tr
                  key={row.id}
                  className={selected?.id === row.id ? 'on' : undefined}
                  onClick={() => setSelectedId(row.id)}
                >
                  <td>{row.date}</td>
                  <td>{row.period}</td>
                  <td>{row.orders}</td>
                  <td>{formatMoney(row.gross, locale)}</td>
                  <td>{formatMoney(row.commission, locale)}</td>
                  <td>
                    <strong>{formatMoney(row.net, locale)}</strong>
                  </td>
                  <td>
                    <span className={`vp-status ${row.status}`}>
                      {t(`vendor.payouts.status.${row.status}`)}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="vp-dl"
                      title={t('vendor.payouts.download')}
                      aria-label={t('vendor.payouts.download')}
                      onClick={(e) => {
                        e.stopPropagation()
                        const rows = getVendorPayoutTransactions(row)
                        const csv = payoutTransactionsToCsv(rows)
                        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a')
                        a.href = url
                        a.download = `petze-payout-${row.id}.csv`
                        a.click()
                        URL.revokeObjectURL(url)
                        showToast(t('vendor.payouts.toastStatement'))
                      }}
                    >
                      <DocIcon />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selected ? (
          <aside className="vp-breakdown card">
            <h3>{t('vendor.payouts.breakdown')}</h3>
            <p className="muted">{selected.period}</p>
            <dl>
              <div>
                <dt>{t('vendor.payouts.bd.subtotal')}</dt>
                <dd>{formatMoney(selected.breakdown.subtotal, locale)}</dd>
              </div>
              <div>
                <dt>{t('vendor.payouts.bd.delivery')}</dt>
                <dd>{formatMoney(selected.breakdown.deliveryFees, locale)}</dd>
              </div>
              <div>
                <dt>
                  {t('vendor.payouts.bd.commission')} ({selected.breakdown.commissionPct}%)
                </dt>
                <dd>−{formatMoney(selected.commission, locale)}</dd>
              </div>
              <div>
                <dt>{t('vendor.payouts.bd.refunds')}</dt>
                <dd>−{formatMoney(selected.breakdown.refunds, locale)}</dd>
              </div>
              <div className="total">
                <dt>{t('vendor.payouts.bd.net')}</dt>
                <dd>{formatMoney(selected.breakdown.net, locale)}</dd>
              </div>
            </dl>
          </aside>
        ) : null}
      </div>

      {confirmOpen ? (
        <div className="vm-modal" role="dialog" aria-modal="true">
          <div className="vm-modal-card card">
            <h3>{t('vendor.payouts.confirmTitle')}</h3>
            <p className="muted">
              {t('vendor.payouts.confirmText', { amount: formatMoney(summary.available, locale) })}
            </p>
            <div className="vm-modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>
                {t('common.cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={requestPayout}>
                {t('vendor.payouts.confirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default VendorPayouts
