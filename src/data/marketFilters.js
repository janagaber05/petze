export const defaultMarketFilters = {
  priceMin: '',
  priceMax: '',
  age: 'any',
  gender: 'any',
  area: 'any',
  verifiedOnly: false,
}

export const marketSortOptions = [
  { id: 'newest', label: 'Newest' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'nearest', label: 'Nearest' },
]

export const marketAgeOptions = [
  { id: 'any', label: 'Any' },
  { id: 'baby', label: 'Under 6 mo' },
  { id: 'young', label: '6 mo – 2 yrs' },
  { id: 'adult', label: '2+ yrs' },
]

export const marketGenderOptions = [
  { id: 'any', label: 'Any' },
  { id: 'Male', label: 'Male' },
  { id: 'Female', label: 'Female' },
]

const areaDistanceKm = {
  'Nasr City': 3.2,
  Maadi: 4.1,
  Heliopolis: 6.5,
  Zamalek: 9,
  Dokki: 11,
  'New Cairo': 14,
}

export function listingPrice(pet) {
  const n = Number(String(pet.price).replace(/[^\d]/g, ''))
  return Number.isFinite(n) && /\d/.test(pet.price) ? n : 0
}

function ageMonths(pet) {
  if (pet.ageMonths != null && Number.isFinite(Number(pet.ageMonths))) {
    return Number(pet.ageMonths)
  }
  const part = String(pet.detail || '').split('·')[0]
  const n = parseFloat(part)
  if (!Number.isFinite(n)) return null
  return /year/i.test(part) ? n * 12 : n
}

function genderOf(pet) {
  if (pet.gender === 'Female' || pet.gender === 'Male') return pet.gender
  if (/female/i.test(pet.detail)) return 'Female'
  if (/male/i.test(pet.detail)) return 'Male'
  return null
}

function agoHours(pet) {
  if (pet.postedAtMs != null) {
    return Math.max(0, (Date.now() - Number(pet.postedAtMs)) / 3600000)
  }
  const n = parseFloat(pet.ago)
  if (!Number.isFinite(n)) return 0
  return /d/i.test(pet.ago) ? n * 24 : n
}

export function listingDistance(pet) {
  return areaDistanceKm[pet.place] ?? 20
}

export function countMarketFilters(filters) {
  let n = 0
  if (filters.priceMin !== '' || filters.priceMax !== '') n += 1
  if (filters.age !== 'any') n += 1
  if (filters.gender !== 'any') n += 1
  if (filters.area !== 'any') n += 1
  if (filters.verifiedOnly) n += 1
  return n
}

export function applyMarketFilters(list, filters) {
  const min = filters.priceMin === '' ? null : Number(filters.priceMin)
  const max = filters.priceMax === '' ? null : Number(filters.priceMax)

  return list.filter((pet) => {
    const price = listingPrice(pet)
    if (min !== null && price < min) return false
    if (max !== null && price > max) return false

    if (filters.age !== 'any') {
      const months = ageMonths(pet)
      if (months === null) return false
      if (filters.age === 'baby' && months >= 6) return false
      if (filters.age === 'young' && (months < 6 || months >= 24)) return false
      if (filters.age === 'adult' && months < 24) return false
    }

    if (filters.gender !== 'any' && genderOf(pet) !== filters.gender) return false
    if (filters.area !== 'any' && pet.place !== filters.area) return false
    if (filters.verifiedOnly && !pet.verified) return false
    return true
  })
}

export function sortMarketListings(list, sort) {
  const copy = [...list]
  if (sort === 'price-asc') return copy.sort((a, b) => listingPrice(a) - listingPrice(b))
  if (sort === 'price-desc') return copy.sort((a, b) => listingPrice(b) - listingPrice(a))
  if (sort === 'nearest') return copy.sort((a, b) => listingDistance(a) - listingDistance(b))
  return copy.sort((a, b) => agoHours(a) - agoHours(b))
}
