import { useState, useSyncExternalStore } from 'react'
import { PhoneIcon, WhatsAppIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { getVendorRevision, subscribeVendor, vendorHelpFaqs } from '../data/vendor.js'
import {
  createVendorTicket,
  getVendorTickets,
  vendorPolicies,
} from '../data/vendorSupport.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorHelp.css'

const CATS = ['orders', 'menu', 'payouts', 'ratings']

function VendorHelp() {
  const { t, locale } = useLocale()
  const { showToast } = useToast()
  useSyncExternalStore(subscribeVendor, getVendorRevision, getVendorRevision)
  const [openId, setOpenId] = useState(vendorHelpFaqs[0]?.id)
  const [form, setForm] = useState({ subject: '', message: '' })
  const tickets = getVendorTickets()

  function onReport(e) {
    e.preventDefault()
    if (!form.subject.trim() || !form.message.trim()) return
    createVendorTicket(form)
    setForm({ subject: '', message: '' })
    showToast(t('vendor.helpPage.toastSent'))
  }

  return (
    <div className="vh-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.help') }]} />
      <section className="vh-faq card">
        <h2>{t('vendor.helpPage.faqTitle')}</h2>
        {CATS.map((cat) => {
          const items = vendorHelpFaqs.filter((f) => f.category === cat)
          return (
            <div key={cat} className="vh-cat">
              <h3>{t(`vendor.helpPage.cat.${cat}`)}</h3>
              <ul>
                {items.map((faq) => {
                  const open = openId === faq.id
                  return (
                    <li key={faq.id}>
                      <button
                        type="button"
                        className={`vh-q${open ? ' on' : ''}`}
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : faq.id)}
                      >
                        {locale === 'ar' ? faq.qAr : faq.q}
                      </button>
                      {open ? (
                        <p className="vh-a">{locale === 'ar' ? faq.aAr : faq.a}</p>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}

        <div className="vh-policies">
          <h3>{t('vendor.helpPage.policies')}</h3>
          <ul>
            {vendorPolicies.map((p) => (
              <li key={p.id} className="card">
                <strong>{locale === 'ar' ? p.titleAr : p.title}</strong>
                <p className="muted">{locale === 'ar' ? p.summaryAr : p.summary}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <aside className="vh-side">
        <section className="card vh-contact">
          <h3>{t('vendor.helpPage.contactTitle')}</h3>
          <p className="muted">{t('vendor.helpPage.contactText')}</p>
          <a className="vh-contact-row" href="https://wa.me/201001234567" target="_blank" rel="noreferrer">
            <WhatsAppIcon />
            <span>
              <strong>{t('vendor.helpPage.whatsapp')}</strong>
              <em>+20 100 123 4567</em>
            </span>
          </a>
          <a className="vh-contact-row" href="tel:+201001234567">
            <PhoneIcon />
            <span>
              <strong>{t('vendor.helpPage.phone')}</strong>
              <em>+20 100 123 4567</em>
            </span>
          </a>
          <a className="vh-contact-row" href="mailto:partners@petze.eg">
            <span className="vh-mail" aria-hidden="true">
              @
            </span>
            <span>
              <strong>{t('vendor.helpPage.email')}</strong>
              <em>partners@petze.eg</em>
            </span>
          </a>
        </section>

        <form className="card vh-report" onSubmit={onReport}>
          <h3>{t('vendor.helpPage.reportTitle')}</h3>
          <label>
            <span>{t('vendor.helpPage.subject')}</span>
            <input
              required
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            />
          </label>
          <label>
            <span>{t('vendor.helpPage.message')}</span>
            <textarea
              required
              rows={4}
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
            />
          </label>
          <button type="submit" className="btn btn-primary">
            {t('vendor.helpPage.send')}
          </button>
        </form>

        <section className="card vh-tickets">
          <h3>{t('vendor.helpPage.ticketHistory')}</h3>
          <ul>
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <strong>{ticket.subject}</strong>
                <span className="muted">
                  {ticket.createdAt} · {t(`vendor.helpPage.ticketStatus.${ticket.status}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  )
}

export default VendorHelp
