import { DEMO_STORAGE_KEYS, cloneDemo, loadDemo, registerDemoReload, saveDemo } from './demoPersist.js'
import { storeDetails } from './stores.js'
import {
  emitVendorChange,
  getVendorRevision,
  notifyVendor,
  registerVendorLowStockProvider,
  subscribeVendor,
} from './vendor.js'
import {
  ensurePharmacyCatalogSeeded,
  getNearestProductExpiry,
  getPharmacyMedication,
  getProductStockTotal,
} from './vendorPharmacy.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as VendorService from '../services/vendor.service.js'

ensurePharmacyCatalogSeeded()

export { subscribeVendor, getVendorRevision }

export const vendorMenuQueryKey = (storeId) => ['vendor-menu', storeId]
export const vendorCategoriesQueryKey = (storeId) => ['vendor-categories', storeId]

export async function fetchVendorMenu(storeId) {
  if (!useLiveBackend()) {
    return {
      categories: getVendorMenuCategories(storeId),
      products: getVendorMenuProducts(storeId),
    }
  }
  const [categories, products] = await Promise.all([
    VendorService.listCategories(storeId),
    VendorService.listProducts(storeId),
  ])
  const withCat = products.map((p) => ({
    ...p,
    categories: p.categoryId ? [p.categoryId] : [],
    salePrice: p.oldPrice && p.oldPrice > p.price ? p.price : null,
    customerPrice: p.price,
    photos: p.images || (p.image ? [p.image] : []),
    history: [],
    unit: 'portions',
    sku: (p.slug || p.id || '').toUpperCase(),
    prepMin: 15,
    optionType: 'kitchen',
    cost: null,
    petType: 'both',
    lifeStage: 'adult',
    allergens: [],
    calories: null,
    ingredients: '',
  }))
  const cats = categories.map((c) => ({
    ...c,
    count: withCat.filter((p) => p.categoryId === c.id || p.categories?.includes(c.id)).length,
  }))
  queryClient.setQueryData(vendorCategoriesQueryKey(storeId), cats)
  queryClient.setQueryData(vendorMenuQueryKey(storeId), withCat)
  return { categories: cats, products: withCat }
}

const MENU_STORE_IDS = ['paws-kitchen', 'pet-mart']

const metaByProduct = new Map()
let nextProductSeq = 9000

function persistMenu() {
  const storeSections = {}
  MENU_STORE_IDS.forEach((id) => {
    const store = storeDetails[id]
    if (store?.sections) storeSections[id] = cloneDemo(store.sections)
  })
  saveDemo(DEMO_STORAGE_KEYS.vendorMenu, {
    nextProductSeq,
    meta: Object.fromEntries(metaByProduct),
    storeSections,
  })
}

function bumpMenu() {
  persistMenu()
  notifyVendor()
}

function storeOf(storeId) {
  return storeDetails[storeId] || null
}

const SEEDED_STOCK = {
  'pk-salmon-cat': { qty: 4, unit: 'portions', low: 8 },
  'pk-liver-bites': { qty: 6, unit: 'packs', low: 10 },
  'pk-lamb-mix': { qty: 0, unit: 'portions', low: 5 },
  'pk-turkey-lite': { qty: 18, unit: 'portions', low: 10 },
  'pk-chicken-bowl': { qty: 42, unit: 'portions', low: 12 },
  'pk-beef-stew': { qty: 28, unit: 'packs', low: 10 },
  'pk-chicken-pate': { qty: 15, unit: 'portions', low: 8 },
  'pk-tuna-flakes': { qty: 9, unit: 'portions', low: 10 },
  'pk-cheese-crisp': { qty: 22, unit: 'packs', low: 8 },
  'pk-week-dog': { qty: 7, unit: 'packs', low: 5 },
  'pk-week-cat': { qty: 5, unit: 'packs', low: 5 },
  'pm-kong': { qty: 3, unit: 'pcs', low: 6 },
}

function ensureMeta(productId, seed = {}) {
  if (!metaByProduct.has(productId)) {
    const seeded = SEEDED_STOCK[productId]
    metaByProduct.set(productId, {
      descriptionAr: '',
      cost: null,
      photos: [],
      optionGroups: [],
      petType: 'both',
      lifeStage: 'adult',
      allergens: [],
      calories: null,
      stockUnlimited: !seeded,
      stockQty: seeded?.qty ?? 50,
      lowStockAt: seeded?.low ?? 10,
      unit: seeded?.unit || 'portions',
      sku: productId.toUpperCase().replace(/[^A-Z0-9]+/g, '-'),
      lastRestocked: Date.now() - 3 * 86400000,
      history: seeded
        ? [
            {
              id: `h-${productId}-1`,
              type: 'restocked',
              qty: Math.max(seeded.qty, 20),
              note: 'Opening stock',
              at: Date.now() - 10 * 86400000,
            },
            {
              id: `h-${productId}-2`,
              type: 'sold',
              qty: -Math.max(2, 20 - seeded.qty),
              note: '',
              at: Date.now() - 2 * 86400000,
            },
          ]
        : [],
      prepMin: 15,
      draft: false,
      ...seed,
    })
  }
  return metaByProduct.get(productId)
}

function forEachProductInstance(storeId, productId, fn) {
  const store = storeOf(storeId)
  if (!store) return
  store.sections.forEach((section) => {
    section.items.forEach((item, index) => {
      if (item.id === productId) fn(item, section, index)
    })
  })
}

function cloneItem(item) {
  return {
    ...item,
    tags: [...(item.tags || [])],
    petSizes: item.petSizes ? [...item.petSizes] : undefined,
    proteins: item.proteins ? [...item.proteins] : undefined,
    portions: item.portions ? item.portions.map((p) => ({ ...p })) : undefined,
    weights: item.weights ? item.weights.map((w) => ({ ...w })) : undefined,
  }
}

function seedMetaFromItem(item) {
  const photos = item.images?.length ? [...item.images] : item.image ? [item.image] : []
  const optionGroups = []
  if (item.petSizes?.length) {
    optionGroups.push({
      id: 'size',
      name: 'Size',
      nameAr: 'الحجم',
      required: true,
      max: 1,
      options: item.petSizes.map((label, i) => ({
        id: `size-${i}`,
        label,
        labelAr: label,
        priceDelta: i === 0 ? 0 : i * 20,
      })),
    })
  }
  if (item.proteins?.length) {
    optionGroups.push({
      id: 'protein',
      name: 'Protein',
      nameAr: 'البروتين',
      required: true,
      max: 1,
      options: item.proteins.map((label, i) => ({
        id: `protein-${i}`,
        label,
        labelAr: label,
        priceDelta: 0,
      })),
    })
  }
  if (item.portions?.length && !item.petSizes?.length) {
    optionGroups.push({
      id: 'portion',
      name: 'Portion',
      nameAr: 'الحصة',
      required: true,
      max: 1,
      options: item.portions.map((p) => ({
        id: p.id,
        label: p.label,
        labelAr: p.label,
        priceDelta: p.priceDelta || 0,
      })),
    })
  }
  if (item.weights?.length) {
    optionGroups.push({
      id: 'weight',
      name: 'Weight',
      nameAr: 'الوزن',
      required: true,
      max: 1,
      options: item.weights.map((w) => ({
        id: w.id,
        label: w.label,
        labelAr: w.label,
        priceDelta: w.priceDelta || 0,
      })),
    })
  }

  let petType = 'both'
  const name = `${item.name || ''} ${item.description || ''}`.toLowerCase()
  if (/\bcat|kitty|kitten\b/.test(name)) petType = 'cat'
  else if (/\bdog|puppy\b/.test(name)) petType = 'dog'

  const seeded = SEEDED_STOCK[item.id]
  const meta = ensureMeta(item.id, {
    descriptionAr: item.descriptionAr || '',
    photos,
    optionGroups,
    petType,
    allergens: item.allergens || [],
    calories: item.calories ?? null,
    prepMin: item.prepMin ?? 15,
    draft: Boolean(item.draft),
    cost: item.cost ?? null,
  })
  if (seeded && meta.history?.length === 0) {
    meta.stockUnlimited = false
    meta.stockQty = seeded.qty
    meta.lowStockAt = seeded.low
    meta.unit = seeded.unit
  }
  if (item.soldOut && !meta.stockUnlimited && meta.stockQty > 0) {
    /* keep qty; soldOut is availability */
  }
  return meta
}


function applyMenuStored(menuStored) {
  if (!menuStored || typeof menuStored !== 'object') return
  if (typeof menuStored.nextProductSeq === 'number') nextProductSeq = menuStored.nextProductSeq
  if (menuStored.meta && typeof menuStored.meta === 'object') {
    metaByProduct.clear()
    Object.entries(menuStored.meta).forEach(([id, meta]) => {
      metaByProduct.set(id, meta)
    })
  }
  if (menuStored.storeSections && typeof menuStored.storeSections === 'object') {
    Object.entries(menuStored.storeSections).forEach(([id, sections]) => {
      if (storeDetails[id] && Array.isArray(sections)) {
        storeDetails[id].sections = cloneDemo(sections)
      }
    })
  }
}

applyMenuStored(loadDemo(DEMO_STORAGE_KEYS.vendorMenu, null))

registerDemoReload(DEMO_STORAGE_KEYS.vendorMenu, (data) => {
  applyMenuStored(data)
  emitVendorChange()
})

export function getVendorMenuCategories(storeId) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(vendorCategoriesQueryKey(storeId)) || []
  }
  const store = storeOf(storeId)
  if (!store) return []
  return (store.tabs || [])
    .filter((tab) => tab.id !== 'popular')
    .map((tab) => {
      const section = store.sections.find((s) => s.id === tab.id)
      return {
        id: tab.id,
        label: tab.label,
        labelAr: tab.labelAr || tab.label,
        count: section?.items?.length || 0,
      }
    })
}

export function getVendorMenuProducts(storeId, { query = '', category = 'all', availability = 'all' } = {}) {
  if (useLiveBackend()) {
    let filtered = [...(queryClient.getQueryData(vendorMenuQueryKey(storeId)) || [])]
    if (category && category !== 'all') {
      filtered = filtered.filter((p) => p.categories?.includes(category) || p.categoryId === category)
    }
    if (availability === 'available') filtered = filtered.filter((p) => p.available)
    if (availability === 'unavailable') filtered = filtered.filter((p) => !p.available)
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.nameAr || '').includes(q) ||
          String(p.id).toLowerCase().includes(q),
      )
    }
    return filtered
  }
  const store = storeOf(storeId)
  if (!store) return []
  const seen = new Set()
  const list = []

  for (const section of store.sections) {
    if (section.id === 'popular') continue
    for (const item of section.items) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      const meta = seedMetaFromItem(item)
      const categories = store.sections
        .filter((s) => s.id !== 'popular' && s.items.some((i) => i.id === item.id))
        .map((s) => s.id)

      const regularPrice = item.oldPrice && item.oldPrice > item.price ? item.oldPrice : item.price
      const salePrice = item.oldPrice && item.oldPrice > item.price ? item.price : null

      const pharm = storeId === 'nile-pharmacy' ? getPharmacyMedication(item.id) : null
      const pharmStock = pharm ? getProductStockTotal(item.id) : null
      const rawImage = meta.photos[0] || item.image || ''
      const image =
        pharm && /\/photos\/food/.test(rawImage) ? '' : rawImage || (pharm ? '' : rawImage)

      list.push({
        id: item.id,
        name: item.name,
        nameAr: item.nameAr || '',
        description: item.description || '',
        descriptionAr: meta.descriptionAr || '',
        image,
        photos: image ? (meta.photos.length ? meta.photos : [image]) : [],
        categoryId: categories[0] || section.id,
        categories,
        price: regularPrice,
        salePrice,
        customerPrice: item.price,
        oldPrice: item.oldPrice || null,
        available: !item.soldOut && !meta.draft,
        soldOut: Boolean(item.soldOut),
        bestseller: (item.tags || []).includes('Bestseller'),
        tags: [...(item.tags || [])],
        draft: meta.draft,
        cost: meta.cost,
        optionGroups: meta.optionGroups,
        petType: meta.petType,
        lifeStage: meta.lifeStage,
        allergens: meta.allergens,
        ingredients: item.ingredients || '',
        calories: meta.calories,
        stockUnlimited: pharm ? false : meta.stockUnlimited,
        stockQty: pharm ? pharmStock : meta.stockQty,
        nearestExpiry: pharm ? getNearestProductExpiry(item.id) : null,
        dosageForm: pharm?.dosageForm || item.dosageForm || '',
        lowStockAt: meta.lowStockAt,
        unit: pharm ? 'units' : meta.unit || 'portions',
        sku: meta.sku || item.id.toUpperCase(),
        lastRestocked: meta.lastRestocked || null,
        history: meta.history || [],
        prepMin: meta.prepMin,
        optionType: item.optionType || 'kitchen',
      })
    }
  }

  let filtered = list
  if (category && category !== 'all') {
    filtered = filtered.filter((p) => p.categories.includes(category) || p.categoryId === category)
  }
  if (availability === 'available') filtered = filtered.filter((p) => p.available)
  if (availability === 'unavailable') filtered = filtered.filter((p) => !p.available)
  if (query.trim()) {
    const q = query.trim().toLowerCase()
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.nameAr || '').includes(q) ||
        p.id.toLowerCase().includes(q),
    )
  }
  return filtered
}

export function getVendorMenuProduct(storeId, productId) {
  return getVendorMenuProducts(storeId).find((p) => p.id === productId) || null
}

export function getVendorMenuProductCount(storeId) {
  return getVendorMenuProducts(storeId).length
}

export function setVendorProductAvailable(storeId, productId, available) {
  if (useLiveBackend()) {
    return VendorService.setProductAvailable(storeId, productId, available).then(async () => {
      await fetchVendorMenu(storeId)
      notifyVendor()
      return true
    })
  }
  forEachProductInstance(storeId, productId, (item) => {
    item.soldOut = !available
  })
  const meta = ensureMeta(productId)
  if (available) meta.draft = false
  bumpMenu()
}

export function setVendorProductsAvailable(storeId, productIds, available) {
  productIds.forEach((id) => setVendorProductAvailable(storeId, id, available))
}

export function setVendorProductBestseller(storeId, productId, on) {
  forEachProductInstance(storeId, productId, (item) => {
    const tags = new Set(item.tags || [])
    if (on) tags.add('Bestseller')
    else tags.delete('Bestseller')
    item.tags = [...tags]
  })
  bumpMenu()
}

export function moveVendorProductsCategory(storeId, productIds, categoryId) {
  const store = storeOf(storeId)
  if (!store) return
  const target = store.sections.find((s) => s.id === categoryId)
  if (!target) return

  productIds.forEach((productId) => {
    let sample = null
    store.sections.forEach((section) => {
      if (section.id === 'popular') return
      const idx = section.items.findIndex((i) => i.id === productId)
      if (idx >= 0) {
        sample = cloneItem(section.items[idx])
        section.items.splice(idx, 1)
      }
    })
    if (!sample) return
    if (!target.items.some((i) => i.id === productId)) {
      target.items.push(sample)
    }
    const popular = store.sections.find((s) => s.id === 'popular')
    if (popular) {
      const pIdx = popular.items.findIndex((i) => i.id === productId)
      if (sample.tags?.includes('Bestseller')) {
        if (pIdx < 0) popular.items.unshift(cloneItem(sample))
        else popular.items[pIdx] = { ...popular.items[pIdx], ...sample }
      }
    }
  })
  bumpMenu()
}

export function deleteVendorProducts(storeId, productIds) {
  const store = storeOf(storeId)
  if (!store) return
  const set = new Set(productIds)
  store.sections.forEach((section) => {
    section.items = section.items.filter((i) => !set.has(i.id))
  })
  productIds.forEach((id) => metaByProduct.delete(id))
  bumpMenu()
}

export function duplicateVendorProduct(storeId, productId) {
  const source = getVendorMenuProduct(storeId, productId)
  if (!source) return null
  nextProductSeq += 1
  const newId = `vp-${nextProductSeq}`
  const store = storeOf(storeId)
  const meta = ensureMeta(productId)
  ensureMeta(newId, {
    descriptionAr: meta.descriptionAr,
    cost: meta.cost,
    photos: [...meta.photos],
    optionGroups: JSON.parse(JSON.stringify(meta.optionGroups || [])),
    petType: meta.petType,
    lifeStage: meta.lifeStage,
    allergens: [...(meta.allergens || [])],
    calories: meta.calories,
    stockUnlimited: meta.stockUnlimited,
    stockQty: meta.stockQty,
    lowStockAt: meta.lowStockAt,
    prepMin: meta.prepMin,
    draft: true,
  })

  const base = {
    id: newId,
    name: `${source.name} (copy)`,
    nameAr: source.nameAr ? `${source.nameAr} (نسخة)` : '',
    description: source.description,
    price: source.customerPrice,
    oldPrice: source.oldPrice || undefined,
    image: source.image,
    tags: source.tags.filter((t) => t !== 'Bestseller'),
    soldOut: false,
    optionType: source.optionType,
    ingredients: source.ingredients,
  }

  const cats = source.categories?.length ? source.categories : [source.categoryId]
  cats.forEach((catId) => {
    const section = store.sections.find((s) => s.id === catId)
    if (section) section.items.push(cloneItem(base))
  })
  bumpMenu()
  return newId
}

export function reorderVendorCategories(storeId, orderedIds) {
  const store = storeOf(storeId)
  if (!store) return
  const popularTab = store.tabs.find((t) => t.id === 'popular')
  const popularSection = store.sections.find((s) => s.id === 'popular')
  const tabMap = Object.fromEntries(store.tabs.map((t) => [t.id, t]))
  const sectionMap = Object.fromEntries(store.sections.map((s) => [s.id, s]))

  store.tabs = [
    ...(popularTab ? [popularTab] : []),
    ...orderedIds.map((id) => tabMap[id]).filter(Boolean),
  ]
  store.sections = [
    ...(popularSection ? [popularSection] : []),
    ...orderedIds.map((id) => sectionMap[id]).filter(Boolean),
  ]
  bumpMenu()
}

export function addVendorCategory(storeId, { id, label, labelAr }) {
  if (useLiveBackend()) {
    return VendorService.createCategory(storeId, { slug: id, label, labelAr }).then(async (row) => {
      await fetchVendorMenu(storeId)
      notifyVendor()
      return row
    })
  }
  const store = storeOf(storeId)
  if (!store) return null
  const safeId =
    id ||
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') ||
    `cat-${Date.now()}`
  if (store.tabs.some((t) => t.id === safeId)) return null
  store.tabs.push({ id: safeId, label, labelAr: labelAr || label })
  store.sections.push({ id: safeId, title: label, layout: 'rows', items: [] })
  bumpMenu()
  return safeId
}

function applyOptionGroupsToStoreItem(item, groups) {
  const size = groups.find((g) => /size/i.test(g.name) || g.id === 'size')
  const protein = groups.find((g) => /protein/i.test(g.name) || g.id === 'protein')
  const portion = groups.find((g) => /portion|pack/i.test(g.name) || g.id === 'portion')
  const weight = groups.find((g) => /weight/i.test(g.name) || g.id === 'weight')

  if (size) {
    item.petSizes = size.options.map((o) => o.label)
  }
  if (protein) {
    item.proteins = protein.options.map((o) => o.label)
  }
  if (portion) {
    item.portions = portion.options.map((o) => ({
      id: o.id,
      label: o.label,
      priceDelta: Number(o.priceDelta) || 0,
    }))
  }
  if (weight) {
    item.weights = weight.options.map((o) => ({
      id: o.id,
      label: o.label,
      priceDelta: Number(o.priceDelta) || 0,
    }))
  }
}

export function saveVendorProduct(storeId, productId, draft, { publish = true } = {}) {
  if (useLiveBackend()) {
    return VendorService.saveProduct(storeId, productId, draft, { publish }).then(async (row) => {
      await fetchVendorMenu(storeId)
      notifyVendor()
      return row
    })
  }
  const store = storeOf(storeId)
  if (!store) return null

  const isNew = !productId || productId === 'new'
  let id = productId
  if (isNew) {
    nextProductSeq += 1
    id = `vp-${nextProductSeq}`
  }

  const price = Number(draft.price) || 0
  const sale = draft.salePrice === '' || draft.salePrice == null ? null : Number(draft.salePrice)
  const customerPrice = sale != null && sale > 0 && sale < price ? sale : price
  const oldPrice = sale != null && sale > 0 && sale < price ? price : undefined
  const photos = (draft.photos || []).filter(Boolean).slice(0, 5)
  const cover = photos[0] || '/photos/food.jpg'
  const tags = new Set(draft.tags || [])
  if (draft.bestseller) tags.add('Bestseller')
  else tags.delete('Bestseller')

  const meta = ensureMeta(id, {})
  Object.assign(meta, {
    descriptionAr: draft.descriptionAr || '',
    cost: draft.cost === '' || draft.cost == null ? null : Number(draft.cost),
    photos,
    optionGroups: draft.optionGroups || [],
    petType: draft.petType || 'both',
    lifeStage: draft.lifeStage || 'adult',
    allergens: draft.allergens || [],
    calories: draft.calories === '' || draft.calories == null ? null : Number(draft.calories),
    stockUnlimited: Boolean(draft.stockUnlimited),
    stockQty: Number(draft.stockQty) || 0,
    lowStockAt: Number(draft.lowStockAt) || 0,
    prepMin: Number(draft.prepMin) || 15,
    draft: !publish,
  })

  const payload = {
    id,
    name: draft.name || 'Untitled',
    nameAr: draft.nameAr || '',
    description: draft.description || '',
    descriptionAr: draft.descriptionAr || '',
    price: customerPrice,
    oldPrice,
    image: cover,
    images: photos,
    tags: [...tags],
    soldOut: !draft.available || !publish,
    optionType: draft.optionType || 'kitchen',
    ingredients: draft.ingredients || '',
    calories: meta.calories,
    prepMin: meta.prepMin,
    cost: meta.cost,
    draft: !publish,
  }

  applyOptionGroupsToStoreItem(payload, meta.optionGroups)

  const categoryId = draft.categoryId
  const target = store.sections.find((s) => s.id === categoryId) || store.sections.find((s) => s.id !== 'popular')

  if (isNew) {
    if (target) target.items.unshift(cloneItem(payload))
  } else {
    let found = false
    forEachProductInstance(storeId, id, (item, section) => {
      found = true
      Object.assign(item, cloneItem(payload))
      if (section.id !== 'popular' && section.id !== categoryId && target) {
        // move handled below
      }
    })
    if (!found && target) target.items.unshift(cloneItem(payload))

    // Ensure product lives in selected category only (non-popular)
    store.sections.forEach((section) => {
      if (section.id === 'popular') return
      const idx = section.items.findIndex((i) => i.id === id)
      if (section.id === categoryId) {
        if (idx < 0) section.items.unshift(cloneItem(payload))
        else section.items[idx] = { ...section.items[idx], ...cloneItem(payload) }
      } else if (idx >= 0) {
        section.items.splice(idx, 1)
      }
    })
  }

  const popular = store.sections.find((s) => s.id === 'popular')
  if (popular) {
    const pIdx = popular.items.findIndex((i) => i.id === id)
    if (draft.bestseller && publish) {
      if (pIdx < 0) popular.items.unshift(cloneItem(payload))
      else popular.items[pIdx] = { ...popular.items[pIdx], ...cloneItem(payload) }
    } else if (pIdx >= 0 && !draft.bestseller) {
      popular.items.splice(pIdx, 1)
    }
  }

  bumpMenu()
  return id
}

function parseCsvLine(line) {
  const cells = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === ',' && !inQuotes) {
      cells.push(cur.trim())
      cur = ''
      continue
    }
    cur += ch
  }
  cells.push(cur.trim())
  return cells
}

export function getVendorMenuCsvTemplate() {
  return 'name,category,price,stock\nChicken bowl,Bowls,180,40\nDental chew,Treats,95,25\n'
}

/**
 * Parse CSV (name, category, price, stock) and create products.
 * Returns { imported, skipped }.
 */
export function importVendorProductsFromCsv(storeId, text) {
  const raw = String(text || '').replace(/^\uFEFF/, '')
  const lines = raw.split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { imported: 0, skipped: 0, error: 'empty' }

  const headerCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase())
  const hasHeader =
    headerCells.includes('name') ||
    headerCells.includes('price') ||
    headerCells.includes('category')
  const rows = hasHeader ? lines.slice(1) : lines
  if (!rows.length) return { imported: 0, skipped: 0, error: 'empty' }

  const cats = getVendorMenuCategories(storeId)
  const idxName = Math.max(0, headerCells.indexOf('name'))
  const idxCat = headerCells.indexOf('category')
  const idxPrice = headerCells.indexOf('price')
  const idxStock = headerCells.indexOf('stock')

  let imported = 0
  let skipped = 0

  rows.forEach((line) => {
    const cells = parseCsvLine(line)
    if (!cells.some((c) => c)) {
      skipped += 1
      return
    }
    const name = cells[idxName] || ''
    const priceRaw = idxPrice >= 0 ? cells[idxPrice] : cells[2]
    const price = Number(String(priceRaw || '').replace(/[^\d.]/g, ''))
    if (!name.trim() || !(price > 0)) {
      skipped += 1
      return
    }
    const catLabel = (idxCat >= 0 ? cells[idxCat] : cells[1] || '').trim().toLowerCase()
    const cat =
      cats.find(
        (c) =>
          c.label?.toLowerCase() === catLabel ||
          c.labelAr?.toLowerCase() === catLabel ||
          c.id?.toLowerCase() === catLabel,
      ) || cats[0]
    const stockRaw = idxStock >= 0 ? cells[idxStock] : cells[3]
    const stockQty = Number(String(stockRaw || '').replace(/[^\d]/g, ''))
    const draft = {
      ...emptyVendorProductDraft(storeId),
      name: name.trim(),
      categoryId: cat?.id || '',
      price,
      stockUnlimited: !(stockQty > 0),
      stockQty: stockQty > 0 ? stockQty : 50,
      available: true,
    }
    const id = saveVendorProduct(storeId, null, draft, { publish: true })
    if (id) imported += 1
    else skipped += 1
  })

  return { imported, skipped }
}

export function emptyVendorProductDraft(storeId) {
  const cats = getVendorMenuCategories(storeId)
  return {
    name: '',
    nameAr: '',
    description: '',
    descriptionAr: '',
    categoryId: cats[0]?.id || '',
    price: '',
    salePrice: '',
    cost: '',
    photos: [],
    optionGroups: [],
    petType: 'both',
    lifeStage: 'adult',
    ingredients: '',
    allergens: [],
    calories: '',
    stockUnlimited: true,
    stockQty: 50,
    lowStockAt: 10,
    prepMin: 15,
    bestseller: false,
    available: true,
    optionType: storeOf(storeId)?.kind === 'store' ? 'store' : 'kitchen',
    tags: [],
  }
}

export function productToDraft(product) {
  if (!product) return null
  return {
    name: product.name || '',
    nameAr: product.nameAr || '',
    description: product.description || '',
    descriptionAr: product.descriptionAr || '',
    categoryId: product.categoryId || '',
    price: product.price ?? '',
    salePrice: product.salePrice ?? '',
    cost: product.cost ?? '',
    photos: product.photos?.length ? [...product.photos] : product.image ? [product.image] : [],
    optionGroups: JSON.parse(JSON.stringify(product.optionGroups || [])),
    petType: product.petType || 'both',
    lifeStage: product.lifeStage || 'adult',
    ingredients: product.ingredients || '',
    allergens: [...(product.allergens || [])],
    calories: product.calories ?? '',
    stockUnlimited: product.stockUnlimited !== false,
    stockQty: product.stockQty ?? 50,
    lowStockAt: product.lowStockAt ?? 10,
    prepMin: product.prepMin ?? 15,
    bestseller: Boolean(product.bestseller),
    available: Boolean(product.available),
    optionType: product.optionType || 'kitchen',
    tags: [...(product.tags || [])],
  }
}

function stockStatus(product) {
  if (product.stockUnlimited) return product.available ? 'in' : 'out'
  if (!product.available || product.stockQty <= 0 || product.soldOut) return 'out'
  if (product.stockQty <= product.lowStockAt) return 'low'
  return 'in'
}

export function getVendorInventory(storeId, { query = '', category = 'all', stock = 'all' } = {}) {
  let list = getVendorMenuProducts(storeId).map((p) => ({
    ...p,
    stockStatus: stockStatus(p),
  }))
  if (category && category !== 'all') {
    list = list.filter((p) => p.categoryId === category || p.categories.includes(category))
  }
  if (stock === 'in') list = list.filter((p) => p.stockStatus === 'in')
  if (stock === 'low') list = list.filter((p) => p.stockStatus === 'low')
  if (stock === 'out') list = list.filter((p) => p.stockStatus === 'out')
  if (query.trim()) {
    const q = query.trim().toLowerCase()
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.nameAr || '').includes(q) ||
        (p.sku || '').toLowerCase().includes(q),
    )
  }
  return list
}

export function getVendorInventorySummary(storeId) {
  const list = getVendorInventory(storeId)
  return {
    total: list.length,
    inStock: list.filter((p) => p.stockStatus === 'in').length,
    lowStock: list.filter((p) => p.stockStatus === 'low').length,
    outOfStock: list.filter((p) => p.stockStatus === 'out').length,
  }
}

export function getVendorLowStockLive(storeId) {
  return getVendorInventory(storeId, { stock: 'low' }).map((p) => ({
    id: p.id,
    storeId,
    dosageForm: p.dosageForm || '',
    name: p.name,
    nameAr: p.nameAr,
    left: p.stockQty,
    unit: p.unit,
    image: p.image,
  }))
}

function pushHistory(meta, entry) {
  meta.history = [{ id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...entry }, ...(meta.history || [])]
}

export function setVendorStockQty(storeId, productId, qty, { type = 'manual', note = '' } = {}) {
  if (useLiveBackend()) {
    return VendorService.setProductStock(storeId, productId, qty).then(async (row) => {
      await fetchVendorMenu(storeId)
      notifyVendor()
      return row?.stockQty ?? (Number(qty) || 0)
    })
  }
  const product = getVendorMenuProduct(storeId, productId)
  if (!product || product.stockUnlimited) return null
  const meta = ensureMeta(productId)
  const next = Math.max(0, Number(qty) || 0)
  const delta = next - (meta.stockQty || 0)
  meta.stockQty = next
  pushHistory(meta, { type, qty: delta, note, at: Date.now() })
  if (next <= 0) {
    forEachProductInstance(storeId, productId, (item) => {
      item.soldOut = true
    })
  }
  bumpMenu()
  return meta.stockQty
}

export function restockVendorProduct(storeId, productId, { qty, note = '', date } = {}) {
  if (useLiveBackend()) {
    const product = getVendorMenuProduct(storeId, productId)
    const add = Math.max(0, Number(qty) || 0)
    const next = (product?.stockQty || 0) + add
    return setVendorStockQty(storeId, productId, next, { type: 'restocked', note })
  }
  const product = getVendorMenuProduct(storeId, productId)
  if (!product || product.stockUnlimited) return null
  const add = Math.max(0, Number(qty) || 0)
  if (!add) return null
  const meta = ensureMeta(productId)
  meta.stockQty = (meta.stockQty || 0) + add
  meta.lastRestocked = date ? new Date(date).getTime() : Date.now()
  pushHistory(meta, {
    type: 'restocked',
    qty: add,
    note,
    at: meta.lastRestocked,
  })
  forEachProductInstance(storeId, productId, (item) => {
    item.soldOut = false
  })
  meta.draft = false
  bumpMenu()
  return meta.stockQty
}

export function setVendorStockThreshold(storeId, productId, threshold) {
  const meta = ensureMeta(productId)
  meta.lowStockAt = Math.max(0, Number(threshold) || 0)
  bumpMenu()
  return meta.lowStockAt
}

export function bulkRestockVendorProducts(storeId, productIds, qty, note = '') {
  productIds.forEach((id) => restockVendorProduct(storeId, id, { qty, note }))
}

export function bulkSetVendorThreshold(storeId, productIds, threshold) {
  productIds.forEach((id) => setVendorStockThreshold(storeId, id, threshold))
}

export function getVendorStockHistory(storeId, productId) {
  const product = getVendorMenuProduct(storeId, productId)
  if (!product) return []
  return [...(product.history || [])].sort((a, b) => b.at - a.at)
}

registerVendorLowStockProvider(getVendorLowStockLive)
