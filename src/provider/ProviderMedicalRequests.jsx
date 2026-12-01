import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import {
  fetchMedicalVerificationRequests,
  providerMedicalRequestsQueryKey,
  rejectMedicalRequest,
  verifyMedicalRequest,
} from '../data/providerPanel.js'
import ProviderBreadcrumbs from './ProviderBreadcrumbs.jsx'
import './ProviderPanel.css'

function ProviderMedicalRequests() {
  const { provider } = useOutletContext()
  const { t } = useLocale()
  const { showToast } = useToast()
  const live = useLiveBackend()
  const queryClient = useQueryClient()
  const [rejectId, setRejectId] = useState(null)
  const [reason, setReason] = useState('')

  const { data: requests = [], isLoading } = useQuery({
    queryKey: providerMedicalRequestsQueryKey(provider?.id),
    queryFn: () => fetchMedicalVerificationRequests(provider.id),
    enabled: live && Boolean(provider?.id),
  })

  const verifyMut = useMutation({
    mutationFn: (row) => verifyMedicalRequest(row.id, provider.id, row.updatedAt),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: providerMedicalRequestsQueryKey(provider.id),
      })
      showToast(t('provider.medicalRequests.toastVerified'))
    },
    onError: (err) => showToast(err.message || t('provider.medicalRequests.errors.verify')),
  })

  const rejectMut = useMutation({
    mutationFn: ({ id, reason: r }) => rejectMedicalRequest(id, r, provider.id),
    onSuccess: async () => {
      setRejectId(null)
      setReason('')
      await queryClient.invalidateQueries({
        queryKey: providerMedicalRequestsQueryKey(provider.id),
      })
      showToast(t('provider.medicalRequests.toastRejected'))
    },
    onError: (err) => showToast(err.message || t('provider.medicalRequests.errors.reject')),
  })

  if (!provider) return null

  return (
    <div className="pp-page">
      <ProviderBreadcrumbs items={[{ label: t('provider.nav.medicalRequests') }]} />
      <p className="muted">{t('provider.medicalRequests.sub')}</p>

      {!live ? (
        <div className="pp-empty card">
          <p>{t('provider.medicalRequests.mockOnly')}</p>
        </div>
      ) : isLoading ? (
        <p className="muted">{t('provider.medicalRequests.loading')}</p>
      ) : requests.length === 0 ? (
        <div className="pp-empty card">
          <p>{t('provider.empty.medicalRequests')}</p>
        </div>
      ) : (
        <div className="pp-medical-requests">
          {requests.map((row) => (
            <article key={row.id} className="card">
              <div className="pp-medical-request-head">
                <strong>{row.petName}</strong>
                <span className="caption muted">{row.date || '—'}</span>
              </div>
              <p>
                <strong>{row.type}</strong>
                {row.vet ? <span className="muted"> · {row.vet}</span> : null}
              </p>
              {row.note ? <p className="caption">{row.note}</p> : null}

              {rejectId === row.id ? (
                <div className="pp-medical-reject">
                  <label>
                    {t('provider.medicalRequests.reason')}
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t('provider.medicalRequests.reasonPh')}
                    />
                  </label>
                  <div className="pp-row-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setRejectId(null)
                        setReason('')
                      }}
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={rejectMut.isPending}
                      onClick={() => rejectMut.mutate({ id: row.id, reason })}
                    >
                      {t('provider.medicalRequests.reject')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pp-row-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={verifyMut.isPending}
                    onClick={() => verifyMut.mutate(row)}
                  >
                    {t('provider.medicalRequests.verify')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setRejectId(row.id)
                      setReason('')
                    }}
                  >
                    {t('provider.medicalRequests.reject')}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default ProviderMedicalRequests
