import { notifyVendor } from './vendor.js'

export let vendorTickets = [
  {
    id: 'vt-1',
    subject: 'Payout delay',
    message: 'Weekly payout has not landed yet.',
    status: 'open',
    createdAt: '10 Nov 2026',
    updatedAt: '11 Nov 2026',
  },
  {
    id: 'vt-2',
    subject: 'Menu photo upload fails',
    message: 'Large images fail on product edit.',
    status: 'resolved',
    createdAt: '2 Nov 2026',
    updatedAt: '4 Nov 2026',
  },
]

export const vendorPolicies = [
  {
    id: 'partner-terms',
    title: 'Partner terms',
    titleAr: 'شروط الشريك',
    summary: 'Commission, payouts, and account rules.',
    summaryAr: 'العمولة والمدفوعات وقواعد الحساب.',
  },
  {
    id: 'quality',
    title: 'Quality & safety',
    titleAr: 'الجودة والسلامة',
    summary: 'Food safety, pharmacy prescriptions, pet welfare.',
    summaryAr: 'سلامة الغذاء والوصفات ورفاهية الحيوانات.',
  },
  {
    id: 'privacy',
    title: 'Data & privacy',
    titleAr: 'البيانات والخصوصية',
    summary: 'How customer and order data is handled.',
    summaryAr: 'كيف نتعامل مع بيانات العملاء والطلبات.',
  },
]

export function getVendorTickets() {
  return [...vendorTickets]
}

export function createVendorTicket({ subject, message }) {
  const row = {
    id: `vt-${Date.now()}`,
    subject: subject.trim(),
    message: message.trim(),
    status: 'open',
    createdAt: '14 Nov 2026',
    updatedAt: '14 Nov 2026',
  }
  vendorTickets = [row, ...vendorTickets]
  notifyVendor()
  return row
}
