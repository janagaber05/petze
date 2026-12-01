import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import LocationSheet from '../components/LocationSheet.jsx'
import MainHeader from '../components/MainHeader.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { formatArea } from '../utils/areas.js'
import { formatServiceCaption } from '../utils/i18nLabels.js'
import ServiceMap from '../components/ServiceMap.jsx'
import {
  ChevronIcon,
  GridIcon,
  HeartIcon,
  KennelIcon,
  PhoneIcon,
  PinIcon,
  RescuePawIcon,
  ScissorsIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
  StethoscopeIcon,
  TrainingIcon,
  VerifiedIcon,
  WhatsAppIcon,
} from '../components/Icons.jsx'
import {
  defaultFilters,
  fetchProviders,
  filterProviders,
  mapsUrl,
  petTypeChips,
  providersQueryKey,
  quickFilters,
  ratingFilters,
  serviceCategories,
  serviceLocation,
  servicesByCategory,
  statusMeta,
  trainingFormatChips,
  trainingPetAgeChips,
  trainingTypeChips,
  whatsappUrl,
} from '../data/services.js'
import {
  getAdminModerationRevision,
  getFeaturedProviderIds,
  isProviderSuspended,
  subscribeAdminModeration,
} from '../data/adminModeration.js'
import {
  fetchSosOpenVets,
  getEmergencyOpenCount,
  getProviderPanelRevision,
  getSosOpenVets,
  isEmergencyAvailable,
  subscribeProviderPanel,
  trackProviderEvent,
} from '../data/providerPanel.js'
import { getSelectedArea, subscribeLocation } from '../data/location.js'
import './Services.css'

const categoryIcons = {
  grid: GridIcon,
  stethoscope: StethoscopeIcon,
  scissors: ScissorsIcon,
  kennel: KennelIcon,
  training: TrainingIcon,
  paw: RescuePawIcon,
}

function Services() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const [params] = useSearchParams()
  const initialCategory = params.get('type')
  const emergencyMode = params.get('emergency') === '1'
  const validCategory = serviceCategories.some((c) => c.id === initialCategory)
    ? initialCategory
    : 'all'

  const [category, setCategory] = useState(validCategory)
  const [query, setQuery] = useState('')
  const [view, setView] = useState(params.get('view') === 'map' ? 'map' : 'list')
  const [quick, setQuick] = useState(() => (emergencyMode ? ['open', 'nearest'] : []))
  const [filters, setFilters] = useState(() =>
    emergencyMode ? { ...defaultFilters, openNow: true } : defaultFilters,
  )
  const [draftFilters, setDraftFilters] = useState(() =>
    emergencyMode ? { ...defaultFilters, openNow: true } : defaultFilters,
  )
  const [filterOpen, setFilterOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [locationOn, setLocationOn] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [areaHint, setAreaHint] = useState(false)
  const area = useSyncExternalStore(subscribeLocation, getSelectedArea, getSelectedArea)
  useSyncExternalStore(subscribeProviderPanel, getProviderPanelRevision, getProviderPanelRevision)
  useSyncExternalStore(subscribeAdminModeration, getAdminModerationRevision, getAdminModerationRevision)
  const [locOpen, setLocOpen] = useState(false)
  const carouselRef = useRef(null)
  const providersQuery = useQuery({
    queryKey: providersQueryKey({
      category: 'all',
      locale,
      lat: serviceLocation.center[0],
      lng: serviceLocation.center[1],
    }),
    queryFn: () =>
      fetchProviders({
        category: 'all',
        locale,
        lat: serviceLocation.center[0],
        lng: serviceLocation.center[1],
      }),
    enabled: live,
  })
  const sosQuery = useQuery({
    queryKey: ['sos-emergency-vets', { lat: serviceLocation.center[0], lng: serviceLocation.center[1] }],
    queryFn: () =>
      fetchSosOpenVets({
        lat: serviceLocation.center[0],
        lng: serviceLocation.center[1],
        locale,
      }),
    enabled: live && emergencyMode,
  })

  useEffect(() => {
    if (live) {
      setLoading(Boolean(providersQuery.isLoading && !providersQuery.data))
      return undefined
    }
    const id = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(id)
  }, [live, providersQuery.isLoading, providersQuery.data])

  const results = useMemo(() => {
    const featured = new Set(getFeaturedProviderIds())
    const notSuspended = (p) => !isProviderSuspended(p.id)
    const withFeatureSort = (list) =>
      [...list]
        .filter(notSuspended)
        .sort((a, b) => Number(featured.has(b.id)) - Number(featured.has(a.id)))
    const source = live ? providersQuery.data || [] : undefined
    if (emergencyMode) {
      const sosIds = new Set(
        (live ? sosQuery.data || getSosOpenVets() : getSosOpenVets()).map((v) => v.id),
      )
      return withFeatureSort(
        filterProviders({
          providers: source,
          category: 'vets',
          query,
          quick: ['nearest'],
          filters: { ...defaultFilters },
        }).filter((p) => sosIds.has(p.id) || isEmergencyAvailable(p.id) || p.open24h),
      )
    }
    return withFeatureSort(
      filterProviders({
        providers: source,
        category,
        query,
        quick,
        filters,
      }),
    )
  }, [category, query, quick, filters, emergencyMode, live, providersQuery.data, sosQuery.data])

  useEffect(() => {
    if (!results.length) {
      setSelectedId(null)
      return
    }
    if (!results.some((p) => p.id === selectedId)) {
      setSelectedId(results[0].id)
    }
  }, [results, selectedId])

  useEffect(() => {
    if (view !== 'map' || !selectedId || !carouselRef.current) return
    const card = carouselRef.current.querySelector(`[data-id="${selectedId}"]`)
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [selectedId, view])

  function toggleQuick(id) {
    setQuick((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function selectCategory(id) {
    setCategory(id)
  }

  function openFilters() {
    setDraftFilters(filters)
    setFilterOpen(true)
  }

  function applyFilters() {
    setFilters(draftFilters)
    setFilterOpen(false)
  }

  function resetFilters() {
    setDraftFilters(defaultFilters)
    setFilters(defaultFilters)
    setQuick([])
    setQuery('')
    setCategory('all')
    setFilterOpen(false)
  }

  function toggleDraftChip(key, value) {
    setDraftFilters((prev) => {
      const list = prev[key]
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
      return { ...prev, [key]: next }
    })
  }

  const isTraining = category === 'training'
  const serviceChipOptions = servicesByCategory[category] || servicesByCategory.vets
  const emergencyCount = getEmergencyOpenCount()

  return (
    <div className="services-page">
      <MainHeader
        title={t('nav.services')}
        actions={
          <button type="button" className="svc-location" aria-label={t('services.changeLocation')} onClick={() => setLocOpen(true)}>
            <PinIcon />
            {formatArea(area, locale, tOr)}
            <ChevronIcon />
          </button>
        }
      />

      <form className="field svc-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('services.searchPlaceholder')}
          aria-label={t('services.searchAria')}
        />
        <button
          type="button"
          className="icon-button svc-filter-btn"
          aria-label={t('services.openFilters')}
          onClick={openFilters}
        >
          <SlidersIcon />
        </button>
      </form>

      <div className="svc-cat-grid" role="listbox" aria-label={t('services.categories')}>
        {serviceCategories.map((item) => {
          const Icon = categoryIcons[item.icon]
          const on = category === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={on}
              className={`svc-cat${on ? ' on' : ''}`}
              onClick={() => selectCategory(item.id)}
            >
              <span className="svc-cat-icon" aria-hidden="true">
                <Icon />
              </span>
              <strong>{tOr(`services.cat.${item.id}`, item.label)}</strong>
              <span className="caption">
                {t('services.nearCount', { count: parseInt(item.countLabel, 10) })}
              </span>
            </button>
          )
        })}
      </div>

      <Link to="/sos" className="svc-emergency">
        <div>
          <strong>{t('services.needHelp')}</strong>
          <p className="caption">
            {t(emergencyCount === 1 ? 'services.vetOpen24One' : 'services.vetOpen24Many', {
              count: emergencyCount,
            })}
          </p>
        </div>
        <span className="svc-emergency-arrow" aria-hidden="true">
          <ChevronIcon />
        </span>
      </Link>

      <div className="segment svc-view-toggle" role="tablist" aria-label={t('services.viewMode')}>
        <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
          {t('services.list')}
        </button>
        <button type="button" role="tab" aria-selected={view === 'map'} className={view === 'map' ? 'on' : ''} onClick={() => setView('map')}>
          {t('services.map')}
        </button>
      </div>

      <div className="svc-chip-row" role="listbox" aria-label={t('services.quickFilters')}>
        {quickFilters.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={quick.includes(item.id)}
            className={`chip${quick.includes(item.id) ? ' on' : ''}`}
            onClick={() => toggleQuick(item.id)}
          >
            {tOr(`services.quick.${item.id}`, item.label)}
          </button>
        ))}
      </div>

      {!locationOn ? (
        <section className="svc-location-card card">
          <PinIcon />
          <div>
            <strong>{t('services.locationOff')}</strong>
            <p className="caption">{t('services.locationOffText')}</p>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setLocationOn(true)}>
            {t('common.enable')}
          </button>
        </section>
      ) : null}

      {view === 'list' ? (
        <section className="svc-list" aria-label={t('services.providers')}>
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="svc-card skeleton-card">
                <div className="skeleton svc-skel-photo" />
                <div className="svc-skel-lines">
                  <div className="skeleton" />
                  <div className="skeleton" />
                  <div className="skeleton" />
                </div>
              </div>
            ))
          ) : results.length ? (
            results.map((provider) => (
              <ProviderCard key={provider.id} provider={provider} />
            ))
          ) : (
            <div className="svc-empty">
              <h2>{t('services.noMatch')}</h2>
              <p className="caption">{t('services.noMatchText')}</p>
              <button type="button" className="btn btn-primary" onClick={resetFilters}>
                {t('services.resetFilters')}
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="svc-map-wrap" aria-label={t('services.mapOfProviders')}>
          {areaHint ? (
            <button type="button" className="glass-btn svc-area-pill" onClick={() => setAreaHint(false)}>
              {t('services.searchArea')}
            </button>
          ) : null}
          <ServiceMap
            providers={results}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={() => setAreaHint(true)}
          />
          <div className="svc-map-carousel" ref={carouselRef}>
            {results.map((provider) => (
              <button
                key={provider.id}
                type="button"
                data-id={provider.id}
                className={`svc-map-card card${selectedId === provider.id ? ' on' : ''}`}
                onClick={() => {
                  setSelectedId(provider.id)
                  navigate(`/services/${provider.id}`)
                }}
              >
                <img src={provider.photo} alt="" />
                <div>
                  <strong>
                    {provider.name}
                    {provider.verified ? (
                      <span className="verified" aria-label={t('common.verified')}>
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </strong>
                  <p className="caption">
                    ★ {provider.rating} · {provider.distanceKm} {t('common.km')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <BottomSheet open={filterOpen} title={t('market.filters')} onClose={() => setFilterOpen(false)}>
        <label className="svc-filter-block">
          <span className="label">{t('services.distance', { km: draftFilters.distanceKm })}</span>
          <input
            type="range"
            min="1"
            max="20"
            value={draftFilters.distanceKm}
            onChange={(event) =>
              setDraftFilters((prev) => ({ ...prev, distanceKm: Number(event.target.value) }))
            }
          />
        </label>

        <div className="svc-filter-block">
          <span className="label">{t('services.availability')}</span>
          <div className="svc-toggle-row">
            <button
              type="button"
              className={`chip${draftFilters.openNow ? ' on' : ''}`}
              onClick={() => setDraftFilters((prev) => ({ ...prev, openNow: !prev.openNow }))}
            >
              {t('common.openNow')}
            </button>
            <button
              type="button"
              className={`chip${draftFilters.open24h ? ' on' : ''}`}
              onClick={() => setDraftFilters((prev) => ({ ...prev, open24h: !prev.open24h }))}
            >
              24h
            </button>
          </div>
        </div>

        {isTraining ? (
          <>
            <div className="svc-filter-block">
              <span className="label">{t('services.trainingType')}</span>
              <div className="svc-toggle-row wrap">
                {trainingTypeChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${draftFilters.trainingTypes.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleDraftChip('trainingTypes', chip)}
                  >
                    {tOr(`services.chip.${chip}`, chip)}
                  </button>
                ))}
              </div>
            </div>

            <div className="svc-filter-block">
              <span className="label">{t('services.format')}</span>
              <div className="svc-toggle-row wrap">
                {trainingFormatChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${draftFilters.formats.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleDraftChip('formats', chip)}
                  >
                    {tOr(`services.chip.${chip}`, chip)}
                  </button>
                ))}
              </div>
            </div>

            <div className="svc-filter-block">
              <span className="label">{t('services.petAge')}</span>
              <div className="svc-toggle-row wrap">
                {trainingPetAgeChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${draftFilters.petAges.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleDraftChip('petAges', chip)}
                  >
                    {tOr(`services.chip.${chip}`, chip)}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="svc-filter-block">
              <span className="label">{t('market.petTypeLabel')}</span>
              <div className="svc-toggle-row wrap">
                {petTypeChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${draftFilters.petTypes.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleDraftChip('petTypes', chip)}
                  >
                    {tOr(`services.chip.${chip}`, chip)}
                  </button>
                ))}
              </div>
            </div>

            <div className="svc-filter-block">
              <span className="label">{t('nav.services')}</span>
              <div className="svc-toggle-row wrap">
                {serviceChipOptions.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`chip${draftFilters.services.includes(chip) ? ' on' : ''}`}
                    onClick={() => toggleDraftChip('services', chip)}
                  >
                    {tOr(`services.chip.${chip}`, chip)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="svc-filter-block">
          <span className="label">{t('services.rating')}</span>
          <div className="svc-toggle-row">
            {ratingFilters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip${draftFilters.rating === item.id ? ' on' : ''}`}
                onClick={() =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    rating: prev.rating === item.id ? null : item.id,
                  }))
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="svc-filter-block row">
          <span>{t('market.verifiedOnlyShort')}</span>
          <button
            type="button"
            className={`toggle${draftFilters.verifiedOnly ? ' on' : ''}`}
            aria-pressed={draftFilters.verifiedOnly}
            onClick={() =>
              setDraftFilters((prev) => ({ ...prev, verifiedOnly: !prev.verifiedOnly }))
            }
          >
            <span className="toggle-knob" />
          </button>
        </div>

        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={resetFilters}>
            {t('common.reset')}
          </button>
          <button type="button" className="btn btn-primary" onClick={applyFilters}>
            {t('market.showMany', {
              count: filterProviders({ category, query, quick, filters: draftFilters }).length,
            })}
          </button>
        </div>
      </BottomSheet>
      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  )
}

function ProviderCard({ provider }) {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const status = statusMeta(provider.status)
  const chips = provider.services.slice(0, 3)
  const isTraining = provider.category === 'training'

  return (
    <article className="svc-card card">
      <Link to={`/services/${provider.id}`} className="svc-card-main">
        <img src={provider.photo} alt="" className="svc-card-photo" />
        <div className="svc-card-body">
          <h3>
            {provider.name}
            {provider.verified ? (
              <span className="verified" aria-label={t('common.verified')}>
                <VerifiedIcon />
              </span>
            ) : null}
          </h3>
          <p className="caption">
            {tOr(`services.type.${provider.typeLabel}`, provider.typeLabel)} ·{' '}
            {locale === 'ar' && provider.specialtyAr ? provider.specialtyAr : provider.specialty}
          </p>
          {isTraining && provider.formatCaption ? (
            <p className="caption svc-format-caption">
              {formatServiceCaption(provider.formatCaption, tOr)}
            </p>
          ) : null}
          <p className="svc-card-meta">
            <span>
              <StarIcon /> {provider.rating} ({provider.reviews})
            </span>
            <span>· {provider.distanceKm} {t('common.km')}</span>
            <span>· {formatArea(provider.place, locale, tOr)}</span>
          </p>
          <span className={`chip svc-status ${status.tone}`}>{tOr(`services.status.${provider.status}`, status.label)}</span>
          <div className="svc-service-chips">
            {chips.map((chip) => (
              <span key={chip} className="chip chip-neutral">
                {tOr(`services.chip.${chip}`, chip)}
              </span>
            ))}
            {provider.category === 'shelters' && provider.adoptionCount ? (
              <span
                role="link"
                tabIndex={0}
                className="chip chip-success svc-adopt-chip"
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  navigate('/market', { state: { mode: 'adopt' } })
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    event.stopPropagation()
                    navigate('/market', { state: { mode: 'adopt' } })
                  }
                }}
              >
                <HeartIcon /> {t('services.adoptionCount', { count: provider.adoptionCount })}
              </span>
            ) : null}
          </div>
        </div>
      </Link>

      <div className="svc-card-actions">
        <a
          className="svc-act call"
          href={`tel:${provider.phone}`}
          aria-label={t('common.callNamed', { name: provider.name })}
          onClick={() => trackProviderEvent(provider.id, 'call')}
        >
          <PhoneIcon />
        </a>
        <a
          className="svc-act wa"
          href={whatsappUrl(provider)}
          target="_blank"
          rel="noreferrer"
          aria-label={t('services.whatsappNamed', { name: provider.name })}
          onClick={() => trackProviderEvent(provider.id, 'whatsapp')}
        >
          <WhatsAppIcon />
        </a>
        <a
          className="svc-act dir"
          href={mapsUrl(provider)}
          target="_blank"
          rel="noreferrer"
          aria-label={t('services.directionsTo', { name: provider.name })}
          onClick={() => trackProviderEvent(provider.id, 'directions')}
        >
          <PinIcon />
        </a>
      </div>
    </article>
  )
}

export default Services
