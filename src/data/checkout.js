export {
  addressLabels,
  getCheckoutAddresses as getMockCheckoutAddresses,
  getCheckoutPaymentMethods as getMockCheckoutPaymentMethods,
  getWallet as getMockWallet,
  toCheckoutAddress,
} from './profile.js'
import {
  getCheckoutAddresses as getMockCheckoutAddresses,
  getCheckoutPaymentMethods as getMockCheckoutPaymentMethods,
  getWallet as getMockWallet,
} from './profile.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as OrdersService from '../services/orders.service.js'

export const addressesQueryKey = ['checkout-addresses']
export const walletQueryKey = ['wallet']

export async function fetchCheckoutAddresses() {
  if (!useLiveBackend()) return getMockCheckoutAddresses()
  return OrdersService.listAddresses()
}

export async function fetchWallet() {
  if (!useLiveBackend()) return getMockWallet()
  return OrdersService.getWallet()
}

export async function fetchCheckoutPaymentMethods() {
  if (!useLiveBackend()) return getMockCheckoutPaymentMethods()
  const wallet = await fetchWallet()
  return OrdersService.getCheckoutPaymentMethods(wallet.balance)
}

export function getCheckoutAddresses() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(addressesQueryKey) || []
  }
  return getMockCheckoutAddresses()
}

export function getCheckoutPaymentMethods() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(['checkout-payments']) || []
  }
  return getMockCheckoutPaymentMethods()
}

export function getWallet() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(walletQueryKey) || { balance: 0, currency: 'EGP', transactions: [] }
  }
  return getMockWallet()
}

/** Live wallet snapshot for Profile / Checkout displays */
export const petzeWallet = {
  get balance() {
    return getWallet().balance
  },
  get currency() {
    return getWallet().currency || 'EGP'
  },
}

/** @deprecated prefer getCheckoutPaymentMethods() */
export const checkoutPayments = [
  {
    id: 'cash',
    type: 'cash',
    title: 'Cash on delivery',
    subtitle: null,
  },
  {
    id: 'card-4417',
    type: 'card',
    title: 'Card ·· 4417',
    subtitle: 'Visa',
    last4: '4417',
  },
  {
    id: 'wallet',
    type: 'wallet',
    title: 'Petze Wallet',
    subtitle: `Balance ${petzeWallet.balance} ${petzeWallet.currency}`,
    balance: petzeWallet.balance,
  },
  {
    id: 'apple-pay',
    type: 'apple-pay',
    title: 'Apple Pay',
    subtitle: 'Pay with Face ID or Touch ID',
  },
]

export function getScheduleDays() {
  const days = []
  const now = new Date()
  for (let i = 0; i < 3; i += 1) {
    const date = new Date(now)
    date.setDate(now.getDate() + i)
    let label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    if (i === 0) label = 'Today'
    if (i === 1) label = 'Tomorrow'
    days.push({
      id: date.toISOString().slice(0, 10),
      label,
      date,
    })
  }
  return days
}

export const scheduleSlots = [
  { id: '10-11', label: '10–11 AM' },
  { id: '11-12', label: '11 AM–12 PM' },
  { id: '12-13', label: '12–1 PM' },
  { id: '13-14', label: '1–2 PM' },
  { id: '14-15', label: '2–3 PM' },
  { id: '15-16', label: '3–4 PM' },
  { id: '16-17', label: '4–5 PM' },
  { id: '17-18', label: '5–6 PM' },
  { id: '18-19', label: '6–7 PM' },
  { id: '19-20', label: '7–8 PM' },
  { id: '20-21', label: '8–9 PM' },
]

export function createOrderId() {
  return `PZ-${String(Date.now()).slice(-5)}`
}
