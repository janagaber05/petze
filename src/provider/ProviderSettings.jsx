import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { updateProviderAccount, subscribeProviderAuth, getProviderSession } from '../data/providerAuth.js'
import {
  getProviderDocuments,
  getProviderPanelRevision,
  subscribeProviderPanel,
  uploadProviderDocument,
} from '../data/providerPanel.js'
import { SIGNUP_DOCS, SIGNUP_DOC_OPTIONAL } from '../data/providerTypes.js'
import { useLiveBackend } from '../lib/env.js'
import { uploadFile } from '../services/storage.service.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import '../vendor/VendorSignup.css'
import './ProviderPanel.css'

const TABS = ['account', 'documents', 'language']

function ProviderSettings() {
  const { provider, session: outletSession, providerType } = useOutletContext()
  const session = useSyncExternalStore(subscribeProviderAuth, getProviderSession, getProviderSession)
  const { t, locale, setLocale } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  const [tab, setTab] = useState('account')
  const [account, setAccount] = useState({
    name: outletSession.name,
    email: outletSession.email,
    phone: outletSession.phone,
  })
  const [errors, setErrors] = useState({})
  const docsMeta = SIGNUP_DOCS[providerType] || []
  const docs = provider ? getProviderDocuments(provider.id) : []

  useEffect(() => {
    setAccount({
      name: session.name,
      email: session.email,
      phone: session.phone,
    })
  }, [session.name, session.email, session.phone])

  function saveAccount() {
    const next = {}
    if (!account.name.trim()) next.name = t('provider.settings.errors.name')
    if (!String(account.phone || '').replace(/\D/g, '').length) {
      next.phone = t('provider.settings.errors.phone')
    }
    if (account.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email)) {
      next.email = t('provider.settings.errors.email')
    }
    setErrors(next)
    if (Object.keys(next).length) return
    updateProviderAccount(account)
    showToast(t('provider.settings.toastSaved'))
  }

  async function onUpload(docId, file) {
    if (!provider || !file) return
    const expiryInput = window.prompt(t('provider.settings.expiryPrompt'), '')
    try {
      let fileUrl = ''
      if (live) {
        const uploaded = await uploadFile('verification_document', file, {
          entityId: provider.id,
        })
        fileUrl = uploaded.url || uploaded.key || ''
      }
      uploadProviderDocument(provider.id, docId, {
        fileName: file.name,
        expiry: expiryInput || '',
        fileUrl,
      })
      showToast(t('provider.settings.toastDoc'))
    } catch (err) {
      showToast(err?.message || 'Upload failed')
    }
  }

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.settings') }]} />
      <div className="pp-tabs" role="tablist">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            className={tab === id ? 'on' : undefined}
            onClick={() => setTab(id)}
          >
            {t(`provider.settings.tab.${id}`)}
          </button>
        ))}
      </div>

      {tab === 'account' ? (
        <section className="card pp-panel">
          <div className="pp-form-grid">
            <label>
              {t('provider.settings.name')}
              <input
                value={account.name}
                onChange={(e) => setAccount((a) => ({ ...a, name: e.target.value }))}
              />
              {errors.name ? <span className="vs-error">{errors.name}</span> : null}
            </label>
            <label>
              {t('provider.settings.email')}
              <input
                value={account.email}
                onChange={(e) => setAccount((a) => ({ ...a, email: e.target.value }))}
              />
              {errors.email ? <span className="vs-error">{errors.email}</span> : null}
            </label>
            <label>
              {t('provider.settings.phone')}
              <input
                value={account.phone}
                onChange={(e) => setAccount((a) => ({ ...a, phone: e.target.value }))}
              />
              {errors.phone ? <span className="vs-error">{errors.phone}</span> : null}
            </label>
            <label>
              {t('provider.settings.business')}
              <input value={provider?.name || session.businessName} readOnly />
            </label>
          </div>
          <p className="muted">
            {t('provider.settings.teamLinkHint')}{' '}
            <Link to="/provider/team" className="text-link">
              {t('provider.nav.team')}
            </Link>
          </p>
          <button type="button" className="btn btn-primary" onClick={saveAccount}>
            {t('common.save')}
          </button>
        </section>
      ) : null}

      {tab === 'documents' ? (
        <section className="card pp-panel">
          <p className="muted">{t('provider.settings.docsHint')}</p>
          <ul className="vs-docs">
            {docsMeta.map((docId) => {
              const uploaded = docs.find((d) => d.id === docId)
              const optional = SIGNUP_DOC_OPTIONAL.has(docId)
              return (
                <li key={docId}>
                  <span>
                    {t(`provider.signup.docs.${docId}`)}
                    {optional ? <em className="muted"> ({t('provider.signup.optional')})</em> : null}
                    {uploaded ? (
                      <div className="muted">
                        {uploaded.fileName} ·{' '}
                        {t(`provider.settings.docStatus.${uploaded.status}`)}
                        {uploaded.expiry ? ` · ${uploaded.expiry}` : ''}
                      </div>
                    ) : null}
                  </span>
                  <label className="btn btn-sm btn-secondary">
                    {t('provider.settings.reupload')}
                    <input
                      type="file"
                      hidden
                      onChange={(e) => onUpload(docId, e.target.files?.[0])}
                    />
                  </label>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {tab === 'language' ? (
        <section className="card pp-panel">
          <div className="pp-checks">
            <button
              type="button"
              className={`btn ${locale === 'en' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLocale('en')}
            >
              English
            </button>
            <button
              type="button"
              className={`btn ${locale === 'ar' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLocale('ar')}
            >
              العربية
            </button>
          </div>
        </section>
      ) : null}
    </div>
  )
}

export default ProviderSettings
