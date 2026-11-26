import { useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getAdminSettingsRevision,
  getPolicies,
  subscribeAdminSettings,
} from '../data/adminSettings.js'
import { privacySections, termsSections } from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './TermsPrivacy.css'

function TermsPrivacy() {
  const navigate = useNavigate()
  const { t, locale } = useLocale()
  useSyncExternalStore(subscribeAdminSettings, getAdminSettingsRevision, getAdminSettingsRevision)
  const policies = getPolicies()
  const [tab, setTab] = useState('terms')
  const base = tab === 'terms' ? termsSections : privacySections
  const override = policies[`${tab}${locale === 'ar' ? 'Ar' : 'En'}`]
  const sections = base.map((section, i) =>
    i === 0 && override ? { ...section, body: override } : section,
  )

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/profile')
  }

  return (
    <div className="tp-page">
      <SubHeader
        title={t('profile.rows.terms')}
        onBack={goBack}
      />

      <div className="segment tp-tabs" role="tablist" aria-label={t('terms.legal')}>
        {[
          { id: 'terms', label: t('settings.terms') },
          { id: 'privacy', label: t('terms.privacy') },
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

      <p className="caption tp-updated">{t('terms.updated', {
          date: new Date(policies.updatedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
        })}</p>

      <div className="tp-sections">
        {sections.map((section) => (
          <section key={section.id} className="tp-block">
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  )
}

export default TermsPrivacy
