import { getAdminUsers } from './adminUsers.js'
import { getVendorSettings } from './vendor.js'
import { getMyOrder, getMyOrders } from './myOrders.js'
import { getProvider } from './providerProfiles.js'

const STORE_IDS = ['paws-kitchen', 'pet-mart', 'nile-pharmacy', 'nilegold-kennel']
const PROVIDER_IDS = ['vet-hana', 'vet-ahmed', 'groom-fluff', 'board-cozy', 'shelter-hope']

export function searchAdmin(query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return []
  const results = []

  getAdminUsers({ query: q, pageSize: 8 }).rows.forEach((u) => {
    results.push({
      id: `user-${u.id}`,
      type: 'user',
      title: u.name,
      meta: u.phone,
      to: `/admin/users?id=${u.id}`,
    })
  })

  STORE_IDS.forEach((id) => {
    const s = getVendorSettings(id)
    if (!s) return
    if (
      s.name.toLowerCase().includes(q) ||
      id.includes(q) ||
      (s.area || '').toLowerCase().includes(q)
    ) {
      results.push({
        id: `store-${id}`,
        type: 'store',
        title: s.name,
        meta: s.category || id,
        to: `/admin/vendors?id=${id}`,
      })
    }
  })

  PROVIDER_IDS.forEach((id) => {
    const p = getProvider(id)
    if (!p) return
    const name = p.name || p.title || id
    if (name.toLowerCase().includes(q) || id.includes(q)) {
      results.push({
        id: `prov-${id}`,
        type: 'provider',
        title: name,
        meta: p.category || p.type || 'provider',
        to: `/admin/providers?id=${id}`,
      })
    }
  })

  const byId = getMyOrder(q) || getMyOrder(q.replace(/^#/, ''))
  if (byId) {
    results.push({
      id: `order-${byId.id}`,
      type: 'order',
      title: String(byId.number || byId.id).replace(/^#/, ''),
      meta: byId.storeName,
      to: `/admin/orders?id=${byId.id}`,
    })
  } else {
    getMyOrders()
      .filter((o) => String(o.number || o.id).toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((o) => {
        results.push({
          id: `order-${o.id}`,
          type: 'order',
          title: String(o.number || o.id).replace(/^#/, ''),
          meta: o.storeName,
          to: `/admin/orders?id=${o.id}`,
        })
      })
  }

  return results.slice(0, 20)
}
