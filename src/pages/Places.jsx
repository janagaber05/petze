import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import LocationSheet from '../components/LocationSheet.jsx'
import ServiceMap from '../components/ServiceMap.jsx'
import {
  HeartIcon,
  PinIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
  VerifiedIcon,
} from '../components/Icons.jsx'
import {
  dogSizes,
  emptyPlaceFilters,
  fetchPlaces,
  filterPlaces,
  getPlaces,
  placeAreas,
  placeCategories,
  placesQueryKey,
  savePlaceLive,
  toMapItem,
  unsavePlaceLive,
} from '../data/places.js'
import { useLiveBackend } from '../lib/env.js'
import {
  getSavedIds,
  isSaved,
  saveItem,
  subscribeProfile,
  unsaveItem,
} from '../data/profile.js'
import SubHeader from '../components/SubHeader.jsx'
import { getSelectedArea, subscribeLocation } from '../data/location.js'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatArea } from '../utils/areas.js'
import './Places.css'
import './Services.css'

function getSavedSnapshot() {
  return getSavedIds()
}

function countActiveFilters(filters) {
  let n = 0
  if (filters.areas?.length) n += 1
  if (filters.setting && filters.setting !== 'any') n += 1
  if (filters.dogSizes?.length) n += 1
  if (filters.catsAllowed) n += 1
  if (filters.waterBowls) n += 1
  if (filters.petMenu) n += 1
  if (filters.offLeash) n += 1
  return n
}

function Places() {
  const navigate = useNavigate()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const saved = useSyncExternalStore(subscribeProfile, getSavedSnapshot, getSavedSnapshot)
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [view, setView] = useState('list')
  const [filters, setFilters] = useState(() => emptyPlaceFilters())
  const [draftFilters, setDraftFilters] = useState(() => emptyPlaceFilters())
  const [filterOpen, setFilterOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [areaHint, setAreaHint] = useState(false)
  const area = useSyncExternalStore(subscribeLocation, getSelectedArea, getSelectedArea)
  const [locOpen, setLocOpen] = useState(false)
  const carouselRef = useRef(null)

  const placesQuery = useQuery({
    queryKey: placesQueryKey({ category, locale }),
    queryFn: () => fetchPlaces({ category, locale }),
    enabled: live,
  })
  const placeList = live ? placesQuery.data || [] : getPlaces()

  useEffect(() => {
    if (live) {
      setLoading(placesQuery.isLoading)
      return undefined
    }
    const id = window.setTimeout(() => setLoading(false), 400)
    return () => window.clearTimeout(id)
  }, [live, placesQuery.isLoading])

  const results = useMemo(
    () =>
      filterPlaces({
        list: placeList,
        query,
        category,
        filters,
      }),
    [placeList, category, query, filters],
  )

  const mapItems = useMemo(() => results.map(toMapItem), [results])
  const activeFilterCount = countActiveFilters(filters)
  const draftCount = useMemo(
    () => filterPlaces({ list: placeList, query, category, filters: draftFilters }).length,
    [placeList, query, category, draftFilters],
  )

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

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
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
    const empty = emptyPlaceFilters()
    setDraftFilters(empty)
    setFilters(empty)
    setQuery('')
    setCategory('all')
    setFilterOpen(false)
  }

  function toggleDraftArea(area) {
    setDraftFilters((prev) => {
      const list = prev.areas
      const next = list.includes(area) ? list.filter((v) => v !== area) : [...list, area]
      return { ...prev, areas: next }
    })
  }

  function toggleDraftSize(size) {
    setDraftFilters((prev) => {
      const list = prev.dogSizes
      const next = list.includes(size) ? list.filter((v) => v !== size) : [...list, size]
      return { ...prev, dogSizes: next }
    })
  }

  function toggleSave(id) {
    if (isSaved('places', id)) {
      unsaveItem('places', id)
      if (live) unsavePlaceLive(id).catch(() => {})
    } else {
      saveItem('places', id)
      if (live) savePlaceLive(id).catch(() => {})
    }
  }

  return (
    <div className="places-page">
      <SubHeader
        title={t('places.title')}
        onBack={goBack}
        action={
          <button type="button" className="places-location" aria-label={t('places.currentArea')} onClick={() => setLocOpen(true)}>
            <PinIcon />
            {formatArea(area, locale, tOr)}
          </button>
        }
      />

      <form className="field places-search" onSubmit={(event) => event.preventDefault()}>
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('places.searchPlaceholder')}
          aria-label={t('places.searchAria')}
        />
        <button
          type="button"
          className="icon-button places-filter-btn"
          aria-label={t('places.openFilters')}
          onClick={openFilters}
        >
          <SlidersIcon />
          {activeFilterCount ? <span className="places-filter-badge">{activeFilterCount}</span> : null}
        </button>
      </form>

      <div className="places-chip-row" role="listbox" aria-label={t('places.categories')}>
        {placeCategories.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={category === item.id}
            className={`chip${category === item.id ? ' on' : ''}`}
            onClick={() => setCategory(item.id)}
          >
            {tOr(`category.${item.id}`, item.label)}
          </button>
        ))}
      </div>

      <div className="segment places-view-toggle" role="tablist" aria-label={t('places.viewMode')}>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'list'}
          className={view === 'list' ? 'on' : ''}
          onClick={() => setView('list')}
        >
          {t('places.list')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'map'}
          className={view === 'map' ? 'on' : ''}
          onClick={() => setView('map')}
        >
          {t('places.map')}
        </button>
      </div>

      {view === 'list' ? (
        <section className="places-list" aria-label={t('places.listAria')}>
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="places-card skeleton-card">
                <div className="skeleton places-skel-photo" />
                <div className="places-skel-lines">
                  <div className="skeleton" />
                  <div className="skeleton" />
                  <div className="skeleton" />
                </div>
              </div>
            ))
          ) : results.length ? (
            results.map((place) => (
              <PlaceCard
                key={place.id}
                place={place}
                saved={saved.places.includes(place.id)}
                onToggleSave={() => toggleSave(place.id)}
              />
            ))
          ) : (
            <div className="places-empty">
              <h2>{t('places.noMatch')}</h2>
              <p className="caption">{t('places.noMatchText')}</p>
              <button type="button" className="btn btn-primary" onClick={resetFilters}>
                {t('places.resetFilters')}
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="places-map-wrap" aria-label={t('places.mapAria')}>
          {areaHint ? (
            <button type="button" className="glass-btn places-area-pill" onClick={() => setAreaHint(false)}>
              {t('places.searchArea')}
            </button>
          ) : null}
          <ServiceMap
            providers={mapItems}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={() => setAreaHint(true)}
          />
          <div className="places-map-carousel" ref={carouselRef}>
            {results.map((place) => (
              <button
                key={place.id}
                type="button"
                data-id={place.id}
                className={`places-map-card card${selectedId === place.id ? ' on' : ''}`}
                onClick={() => {
                  setSelectedId(place.id)
                  navigate(`/places/${place.id}`)
                }}
              >
                <img src={place.photo} alt="" />
                <div>
                  <strong>
                    {place.name}
                    {place.verified ? (
                      <span className="verified" aria-label={t('common.verified')}>
                        <VerifiedIcon />
                      </span>
                    ) : null}
                  </strong>
                  <p className="caption">
                    ★ {place.rating} · {place.distanceKm} {t('common.km')} · {formatArea(place.area, locale, tOr)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <BottomSheet open={filterOpen} title={t('places.filters')} onClose={() => setFilterOpen(false)}>
        <div className="places-filter-block">
          <span className="label">{t('places.area')}</span>
          <div className="places-toggle-row wrap">
            {placeAreas.map((area) => (
              <button
                key={area}
                type="button"
                className={`chip${draftFilters.areas.includes(area) ? ' on' : ''}`}
                onClick={() => toggleDraftArea(area)}
              >
                {formatArea(area, locale, tOr)}
              </button>
            ))}
          </div>
        </div>

        <div className="places-filter-block">
          <span className="label">{t('places.settingLabel')}</span>
          <div className="places-toggle-row">
            {[
              { id: 'any' },
              { id: 'indoor' },
              { id: 'outdoor' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip${draftFilters.setting === item.id ? ' on' : ''}`}
                onClick={() => setDraftFilters((prev) => ({ ...prev, setting: item.id }))}
              >
                {t(`places.setting.${item.id}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="places-filter-block">
          <span className="label">{t('places.dogSize')}</span>
          <div className="places-toggle-row">
            {dogSizes.map((size) => (
              <button
                key={size.id}
                type="button"
                className={`chip${draftFilters.dogSizes.includes(size.id) ? ' on' : ''}`}
                onClick={() => toggleDraftSize(size.id)}
              >
                {t(`places.size.${size.id}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="places-filter-block row">
          <span>{t('places.catsAllowed')}</span>
          <button
            type="button"
            className={`toggle${draftFilters.catsAllowed ? ' on' : ''}`}
            aria-pressed={draftFilters.catsAllowed}
            onClick={() =>
              setDraftFilters((prev) => ({ ...prev, catsAllowed: !prev.catsAllowed }))
            }
          >
            <span className="toggle-knob" />
          </button>
        </div>

        <div className="places-filter-block row">
          <span>{t('places.waterBowls')}</span>
          <button
            type="button"
            className={`toggle${draftFilters.waterBowls ? ' on' : ''}`}
            aria-pressed={draftFilters.waterBowls}
            onClick={() =>
              setDraftFilters((prev) => ({ ...prev, waterBowls: !prev.waterBowls }))
            }
          >
            <span className="toggle-knob" />
          </button>
        </div>

        <div className="places-filter-block row">
          <span>{t('places.petMenu')}</span>
          <button
            type="button"
            className={`toggle${draftFilters.petMenu ? ' on' : ''}`}
            aria-pressed={draftFilters.petMenu}
            onClick={() => setDraftFilters((prev) => ({ ...prev, petMenu: !prev.petMenu }))}
          >
            <span className="toggle-knob" />
          </button>
        </div>

        <div className="places-filter-block row">
          <span>{t('places.offLeash')}</span>
          <button
            type="button"
            className={`toggle${draftFilters.offLeash ? ' on' : ''}`}
            aria-pressed={draftFilters.offLeash}
            onClick={() => setDraftFilters((prev) => ({ ...prev, offLeash: !prev.offLeash }))}
          >
            <span className="toggle-knob" />
          </button>
        </div>

        <div className="sheet-actions-row">
          <button type="button" className="btn btn-ghost" onClick={resetFilters}>
            {t('places.reset')}
          </button>
          <button type="button" className="btn btn-primary" onClick={applyFilters}>
            {t(draftCount === 1 ? 'places.showOne' : 'places.showMany', { count: draftCount })}
          </button>
        </div>
      </BottomSheet>
      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  )
}

function PlaceCard({ place, saved, onToggleSave }) {
  const { t, tOr, locale } = useLocale()
  return (
    <article className="places-card card">
      <Link to={`/places/${place.id}`} className="places-card-main">
        <div className="places-card-photo-wrap">
          <img src={place.photo} alt="" className="places-card-photo" />
          <button
            type="button"
            className={`heart${saved ? ' on' : ''}`}
            aria-label={saved ? t('places.unsaveNamed', { name: place.name }) : t('common.saveNamed', { name: place.name })}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onToggleSave()
            }}
          >
            <HeartIcon filled={saved} />
          </button>
        </div>
        <div className="places-card-body">
          <h3>
            {place.name}
            {place.verified ? (
              <span className="verified" aria-label={t('places.verifiedBy')}>
                <VerifiedIcon />
              </span>
            ) : null}
          </h3>
          <p className="caption">
            {tOr(`places.cat.${place.categoryLabel}`, place.categoryLabel)} · {formatArea(place.area, locale, tOr)}
          </p>
          <p className="places-card-meta">
            <span>
              <StarIcon /> {place.rating} ({place.reviews})
            </span>
            <span>· {place.distanceKm} {t('common.km')}</span>
            {place.openNow ? <span className="places-open">· {t('status.openNow')}</span> : null}
          </p>
          <div className="places-tag-row">
            {place.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="chip chip-neutral">
                {tOr(`places.tag.${tag}`, tag)}
              </span>
            ))}
          </div>
        </div>
      </Link>
    </article>
  )
}

export default Places
