export {
  addressLabels,
  getCheckoutAddresses,
  getCheckoutPaymentMethods,
  getWallet,
  toCheckoutAddress,
} from './profile.js'
import { getWallet } from './profile.js'

/** Live wallet snapshot for Profile / Checkout displays */
export const petzeWallet = {
  get balance() {
    return getWallet().balance
  },
  get currency() {
    return getWallet().currency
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
  return `ord-${Date.now().toString().slice(-6)}`
}
