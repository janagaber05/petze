import { useLiveBackend } from '../lib/env.js'
import * as CartService from '../services/cart.service.js'

const STORAGE_KEY = 'petze.storeCart'
const listeners = new Set()

export async function previewCartPromo(code, { storeId, subtotal } = {}) {
  if (!useLiveBackend()) return null
  return CartService.previewPromo(code, { storeId, subtotalEgp: subtotal })
}

export async function syncLiveCart(uiCart) {
  if (!useLiveBackend()) return uiCart
  return CartService.syncCart(uiCart)
}

function readCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { storeId: null, items: [], promoCode: null }
    const parsed = JSON.parse(raw)
    return {
      storeId: parsed?.storeId || null,
      items: Array.isArray(parsed?.items) ? parsed.items : [],
      promoCode: parsed?.promoCode || null,
    }
  } catch {
    return { storeId: null, items: [], promoCode: null }
  }
}

let cart = readCart()

function writeCart(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore quota errors
  }
}

export function getStoreCart() {
  return cart
}

export function setStoreCart(next) {
  cart = typeof next === 'function' ? next(cart) : next
  writeCart(cart)
  listeners.forEach((listener) => listener(cart))
  return cart
}

export function subscribeStoreCart(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function clearStoreCart() {
  return setStoreCart({ storeId: null, items: [], promoCode: null })
}

export function setCartPromo(promoCode) {
  return setStoreCart((prev) => ({ ...prev, promoCode }))
}

export function updateCartLineQty(key, qty) {
  return setStoreCart((prev) => {
    const items = prev.items
      .map((line) => (line.key === key ? { ...line, qty } : line))
      .filter((line) => line.qty > 0)
    return {
      ...prev,
      storeId: items.length ? prev.storeId : null,
      items,
      promoCode: items.length ? prev.promoCode : null,
    }
  })
}

export function removeCartLine(key) {
  return setStoreCart((prev) => {
    const items = prev.items.filter((line) => line.key !== key)
    return {
      ...prev,
      storeId: items.length ? prev.storeId : null,
      items,
      promoCode: items.length ? prev.promoCode : null,
    }
  })
}

export function cartTotals(cartState) {
  const itemCount = cartState.items.reduce((sum, line) => sum + line.qty, 0)
  const subtotal = cartState.items.reduce(
    (sum, line) => sum + line.unitPrice * line.qty,
    0,
  )
  return { itemCount, subtotal }
}
