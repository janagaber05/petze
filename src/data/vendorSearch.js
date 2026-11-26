import { getOrderCustomerName, getVendorOrders } from './vendor.js'
import { getVendorInventory, getVendorMenuProducts } from './vendorMenu.js'

export function searchVendor(storeId, query) {
  const q = String(query || '')
    .trim()
    .toLowerCase()
  if (!q || !storeId) {
    return { orders: [], products: [], inventory: [] }
  }

  const orders = getVendorOrders(storeId)
    .filter((o) => {
      const name = getOrderCustomerName(o).toLowerCase()
      return (
        o.number.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        name.includes(q)
      )
    })
    .slice(0, 6)
    .map((o) => ({
      id: o.id,
      type: 'order',
      title: o.number,
      subtitle: getOrderCustomerName(o),
      to: `/vendor/orders/${o.id}`,
    }))

  const products = getVendorMenuProducts(storeId, { query: q })
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      type: 'product',
      title: p.name,
      subtitle: p.available ? 'Available' : 'Unavailable',
      to: `/vendor/menu/${p.id}`,
    }))

  const inventory = getVendorInventory(storeId, { query: q })
    .slice(0, 6)
    .map((p) => ({
      id: `inv-${p.id}`,
      type: 'inventory',
      title: p.name,
      subtitle: p.stockUnlimited ? '∞' : `${p.stockQty} ${p.unit}`,
      to: `/vendor/inventory`,
    }))

  return { orders, products, inventory }
}
