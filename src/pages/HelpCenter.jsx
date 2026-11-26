import { useMemo, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronIcon, PhoneIcon, SearchIcon, WhatsAppIcon } from '../components/Icons.jsx'
import {
  getAdminSettingsRevision,
  getPlatformSettings,
  subscribeAdminSettings,
} from '../data/adminSettings.js'
import { helpFaqs, helpTopics } from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './HelpCenter.css'

function HelpCenter() {
  const navigate = useNavigate()
  const { t, tOr } = useLocale()
  useSyncExternalStore(subscribeAdminSettings, getAdminSettingsRevision, getAdminSettingsRevision)
  const support = getPlatformSettings()
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState('Orders')
  const [openId, setOpenId] = useState(null)

  const faqs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return helpFaqs.filter((item) => {
      if (topic && item.topic !== topic) return false
      if (!q) return true
      return `${item.q} ${item.a}`.toLowerCase().includes(q)
    })
  }, [query, topic])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  return (
    <div className="help-page">
      <SubHeader
        title={t('profile.rows.help')}
        onBack={goBack}
      />

      <form className="field help-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('help.search')}
          aria-label={t('help.search')}
        />
      </form>

      <div className="help-chips" role="tablist" aria-label={t('help.topics')}>
        {helpTopics.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={topic === item}
            className={`chip${topic === item ? ' on' : ''}`}
            onClick={() => setTopic(item)}
          >
            {tOr(`help.topic.${item}`, item)}
          </button>
        ))}
      </div>

      <section className="help-faqs">
        {faqs.length ? (
          faqs.map((item) => {
            const open = openId === item.id
            return (
              <article key={item.id} className="card help-faq">
                <button
                  type="button"
                  className="help-faq-q"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : item.id)}
                >
                  <span>{item.q}</span>
                  <span className={`help-chev${open ? ' open' : ''}`} aria-hidden="true">
                    <ChevronIcon />
                  </span>
                </button>
                {open ? <p className="help-faq-a">{item.a}</p> : null}
              </article>
            )
          })
        ) : (
          <p className="caption help-empty">{t('help.noFaq')}</p>
        )}
      </section>

      <section className="card help-contact">
        <h2>{t('help.stillNeed')}</h2>
        <p className="caption">{t('help.stillNeedText')}</p>
        <div className="help-contact-actions">
          <a className="btn btn-primary" href={`https://wa.me/${String(support.supportWhatsapp).replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
            <WhatsAppIcon />
            {t('help.whatsapp')}
          </a>
          <a className="btn btn-ghost" href={`tel:${String(support.supportPhone).replace(/[^\d+]/g, '')}`}>
            <PhoneIcon />
            {t('common.call')}
          </a>
          <a className="btn btn-ghost" href={`mailto:${support.supportEmail}`}>
            {t('help.email')}
          </a>
        </div>
      </section>
    </div>
  )
}

export default HelpCenter
