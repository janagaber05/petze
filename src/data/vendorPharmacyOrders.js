import { pharmacyMedications } from './vendorPharmacyCatalog.js'

const STORE = 'nile-pharmacy'

/** 15 pharmacy orders for vendor live board (5 with Rx) */
export function buildPharmacyOrders({ order, line, minsAgo: ago }) {
  const med = (i) => pharmacyMedications[i]
  const customers = [
    ['Layla', 'Maadi'],
    ['Hassan', 'Zamalek'],
    ['Reem', 'New Cairo'],
    ['Nour', 'Maadi'],
    ['Omar', 'Dokki'],
    ['Sara', 'Heliopolis'],
    ['Youssef', 'Maadi'],
    ['Dina', 'Nasr City'],
    ['Karim', 'Maadi'],
    ['Mona', 'Zahraa Maadi'],
    ['Ali', 'Maadi'],
    ['Hana', 'New Cairo'],
    ['Tarek', 'Maadi'],
    ['Lina', 'Zamalek'],
    ['Farida', 'Maadi'],
  ]

  return customers.map(([firstName, area], i) => {
    const withRx = i < 5
    const m = med(i % pharmacyMedications.length)
    const m2 = med((i + 3) % pharmacyMedications.length)
    // Awaiting Rx approval always stays in New until pharmacist approves
    const pharmacyStatus = withRx
      ? i === 2
        ? 'approved'
        : i === 4
          ? 'rejected'
          : 'awaiting_approval'
      : null
    // New column = awaiting Rx (3) only; other pharmacy orders sit in later columns
    const status = withRx
      ? pharmacyStatus === 'awaiting_approval'
        ? 'new'
        : i === 2
          ? 'preparing'
          : i === 4
            ? 'cancelled'
            : 'new'
      : i % 3 === 0
        ? 'preparing'
        : i % 3 === 1
          ? 'ready'
          : 'out'
    return order({
      id: `vo-rx-${String(i + 1).padStart(2, '0')}`,
      number: withRx ? `PZ-RX-${901 - i}` : `PZ-PH-${700 + i}`,
      storeId: STORE,
      status,
      pharmacyStatus,
      placedAtMs: ago(3 + i * 4),
      customer: {
        firstName,
        area,
        phone: `0100••••${100 + i}`,
        phoneFull: `0100111${100 + i}`,
        address: `${10 + i} Road 9, ${area}, Cairo`,
        notes: '',
      },
      fulfillment: i % 4 === 0 ? 'pickup' : 'delivery',
      payment: i % 2 === 0 ? 'card' : 'cash',
      paid: i % 2 === 0,
      petTag: ['Mimi', 'Bella', 'Rocky', 'Luna', 'Milo', 'Max'][i % 6],
      requiresPrescription: withRx,
      prescriptionId: withRx ? `rx-${i + 1}` : null,
      items: [
        line({
          id: m.id,
          name: m.name,
          nameAr: m.nameAr,
          image: m.image,
          qty: 1,
          price: m.price,
          options: m.requiresPrescription ? ['Rx'] : ['OTC'],
          requiresPrescription: m.requiresPrescription,
        }),
        ...(i % 2 === 0
          ? [
              line({
                id: m2.id,
                name: m2.name,
                nameAr: m2.nameAr,
                image: m2.image,
                qty: 1,
                price: m2.price,
                options: [],
                requiresPrescription: m2.requiresPrescription,
              }),
            ]
          : []),
      ],
      coldChain: m.coldStorage || m2.coldStorage,
    })
  })
}
