import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import BottomSheet from '../components/BottomSheet.jsx'
import {
  BackIcon,
  PhoneIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  ShareIcon,
} from '../components/Icons.jsx'
import {
  fetchLostFoundPosts,
  filterLostFoundMapPosts,
  getLostFoundPosts,
  getPostCallPhone,
  lostFoundLocation,
  lostFoundPostsQueryKey,
  mapFilterChips,
  mapRadiusOptions,
  shareLostFoundPostLive,
  subscribeLostFound,
} from '../data/lostFound.js'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useLiveBackend } from '../lib/env.js'
import { formatArea } from '../utils/areas.js'
import { shareContent } from '../utils/share.js'
import './LostFoundMap.css'
import './Services.css'

const MODE_TAG = {
  lost: { label: 'Lost', className: 'lfm-tag-lost' },
  found: { label: 'Found', className: 'lfm-tag-found' },
  reunited: { label: 'Reunited', className: 'lfm-tag-reunited' },
}

function postIcon(post, selected) {
  const color = post.pinColor || '#ef4444'
  const selectedClass = selected ? ' selected' : ''
  return L.divIcon({
    className: 'svc-leaflet-pin',
    html: `<span class="svc-map-pin lfm-pin${selectedClass}" style="--pin:${color}">
      <img src="${post.photo}" alt="" />
    </span>`,
    iconSize: selected ? [48, 48] : [40, 40],
    iconAnchor: selected ? [24, 24] : [20, 20],
  })
}

function LostFoundMap() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t, tOr, locale } = useLocale()
  const live = useLiveBackend()
  const mockPosts = useSyncExternalStore(
    subscribeLostFound,
    getLostFoundPosts,
    getLostFoundPosts,
  )
  const postsQuery = useQuery({
    queryKey: lostFoundPostsQueryKey({ locale, map: true }),
    queryFn: () => fetchLostFoundPosts({ locale }),
    enabled: live,
  })
  const posts = live ? postsQuery.data || [] : mockPosts

  const [query, setQuery] = useState('')
  const [chips, setChips] = useState(['all'])
  const [radiusKm, setRadiusKm] = useState(5)
  const [selectedId, setSelectedId] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(true)

  const mapNodeRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef(new Map())
  const radiusRef = useRef(null)
  const userRef = useRef(null)
  const carouselRef = useRef(null)

  const results = useMemo(
    () =>
      filterLostFoundMapPosts({
        posts,
        query,
        chips,
        radiusKm,
        includeReunited: false,
      }),
    [posts, query, chips, radiusKm],
  )

  const selected = results.find((p) => p.id === selectedId) || null

  useEffect(() => {
    if (!results.length) {
      setSelectedId(null)
      return
    }
    if (selectedId && !results.some((p) => p.id === selectedId)) {
      setSelectedId(null)
    }
  }, [results, selectedId])

  useEffect(() => {
    if (!mapNodeRef.current || mapRef.current) return undefined

    const map = L.map(mapNodeRef.current, {
      center: lostFoundLocation.center,
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)

    L.control
      .attribution({ prefix: false, position: 'bottomright' })
      .addAttribution('© OpenStreetMap')
      .addTo(map)

    userRef.current = L.circleMarker(lostFoundLocation.center, {
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#0b2545',
      fillOpacity: 1,
    }).addTo(map)

    radiusRef.current = L.circle(lostFoundLocation.center, {
      radius: radiusKm * 1000,
      color: '#0b2545',
      weight: 1.5,
      fillColor: '#0b2545',
      fillOpacity: 0.08,
    }).addTo(map)

    mapRef.current = map
    window.setTimeout(() => map.invalidateSize(), 80)

    return () => {
      map.remove()
      mapRef.current = null
      markersRef.current.clear()
      radiusRef.current = null
      userRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const circle = radiusRef.current
    if (!circle) return
    circle.setRadius(radiusKm * 1000)
  }, [radiusKm])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((marker) => map.removeLayer(marker))
    markersRef.current.clear()

    results.forEach((post) => {
      const marker = L.marker([post.lat, post.lng], {
        icon: postIcon(post, post.id === selectedId),
        riseOnHover: true,
      })
      marker.on('click', () => {
        setSelectedId(post.id)
        setSheetOpen(true)
      })
      marker.addTo(map)
      markersRef.current.set(post.id, marker)
    })

    window.setTimeout(() => map.invalidateSize(), 60)
  }, [results, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedId) return
    const marker = markersRef.current.get(selectedId)
    if (!marker) return
    map.panTo(marker.getLatLng(), { animate: true })
  }, [selectedId])

  useEffect(() => {
    if (!selectedId || !carouselRef.current) return
    const card = carouselRef.current.querySelector(`[data-id="${selectedId}"]`)
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [selectedId])

  function goBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/lost-found')
  }

  function toggleChip(id) {
    setChips((prev) => {
      if (id === 'all') return ['all']
      if (id === 'lost' || id === 'found') {
        const withoutModes = prev.filter((c) => c !== 'all' && c !== 'lost' && c !== 'found')
        if (prev.includes(id)) return withoutModes.length ? withoutModes : ['all']
        return [...withoutModes, id]
      }
      const withoutAll = prev.filter((c) => c !== 'all')
      if (withoutAll.includes(id)) {
        const next = withoutAll.filter((c) => c !== id)
        return next.length ? next : ['all']
      }
      return [...withoutAll, id]
    })
  }

  function locateMe() {
    const map = mapRef.current
    if (!map) return
    map.flyTo(lostFoundLocation.center, 14, { duration: 0.6 })
  }

  async function sharePost(post) {
    const result = await shareContent({ title: `${post.name} · ${MODE_TAG[post.mode]?.label || 'Pet'}`, text: `${post.breed} · ${post.area}`, url: `${window.location.origin}/lost-found/${post.id}` })
    if (live) shareLostFoundPostLive(post.id).catch(() => {})
    if (result.ok && result.method === 'clipboard') showToast(t('common.linkCopied'))
  }

  function selectPost(id) {
    setSelectedId(id)
    setSheetOpen(true)
  }

  const sheetTitle = selected
    ? `${selected.name || selected.breed}`
    : `${results.length} post${results.length === 1 ? '' : 's'} nearby`

  return (
    <div className="lfm-page">
      <div ref={mapNodeRef} className="lfm-map svc-leaflet" aria-label="Lost and found map" />

      <div className="lfm-top">
        <div className="lfm-search-row">
          <button type="button" className="icon-button glass-btn" aria-label="Go back" onClick={goBack}>
            <BackIcon />
          </button>
          <form className="field lfm-search" onSubmit={(event) => event.preventDefault()}>
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Breed, color, area…"
              aria-label="Search lost and found"
            />
          </form>
        </div>

        <div className="lfm-chips" role="listbox" aria-label="Filters">
          {mapFilterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              role="option"
              aria-selected={chips.includes(chip.id)}
              className={`chip${chips.includes(chip.id) ? ' on' : ''}`}
              onClick={() => toggleChip(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="lfm-radius" role="group" aria-label="Search radius">
          {mapRadiusOptions.map((km) => (
            <button
              key={km}
              type="button"
              className={`lfm-radius-btn${radiusKm === km ? ' on' : ''}`}
              onClick={() => setRadiusKm(km)}
            >
              {km} km
            </button>
          ))}
        </div>
      </div>

      <button type="button" className="lfm-locate glass-btn" aria-label="Locate me" onClick={locateMe}>
        <PinIcon />
      </button>

      <Link to="/lost-found/new" className="lfm-fab" aria-label="Post lost or found">
        <PlusIcon />
        <span>Post</span>
      </Link>

      <BottomSheet
        open={sheetOpen}
        variant="dock"
        title={sheetTitle}
        onClose={() => setSelectedId(null)}
        className="lfm-sheet"
      >
        {results.length === 0 ? (
          <div className="lfm-empty">
            <p>No lost or found pets here. Try a wider radius.</p>
          </div>
        ) : selected ? (
          <article className="lfm-detail card">
            <img src={selected.photo} alt="" className="lfm-detail-photo" />
            <div className="lfm-detail-body">
              <div className="lfm-detail-head">
                <h3>{selected.name || selected.breed}</h3>
                <span className={`chip ${MODE_TAG[selected.mode]?.className || ''}`}>
                  {MODE_TAG[selected.mode]?.label}
                </span>
              </div>
              <p className="caption">{selected.breed}</p>
              <p className="caption">
                <PinIcon /> {formatArea(selected.area, locale, tOr)} · {selected.ago} ·{' '}
                {selected.distanceKm} km
              </p>
              <div className="lfm-detail-actions">
                <Link to={`/lost-found/${selected.id}`} className="btn btn-sm btn-primary">
                  View details
                </Link>
                <a
                  className="icon-button lfm-act"
                  href={`tel:${getPostCallPhone(selected)}`}
                  aria-label="Call"
                >
                  <PhoneIcon />
                </a>
                <button
                  type="button"
                  className="icon-button lfm-act"
                  aria-label="Share"
                  onClick={() => sharePost(selected)}
                >
                  <ShareIcon />
                </button>
              </div>
            </div>
          </article>
        ) : (
          <div className="lfm-carousel" ref={carouselRef}>
            {results.map((post) => (
              <button
                key={post.id}
                type="button"
                data-id={post.id}
                className={`lfm-mini card${selectedId === post.id ? ' on' : ''}`}
                onClick={() => selectPost(post.id)}
              >
                <img src={post.photo} alt="" />
                <div>
                  <strong>{post.name || post.breed}</strong>
                  <span className={`chip ${MODE_TAG[post.mode]?.className || ''}`}>
                    {MODE_TAG[post.mode]?.label}
                  </span>
                  <p className="caption">
                    {formatArea(post.area, locale, tOr)} · {post.ago}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {selected ? (
          <button type="button" className="text-link lfm-clear" onClick={() => setSelectedId(null)}>
            Show all nearby
          </button>
        ) : null}
      </BottomSheet>
    </div>
  )
}

export default LostFoundMap
