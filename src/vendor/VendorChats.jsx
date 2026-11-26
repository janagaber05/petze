import { useMemo, useState, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import {
  getVendorKennelChats,
  getVendorKennelRevision,
  respondKennelOffer,
  sendKennelChatReply,
  subscribeVendorKennel,
} from '../data/vendorKennel.js'
import VendorBreadcrumbs from './VendorBreadcrumbs.jsx'
import './VendorKennel.css'

function VendorChats() {
  const { store } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const revision = useSyncExternalStore(
    subscribeVendorKennel,
    getVendorKennelRevision,
    getVendorKennelRevision,
  )
  const chats = useMemo(
    () => (store ? getVendorKennelChats(store.id) : []),
    [store?.id, revision],
  )
  const [activeId, setActiveId] = useState(chats[0]?.id)
  const [draft, setDraft] = useState('')
  const [counterDraft, setCounterDraft] = useState('')
  const [counterFor, setCounterFor] = useState(null)
  const active = chats.find((c) => c.id === activeId) || chats[0]

  if (!store) return null

  function send(e) {
    e.preventDefault()
    if (!active || !draft.trim()) return
    sendKennelChatReply(active.id, draft)
    setDraft('')
  }

  function onOffer(messageId, status) {
    if (status === 'counter') {
      setCounterFor(messageId)
      setCounterDraft('')
      return
    }
    respondKennelOffer(active.id, messageId, status)
    showToast(t(`vendor.kennel.offerToast.${status}`))
  }

  function submitCounter(e) {
    e.preventDefault()
    if (!counterFor || !counterDraft.trim()) return
    const amount = counterDraft.trim().toUpperCase().includes('EGP')
      ? counterDraft.trim()
      : `${Number(String(counterDraft).replace(/[^\d]/g, '') || 0).toLocaleString('en-US')} EGP`
    respondKennelOffer(active.id, counterFor, 'counter', amount)
    setCounterFor(null)
    setCounterDraft('')
    showToast(t('vendor.kennel.offerToast.counter'))
  }

  return (
    <div className="vk-page">
      <VendorBreadcrumbs items={[{ label: t('vendor.nav.chats') }]} />
      <div className="vk-chat-shell card">
        <aside className="vk-chat-inbox">
          <h3>{t('vendor.kennel.inbox')}</h3>
          <ul>
            {chats.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={active?.id === c.id ? 'on' : undefined}
                  onClick={() => setActiveId(c.id)}
                >
                  <img src={c.avatar} alt="" />
                  <span>
                    <strong>
                      <bdi>{c.peer}</bdi>
                      {c.unread > 0 ? <em className="vk-unread">{c.unread}</em> : null}
                    </strong>
                    <span className="muted">{c.preview}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="vk-chat-thread">
          {active ? (
            <>
              <header>
                <strong>
                  <bdi>{active.peer}</bdi>
                </strong>
                <span className="muted">{active.updatedAt}</span>
              </header>
              <div className="vk-messages">
                {active.messages.map((m) =>
                  m.type === 'offer' ? (
                    <div key={m.id} className={`vk-bubble ${m.from} vk-offer`}>
                      <strong>{t('vendor.kennel.offer')}</strong>
                      <p>{m.amount}</p>
                      <em className={`vk-offer-status tone-${m.offerStatus}`}>
                        {t(`vendor.kennel.offerStatus.${m.offerStatus || 'pending'}`)}
                      </em>
                      {m.from === 'them' && m.offerStatus === 'pending' ? (
                        <div className="vk-offer-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => onOffer(m.id, 'accepted')}
                          >
                            {t('vendor.kennel.acceptOffer')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => onOffer(m.id, 'declined')}
                          >
                            {t('vendor.kennel.declineOffer')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => onOffer(m.id, 'counter')}
                          >
                            {t('vendor.kennel.counterOffer')}
                          </button>
                        </div>
                      ) : null}
                      {counterFor === m.id ? (
                        <form className="vk-counter-form" onSubmit={submitCounter}>
                          <input
                            value={counterDraft}
                            onChange={(e) => setCounterDraft(e.target.value)}
                            placeholder={t('vendor.kennel.counterPlaceholder')}
                          />
                          <button type="submit" className="btn btn-primary btn-sm">
                            {t('vendor.kennel.sendCounter')}
                          </button>
                        </form>
                      ) : null}
                      <em>{m.at}</em>
                    </div>
                  ) : (
                    <div key={m.id} className={`vk-bubble ${m.from}`}>
                      <p>{m.text}</p>
                      <em>{m.at}</em>
                    </div>
                  ),
                )}
              </div>
              <form className="vk-composer" onSubmit={send}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t('vendor.kennel.replyPlaceholder')}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  {t('vendor.kennel.send')}
                </button>
              </form>
            </>
          ) : (
            <div className="vk-empty">
              <p className="muted">{t('vendor.kennel.emptyChats')}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default VendorChats
