import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  CalendarIcon,
  CakeIcon,
  CameraIcon,
  ChipIcon,
  DocIcon,
  GenderIcon,
  ImageIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  ScaleIcon,
  ShareIcon,
  ShieldIcon,
  StethoscopeIcon,
  SyringeIcon,
  UploadIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  addDocument,
  addMedicalHistory,
  addVaccination,
  addWeight,
  fetchPet,
  fetchPetOwner,
  fetchPetSummaries,
  petQueryKey,
  petRouteId,
  petsQueryKey,
  cancelRecordVerification,
  requestRecordVerification,
} from '../data/pets.js'
import { fetchProviders, providersQueryKey } from '../data/services.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { uploadFile } from '../services/storage.service.js'
import { shareContent } from '../utils/share.js'
import { formatAge, formatGender } from '../utils/localeFormat.js'
import { formatBreed } from '../data/breeds.js'
import './PetProfile.css'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'health', label: 'Health' },
  { id: 'documents', label: 'Documents' },
]

const RECORD_TYPES = ['Vaccine', 'Vet visit', 'Medication', 'Weight']

const RECORD_META = {
  Vaccine: {
    title: 'Add vaccine',
    save: 'Save vaccine',
    fields: ['vaccine', 'date', 'vet', 'nextDue', 'notes', 'attach'],
  },
  'Vet visit': {
    title: 'Add vet visit',
    save: 'Save visit',
    fields: ['visitType', 'date', 'vet', 'notes', 'attach'],
  },
  Medication: {
    title: 'Add medication',
    save: 'Save medication',
    fields: ['medication', 'dosage', 'date', 'endDate', 'vet', 'notes'],
  },
  Weight: {
    title: 'Log weight',
    save: 'Save weight',
    fields: ['weight', 'date', 'notes'],
  },
}

const VACCINE_OPTIONS = ['Rabies', 'DHPP', 'Bordetella', 'Leptospirosis', 'Other']
const VISIT_OPTIONS = ['Check-up', 'Vaccination', 'Emergency', 'Surgery', 'Follow-up']

const DOC_TITLE_OPTIONS = [
  'Vaccination card',
  'Adoption certificate',
  'Microchip certificate',
  'Medical report',
  'Other',
]

const statusLabel = {
  done: 'Done',
  due: 'Due soon',
  overdue: 'Overdue',
}

function formatDocDate(value) {
  if (!value) return 'Today'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function todayInputValue() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function WeightChart({ points }) {
  if (!points?.length) return null
  const width = 280
  const height = 96
  const padX = 8
  const padY = 12
  const values = points.map((p) => p.kg)
  const min = Math.min(...values) - 0.4
  const max = Math.max(...values) + 0.4
  const coords = points.map((point, index) => {
    const x = padX + (index / Math.max(points.length - 1, 1)) * (width - padX * 2)
    const y = height - padY - ((point.kg - min) / (max - min || 1)) * (height - padY * 2)
    return { x, y, ...point }
  })
  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ')
  const area = `${line} L ${coords.at(-1).x} ${height - padY} L ${coords[0].x} ${height - padY} Z`

  return (
    <svg className="weight-chart" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={area} className="weight-area" />
      <path d={line} className="weight-line" fill="none" />
      {coords.map((c, i) => (
        <circle key={c.id || `${c.month}-${i}`} cx={c.x} cy={c.y} r="3.2" className="weight-dot" />
      ))}
    </svg>
  )
}

function PetProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t, locale } = useLocale()
  const location = useLocation()
  const live = useLiveBackend()
  const petQuery = useQuery({
    queryKey: petQueryKey(id),
    queryFn: () => fetchPet(id, locale),
    enabled: Boolean(id),
  })
  const listQuery = useQuery({
    queryKey: petsQueryKey,
    queryFn: () => fetchPetSummaries(locale),
  })
  const ownerQuery = useQuery({
    queryKey: ['pet-owner'],
    queryFn: fetchPetOwner,
  })
  const pet = petQuery.data
  const pets = listQuery.data || []
  const owner = ownerQuery.data
  const initialTab =
    location.state?.tab === 'health' || location.state?.tab === 'documents'
      ? location.state.tab
      : 'overview'
  async function sharePet() {
    const result = await shareContent({ title: pet?.name, text: `${pet?.name} on Petze`, url: window.location.href })
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  const [tab, setTab] = useState(initialTab)
  const [tabsStuck, setTabsStuck] = useState(false)
  const [recordSheet, setRecordSheet] = useState(false)
  const [recordType, setRecordType] = useState('Vaccine')
  const [previewDoc, setPreviewDoc] = useState(null)
  const [uploadSheet, setUploadSheet] = useState(false)
  const [extraDocs, setExtraDocs] = useState({})
  const [docTitle, setDocTitle] = useState(DOC_TITLE_OPTIONS[0])
  const [docCustomTitle, setDocCustomTitle] = useState('')
  const [docDate, setDocDate] = useState(todayInputValue)
  const [pendingFile, setPendingFile] = useState(null)
  const [recordForm, setRecordForm] = useState({
    vaccine: VACCINE_OPTIONS[0],
    visitType: VISIT_OPTIONS[0],
    medication: '',
    dosage: '',
    weight: '',
    date: todayInputValue(),
    endDate: '',
    nextDue: '',
    vet: 'Dr. Hana Karim',
    notes: '',
  })
  const [recordError, setRecordError] = useState('')
  const [verifySheetRecord, setVerifySheetRecord] = useState(null)
  const [verifyProviderId, setVerifyProviderId] = useState('')
  const [verifyError, setVerifyError] = useState('')
  const tabsSentinel = useRef(null)
  const fileInputRef = useRef(null)

  const vetsQuery = useQuery({
    queryKey: providersQueryKey({ category: 'vets', locale }),
    queryFn: () => fetchProviders({ category: 'vets', locale }),
    enabled: live && Boolean(verifySheetRecord),
  })

  const saveRecordMutation = useMutation({
    mutationFn: async () => {
      if (!pet) throw new Error('no_pet')
      if (recordType === 'Vaccine') {
        return addVaccination(pet.id, {
          name: recordForm.vaccine === 'Other' ? recordForm.notes || 'Vaccine' : recordForm.vaccine,
          date: recordForm.date,
          nextDue: recordForm.nextDue,
          vet: recordForm.vet,
          notes: recordForm.notes,
        })
      }
      if (recordType === 'Weight') {
        return addWeight(pet.id, {
          weight: recordForm.weight,
          date: recordForm.date,
          notes: recordForm.notes,
        })
      }
      if (recordType === 'Vet visit') {
        return addMedicalHistory(pet.id, {
          type: recordForm.visitType,
          date: recordForm.date,
          vet: recordForm.vet,
          notes: recordForm.notes,
        })
      }
      return addMedicalHistory(pet.id, {
        type: 'Medication',
        date: recordForm.date,
        vet: recordForm.vet,
        notes: [recordForm.medication, recordForm.dosage, recordForm.notes].filter(Boolean).join(' — '),
      })
    },
    onSuccess: () => {
      setRecordSheet(false)
      setRecordError('')
      showToast(t('common.saved') || 'Saved')
    },
    onError: (err) => {
      setRecordError(err?.message || 'Could not save')
    },
  })

  const verifyMutation = useMutation({
    mutationFn: async () => {
      if (!pet || !verifySheetRecord || !verifyProviderId) {
        throw new Error('Pick a clinic')
      }
      const provider = (vetsQuery.data || []).find(
        (p) => p.uuid === verifyProviderId || p.id === verifyProviderId,
      )
      const providerUuid = provider?.uuid || verifyProviderId
      return requestRecordVerification(verifySheetRecord.id, providerUuid, pet.id)
    },
    onSuccess: () => {
      setVerifySheetRecord(null)
      setVerifyProviderId('')
      setVerifyError('')
      showToast('Verification requested')
    },
    onError: (err) => {
      setVerifyError(err?.message || 'Could not request verification')
    },
  })

  const stateTab = location.state?.tab
  const stateFrom = location.state?.from

  useEffect(() => {
    const nextTab = stateTab === 'health' || stateTab === 'documents' ? stateTab : 'overview'
    setTab(nextTab)
    setPreviewDoc(null)
    setRecordSheet(false)
    setVerifySheetRecord(null)
    setUploadSheet(false)
    setPendingFile((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
  }, [id, stateTab, stateFrom])

  useEffect(() => {
    return () => {
      Object.values(extraDocs)
        .flat()
        .forEach((doc) => {
          if (doc?.local && doc.preview?.startsWith('blob:')) {
            URL.revokeObjectURL(doc.preview)
          }
        })
    }
  }, [extraDocs])

  useEffect(() => {
    const node = tabsSentinel.current
    if (!node) return undefined
    const observer = new IntersectionObserver(
      ([entry]) => setTabsStuck(!entry.isIntersecting),
      { threshold: 1, rootMargin: '-1px 0px 0px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [id])

  const basicInfo = useMemo(() => {
    if (!pet) return []
    return [
      { label: 'Breed', value: pet.breed },
      { label: 'Birthday', value: pet.birthday },
      { label: 'Color', value: pet.color },
      { label: 'Neutered', value: pet.neutered ? 'Yes' : 'No' },
      { label: 'Microchip no.', value: pet.microchipNo },
    ]
  }, [pet])

  const documents = useMemo(() => {
    if (!pet) return []
    return [...(extraDocs[pet.id] || []), ...pet.documents]
  }, [extraDocs, pet])

  if (petQuery.isLoading) {
    return (
      <div className="pet-profile" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <p className="muted">Loading…</p>
      </div>
    )
  }

  if (petQuery.isError) {
    return (
      <div className="pet-profile" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh', gap: 12 }}>
        <p className="muted">Couldn’t load this pet.</p>
        <button type="button" className="btn btn-primary" onClick={() => petQuery.refetch()}>
          Retry
        </button>
      </div>
    )
  }

  if (!pet) {
    return <Navigate to="/profile" replace />
  }

  const petOwner = owner || {
    name: 'Pet owner',
    phone: '',
    avatar: '/photos/avatar.jpg',
    verified: false,
  }

  const hasHealth =
    pet.nextUp || pet.vaccinations.length > 0 || pet.history.length > 0

  function goBack() {
    if (previewDoc) {
      setPreviewDoc(null)
      return
    }
    if (uploadSheet) {
      clearPendingFile()
      setUploadSheet(false)
      return
    }
    if (recordSheet) {
      setRecordSheet(false)
      return
    }
    if (verifySheetRecord) {
      setVerifySheetRecord(null)
      setVerifyError('')
      return
    }
    const from = location.state?.from
    if (typeof from === 'string' && from && !from.startsWith('/pets/')) {
      navigate(from)
      return
    }
    navigate('/profile')
  }

  function openUploadSheet() {
    setDocTitle(DOC_TITLE_OPTIONS[0])
    setDocCustomTitle('')
    setDocDate(todayInputValue())
    setPendingFile((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
    setUploadSheet(true)
  }

  function clearPendingFile() {
    setPendingFile((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function onPickFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const isImage = file.type.startsWith('image/')
    const url = URL.createObjectURL(file)
    setPendingFile((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return {
        name: file.name,
        type: isImage ? 'image' : 'pdf',
        url,
        file,
      }
    })
  }

  async function saveUploadedDocument() {
    if (!pendingFile || !pet) return
    const title =
      docTitle === 'Other'
        ? docCustomTitle.trim() || pendingFile.name.replace(/\.[^.]+$/, '')
        : docTitle
    if (live) {
      try {
        const uploaded = pendingFile.file
          ? await uploadFile('pet_document', pendingFile.file, { entityId: pet.id })
          : { url: pendingFile.url, key: null }
        const fileUrl = uploaded.url || uploaded.key || pendingFile.url
        await addDocument(pet.id, {
          title,
          date: docDate,
          type: pendingFile.type,
          preview: fileUrl,
          fileUrl,
        })
        showToast(t('common.saved') || 'Saved')
      } catch (err) {
        showToast(err?.message || 'Could not upload')
        return
      }
    } else {
      const nextDoc = {
        id: `local-${Date.now()}`,
        title,
        date: formatDocDate(docDate),
        type: pendingFile.type,
        preview: pendingFile.url,
        local: true,
      }
      setExtraDocs((prev) => ({
        ...prev,
        [pet.id]: [nextDoc, ...(prev[pet.id] || [])],
      }))
      setPreviewDoc(nextDoc)
    }
    setPendingFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setUploadSheet(false)
    setTab('documents')
  }

  function openRecordSheet() {
    setRecordForm({
      vaccine: VACCINE_OPTIONS[0],
      visitType: VISIT_OPTIONS[0],
      medication: '',
      dosage: '',
      weight: '',
      date: todayInputValue(),
      endDate: '',
      nextDue: '',
      vet: 'Dr. Hana Karim',
      notes: '',
    })
    setRecordError('')
    setRecordSheet(true)
  }

  function updateRecord(field, value) {
    setRecordForm((prev) => ({ ...prev, [field]: value }))
  }

  return (
    <div className="pet-profile">
      <section className="pet-hero">
        <img className="pet-hero-photo" src={pet.photo} alt="" />
        <div className="pet-hero-fade" aria-hidden="true" />

        <div className="pet-hero-top">
          <button
            type="button"
            className="icon-button glass-btn"
            aria-label="Go back"
            onClick={goBack}
          >
            <BackIcon />
          </button>
          <div className="pet-hero-actions">
            <button type="button" className="icon-button glass-btn" aria-label="Share" onClick={sharePet}>
              <ShareIcon />
            </button>
            <Link
              to={`/pets/${petRouteId(pet)}/edit`}
              state={location.state}
              className="icon-button glass-btn"
              aria-label="Edit pet"
            >
              <PencilIcon />
            </Link>
          </div>
        </div>

        <div className="pet-switcher" aria-label="Your pets">
          {pets.map((item) => (
            <Link
              key={item.id}
              to={`/pets/${petRouteId(item)}`}
              replace
              state={location.state}
              className={`pet-switch-avatar${item.id === pet.id ? ' on' : ''}`}
              aria-label={item.name}
              aria-current={item.id === pet.id ? 'page' : undefined}
            >
              <img src={item.avatar || item.photo} alt="" />
            </Link>
          ))}
          <Link
            to="/pets/new"
            state={location.state}
            className="pet-switch-add"
            aria-label="Add pet"
          >
            <PlusIcon />
          </Link>
        </div>

        <div className="pet-hero-copy">
          <h1>{pet.name}</h1>
          <p className="caption">
            {formatBreed(pet.breed, locale)} · {formatGender(pet.gender, locale)}
          </p>
        </div>
      </section>

      <section className="pet-stats card">
        <div className="pet-stat">
          <span className="pet-stat-icon" aria-hidden="true">
            <CakeIcon />
          </span>
          <strong>{formatAge(pet.ageMonths, locale)}</strong>
          <span>{t('pet.age')}</span>
        </div>
        <div className="pet-stat">
          <span className="pet-stat-icon" aria-hidden="true">
            <ScaleIcon />
          </span>
          <strong>{pet.weight}</strong>
          <span>{t('pet.weight')}</span>
        </div>
        <div className="pet-stat">
          <span className="pet-stat-icon" aria-hidden="true">
            <GenderIcon />
          </span>
          <strong>{formatGender(pet.gender, locale)}</strong>
          <span>{t('pet.gender')}</span>
        </div>
        <div className="pet-stat">
          <span className="pet-stat-icon" aria-hidden="true">
            <ChipIcon />
          </span>
          <strong>{pet.microchip ? 'Yes' : 'No'}</strong>
          <span>Microchip</span>
        </div>
      </section>

      <div ref={tabsSentinel} className="pet-tabs-sentinel" aria-hidden="true" />

      <div className={`pet-tabs-wrap${tabsStuck ? ' stuck' : ''}`}>
        <div className="pet-tabs" role="tablist" aria-label="Pet sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? 'on' : ''}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pet-tab-panel" role="tabpanel">
        {tab === 'overview' ? (
          <>
            <section className="pet-block">
              <h2>About</h2>
              <p className="pet-bio">{pet.bio}</p>
              <div className="pet-chips">
                {pet.personality.map((trait) => (
                  <span key={trait} className="chip chip-info">
                    {trait}
                  </span>
                ))}
              </div>
            </section>

            <section className="pet-block">
              <h2>Basic info</h2>
              <div className="list-card card">
                {basicInfo.map((row) => (
                  <div key={row.label} className="info-row">
                    <span>{row.label}</span>
                    <strong>{row.value}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="pet-block">
              <h2>Owner</h2>
              <div className="owner-card card">
                <img src={petOwner.avatar} alt="" className="owner-avatar" />
                <div className="owner-copy">
                  <div className="owner-name">
                    <h3>{petOwner.name}</h3>
                    {petOwner.verified ? (
                      <span className="verified" aria-label="Verified">
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </div>
                  <p className="caption">{petOwner.phone}</p>
                </div>
                <a className="icon-button owner-call" href={`tel:${petOwner.phone}`} aria-label="Call owner">
                  <PhoneIcon />
                </a>
              </div>
            </section>
          </>
        ) : null}

        {tab === 'health' ? (
          hasHealth ? (
            <>
              {pet.nextUp ? (
                <section className="next-up">
                  <div className="next-up-icon" aria-hidden="true">
                    <SyringeIcon />
                  </div>
                  <div className="next-up-copy">
                    <p className="label">Next up</p>
                    <h2>{pet.nextUp.title}</h2>
                    <p className="caption">{pet.nextUp.meta}</p>
                  </div>
                  <div className="next-up-actions">
                    <button
                      type="button"
                      className="btn btn-sm glass-pill"
                      onClick={() => showToast(t('pet.addedCalendar'))}
                    >
                      <CalendarIcon />
                      Add to calendar
                    </button>
                    <Link to="/sos" className="btn btn-sm glass-pill">
                      Book
                    </Link>
                  </div>
                </section>
              ) : null}

              <section className="pet-block">
                <div className="block-head">
                  <h2>Vaccinations</h2>
                </div>
                <div className="list-card card">
                  {pet.vaccinations.map((shot) => (
                    <div key={shot.id} className="vax-row">
                      <span className="list-icon">
                        <ShieldIcon />
                      </span>
                      <div className="vax-copy">
                        <strong>{shot.name}</strong>
                        <span className="caption">{shot.date}</span>
                      </div>
                      <span className={`chip status-${shot.status}`}>{statusLabel[shot.status]}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="pet-block">
                <h2>Weight tracker</h2>
                <div className="weight-card card">
                  <div className="weight-head">
                    <strong>{pet.weight}</strong>
                    <span className="caption">Last 6 months</span>
                  </div>
                  <WeightChart points={pet.weights} />
                  <div className="weight-months">
                    {pet.weights.map((point) => (
                      <span key={point.month}>{point.month}</span>
                    ))}
                  </div>
                </div>
              </section>

              {pet.history.length ? (
                <section className="pet-block">
                  <h2>Medical history</h2>
                  <div className="timeline card">
                    {pet.history.map((visit) => (
                      <div key={visit.id} className="timeline-row">
                        <span className="timeline-dot" aria-hidden="true" />
                        <div className="timeline-copy">
                          <p className="caption">{visit.date}</p>
                          <strong>{visit.type}</strong>
                          <div className="timeline-vet">
                            <span>{visit.vet}</span>
                            {visit.verified ? (
                              <span className="verified" aria-label="Verified">
                                <VerifiedIcon />
                              </span>
                            ) : null}
                          </div>
                          <p className="caption">{visit.note}</p>
                          {visit.verified ? (
                            <p className="caption muted">Verified by vet — can&apos;t be edited</p>
                          ) : (
                            <div className="timeline-verify">
                              {visit.requestedProviderId ? (
                                <>
                                  <p className="caption muted">Verification requested — waiting on clinic</p>
                                  {live ? (
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-sm"
                                      onClick={async () => {
                                        try {
                                          await cancelRecordVerification(visit.id, pet.id)
                                          showToast('Request cancelled')
                                        } catch (err) {
                                          showToast(err?.message || 'Could not cancel')
                                        }
                                      }}
                                    >
                                      Cancel request
                                    </button>
                                  ) : null}
                                </>
                              ) : (
                                <>
                                  {visit.rejectReason ? (
                                    <p className="caption muted">
                                      Clinic declined{visit.rejectReason ? `: ${visit.rejectReason}` : ''}
                                    </p>
                                  ) : null}
                                  {live ? (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => {
                                        setVerifySheetRecord(visit)
                                        setVerifyProviderId('')
                                        setVerifyError('')
                                      }}
                                    >
                                      Ask your vet to verify
                                    </button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {(pet.allergies.length || pet.conditions.length) ? (
                <section className="pet-block">
                  <h2>Allergies & conditions</h2>
                  <div className="pet-chips">
                    {pet.allergies.map((item) => (
                      <span key={item} className="chip chip-danger">
                        {item}
                      </span>
                    ))}
                    {pet.conditions.map((item) => (
                      <span key={item} className="chip chip-neutral">
                        {item}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : (
            <section className="empty-health card">
              <span className="empty-icon" aria-hidden="true">
                <StethoscopeIcon />
              </span>
              <h2>No health records yet</h2>
              <p className="caption">
                Track vaccines, visits, and weight for {pet.name} in one place.
              </p>
              <button type="button" className="btn btn-primary" onClick={openRecordSheet}>
                Add first record
              </button>
            </section>
          )
        ) : null}

        {tab === 'documents' ? (
          <section className="pet-block">
            <div className="docs-grid">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  className="doc-card card"
                  onClick={() => setPreviewDoc(doc)}
                >
                  <span className="doc-icon" aria-hidden="true">
                    {doc.type === 'image' ? <ImageIcon /> : <DocIcon />}
                  </span>
                  <strong>{doc.title}</strong>
                  <span className="caption">{doc.date}</span>
                </button>
              ))}
              <button type="button" className="doc-upload" onClick={openUploadSheet}>
                <span className="doc-upload-icon" aria-hidden="true">
                  <UploadIcon />
                </span>
                Upload document
              </button>
            </div>
          </section>
        ) : null}
      </div>

      {tab === 'health' ? (
        <button type="button" className="fab-add" onClick={openRecordSheet}>
          <PlusIcon />
          Add record
        </button>
      ) : null}

      <BottomSheet
        open={Boolean(verifySheetRecord)}
        title="Ask your vet to verify"
        onClose={() => {
          setVerifySheetRecord(null)
          setVerifyError('')
        }}
      >
        <p className="caption muted">
          Choose a verified clinic to review{' '}
          {verifySheetRecord ? `${verifySheetRecord.type} · ${verifySheetRecord.date}` : 'this record'}.
        </p>
        <label className="sheet-field">
          <span className="caption">Clinic</span>
          <select
            value={verifyProviderId}
            onChange={(e) => setVerifyProviderId(e.target.value)}
          >
            <option value="">Select clinic…</option>
            {(vetsQuery.data || []).map((clinic) => (
              <option key={clinic.uuid || clinic.id} value={clinic.uuid || clinic.id}>
                {clinic.name}
              </option>
            ))}
          </select>
        </label>
        {verifyError ? <p className="form-error">{verifyError}</p> : null}
        <button
          type="button"
          className="btn btn-primary"
          disabled={!verifyProviderId || verifyMutation.isPending}
          onClick={() => verifyMutation.mutate()}
        >
          {verifyMutation.isPending ? 'Sending…' : 'Send request'}
        </button>
      </BottomSheet>

      <BottomSheet
        open={recordSheet}
        title={RECORD_META[recordType].title}
        onClose={() => setRecordSheet(false)}
      >
        <label className="sheet-field">
          <span className="caption">Type</span>
          <div className="type-row">
            {RECORD_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={recordType === type ? 'on' : ''}
                onClick={() => setRecordType(type)}
              >
                {type}
              </button>
            ))}
          </div>
        </label>

        {RECORD_META[recordType].fields.includes('vaccine') ? (
          <label className="sheet-field">
            <span className="caption">Vaccine</span>
            <select
              value={recordForm.vaccine}
              onChange={(e) => updateRecord('vaccine', e.target.value)}
            >
              {VACCINE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('visitType') ? (
          <label className="sheet-field">
            <span className="caption">Visit type</span>
            <select
              value={recordForm.visitType}
              onChange={(e) => updateRecord('visitType', e.target.value)}
            >
              {VISIT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('medication') ? (
          <label className="sheet-field">
            <span className="caption">Medication</span>
            <input
              type="text"
              placeholder="e.g. Apoquel"
              value={recordForm.medication}
              onChange={(e) => updateRecord('medication', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('dosage') ? (
          <label className="sheet-field">
            <span className="caption">Dosage</span>
            <input
              type="text"
              placeholder="e.g. 1 tablet daily"
              value={recordForm.dosage}
              onChange={(e) => updateRecord('dosage', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('weight') ? (
          <label className="sheet-field">
            <span className="caption">Weight (kg)</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              placeholder={String(pet.weight || '').replace(' kg', '')}
              value={recordForm.weight}
              onChange={(e) => updateRecord('weight', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('date') ? (
          <label className="sheet-field">
            <span className="caption">
              {recordType === 'Medication' ? 'Start date' : 'Date'}
            </span>
            <input
              type="date"
              value={recordForm.date}
              onChange={(e) => updateRecord('date', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('endDate') ? (
          <label className="sheet-field">
            <span className="caption">End date</span>
            <input
              type="date"
              value={recordForm.endDate}
              onChange={(e) => updateRecord('endDate', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('nextDue') ? (
          <label className="sheet-field">
            <span className="caption">Next due</span>
            <input
              type="date"
              value={recordForm.nextDue}
              onChange={(e) => updateRecord('nextDue', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('vet') ? (
          <label className="sheet-field">
            <span className="caption">
              {recordType === 'Medication' ? 'Prescribed by' : 'Vet'}
            </span>
            <input
              type="text"
              placeholder="Dr. Hana Karim"
              value={recordForm.vet}
              onChange={(e) => updateRecord('vet', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('notes') ? (
          <label className="sheet-field">
            <span className="caption">Notes</span>
            <textarea
              rows={3}
              placeholder={
                recordType === 'Weight'
                  ? 'Optional — how is energy, appetite…'
                  : 'Optional notes'
              }
              value={recordForm.notes}
              onChange={(e) => updateRecord('notes', e.target.value)}
            />
          </label>
        ) : null}

        {RECORD_META[recordType].fields.includes('attach') ? (
          <button
            type="button"
            className="sheet-action"
            onClick={() => {
              setRecordSheet(false)
              setUploadSheet(true)
            }}
          >
            <UploadIcon />
            Attach file
          </button>
        ) : null}

        {recordError ? <p className="muted">{recordError}</p> : null}

        <button
          type="button"
          className="btn btn-primary"
          disabled={saveRecordMutation.isPending}
          onClick={() => saveRecordMutation.mutate()}
        >
          {saveRecordMutation.isPending ? (
            <span className="btn-spinner" aria-hidden="true" />
          ) : null}
          {RECORD_META[recordType].save}
        </button>
      </BottomSheet>

      <BottomSheet
        open={uploadSheet}
        title="Upload document"
        onClose={() => {
          clearPendingFile()
          setUploadSheet(false)
        }}
      >
        <label className="sheet-field">
          <span className="caption">Document type</span>
          <select value={docTitle} onChange={(event) => setDocTitle(event.target.value)}>
            {DOC_TITLE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        {docTitle === 'Other' ? (
          <label className="sheet-field">
            <span className="caption">Title</span>
            <input
              type="text"
              value={docCustomTitle}
              onChange={(event) => setDocCustomTitle(event.target.value)}
              placeholder="Document name"
            />
          </label>
        ) : null}

        <label className="sheet-field">
          <span className="caption">Date</span>
          <input
            type="date"
            value={docDate}
            onChange={(event) => setDocDate(event.target.value)}
          />
        </label>

        <input
          ref={fileInputRef}
          className="file-input-hidden"
          type="file"
          accept="image/*,.pdf,application/pdf"
          onChange={onPickFile}
        />

        {pendingFile ? (
          <div className="upload-preview card">
            {pendingFile.type === 'image' ? (
              <img src={pendingFile.url} alt="" />
            ) : (
              <span className="upload-preview-file" aria-hidden="true">
                <DocIcon />
              </span>
            )}
            <div className="upload-preview-copy">
              <strong>{pendingFile.name}</strong>
              <span className="caption">
                {pendingFile.type === 'image' ? 'Image' : 'PDF'} ready to upload
              </span>
            </div>
            <button type="button" className="text-link" onClick={clearPendingFile}>
              Remove
            </button>
          </div>
        ) : (
          <div className="upload-pickers">
            <button
              type="button"
              className="sheet-action"
              onClick={() => {
                if (fileInputRef.current) {
                  fileInputRef.current.accept = 'image/*'
                  fileInputRef.current.capture = 'environment'
                  fileInputRef.current.click()
                }
              }}
            >
              <CameraIcon />
              Take photo
            </button>
            <button
              type="button"
              className="sheet-action"
              onClick={() => {
                if (fileInputRef.current) {
                  fileInputRef.current.accept = 'image/*'
                  fileInputRef.current.removeAttribute('capture')
                  fileInputRef.current.click()
                }
              }}
            >
              <ImageIcon />
              Choose from gallery
            </button>
            <button
              type="button"
              className="sheet-action"
              onClick={() => {
                if (fileInputRef.current) {
                  fileInputRef.current.accept = 'image/*,.pdf,application/pdf'
                  fileInputRef.current.removeAttribute('capture')
                  fileInputRef.current.click()
                }
              }}
            >
              <UploadIcon />
              Choose file
            </button>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          disabled={!pendingFile}
          onClick={saveUploadedDocument}
        >
          Upload
        </button>
      </BottomSheet>

      {previewDoc
        ? (
            <div className="doc-preview" role="dialog" aria-modal="true" aria-label={previewDoc.title}>
              <div className="doc-preview-top">
                <button
                  type="button"
                  className="icon-button glass-btn"
                  aria-label="Close preview"
                  onClick={() => setPreviewDoc(null)}
                >
                  <BackIcon />
                </button>
                <h2>{previewDoc.title}</h2>
                <span className="doc-preview-spacer" />
              </div>
              {previewDoc.type === 'pdf' && previewDoc.local ? (
                <div className="doc-preview-pdf">
                  <DocIcon />
                  <p>{previewDoc.title}</p>
                  <a className="btn btn-secondary" href={previewDoc.preview} target="_blank" rel="noreferrer">
                    Open file
                  </a>
                </div>
              ) : (
                <img src={previewDoc.preview} alt={previewDoc.title} />
              )}
            </div>
          )
        : null}
    </div>
  )
}

export default PetProfile
