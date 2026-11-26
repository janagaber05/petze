import { useState, useSyncExternalStore } from 'react'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  createProviderTicket,
  getProviderPanelRevision,
  getProviderTickets,
  providerFaqs,
  providerPolicies,
  subscribeProviderPanel,
} from '../data/providerPanel.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

function ProviderHelp() {
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const [openId, setOpenId] = useState(providerFaqs[0]?.id)
  const [form, setForm] = useState({ subject: '', message: '' })
  const tickets = getProviderTickets()

  function onSubmit(e) {
    e.preventDefault()
    if (!form.subject.trim() || !form.message.trim()) return
    createProviderTicket(form)
    setForm({ subject: '', message: '' })
    showToast(t('provider.helpPage.toastSent'))
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.help') }]} />
      <div className="pp-grid">
        <section className="card pp-panel">
          <h3>{t('provider.helpPage.faqTitle')}</h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {providerFaqs.map((faq) => {
              const open = openId === faq.id
              return (
                <li key={faq.id} style={{ marginBlockEnd: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : faq.id)}
                  >
                    {locale === 'ar' ? faq.qAr : faq.q}
                  </button>
                  {open ? <p className="muted">{locale === 'ar' ? faq.aAr : faq.a}</p> : null}
                </li>
              )
            })}
          </ul>

          <h3>{t('provider.helpPage.policies')}</h3>
          {providerPolicies.map((p) => (
            <article key={p.id} className="pp-svc-item">
              <div>
                <strong>{locale === 'ar' ? p.titleAr : p.title}</strong>
                <p className="muted">{locale === 'ar' ? p.summaryAr : p.summary}</p>
              </div>
            </article>
          ))}
        </section>

        <aside className="pp-stack" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <form className="card pp-panel" onSubmit={onSubmit}>
            <h3>{t('provider.helpPage.ticketTitle')}</h3>
            <label>
              {t('provider.helpPage.subject')}
              <input
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              />
            </label>
            <label>
              {t('provider.helpPage.message')}
              <textarea
                rows={4}
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              />
            </label>
            <button type="submit" className="btn btn-primary">
              {t('provider.helpPage.send')}
            </button>
          </form>

          <section className="card pp-panel">
            <h3>{t('provider.helpPage.ticketHistory')}</h3>
            {tickets.map((ticket) => (
              <div key={ticket.id} className="pp-svc-item">
                <div>
                  <strong>{ticket.subject}</strong>
                  <p className="muted">
                    {t(`provider.helpPage.ticketStatus.${ticket.status}`)} ·{' '}
                    {new Date(ticket.createdAt).toLocaleDateString(
                      locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB',
                    )}
                  </p>
                </div>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  )
}

export default ProviderHelp
