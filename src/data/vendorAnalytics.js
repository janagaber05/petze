
const DAY_MS = 86400000

function rangeWindow(range, custom) {
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const start = new Date(end)
  if (range === 'today') {
    start.setHours(0, 0, 0, 0)
  } else if (range === '7d') {
    start.setTime(end.getTime() - 6 * DAY_MS)
    start.setHours(0, 0, 0, 0)
  } else if (range === '30d') {
    start.setTime(end.getTime() - 29 * DAY_MS)
    start.setHours(0, 0, 0, 0)
  } else if (range === 'month') {
    start.setDate(1)
    start.setHours(0, 0, 0, 0)
  } else if (range === 'custom' && custom?.from && custom?.to) {
    return { start: new Date(custom.from), end: new Date(custom.to) }
  } else {
    start.setTime(end.getTime() - 6 * DAY_MS)
    start.setHours(0, 0, 0, 0)
  }
  return { start, end }
}

function withShare(products) {
  const total = products.reduce((s, p) => s + p.revenue, 0) || 1
  return products.map((p) => ({
    ...p,
    share: Math.round((p.revenue / total) * 1000) / 10,
  }))
}

function dayLabel(offset, locale) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - offset)
  const dayKey = d.toISOString().slice(0, 10)
  return {
    dayKey,
    day: dayKey,
    date: dayKey,
  }
}

const HOURS_TODAY = [
  0, 0, 0, 0, 0, 0, 1, 2, 4, 6, 8, 12, 14, 11, 7, 5, 6, 9, 13, 15, 10, 4, 2, 1,
]
const HOURS_WEEK = [
  1, 0, 0, 0, 1, 2, 4, 8, 14, 18, 22, 36, 42, 31, 20, 16, 18, 28, 40, 48, 32, 14, 6, 3,
]

const KITCHEN = {
  today: {
    kpis: {
      revenue: { value: 9840, change: 12.4 },
      orders: { value: 47, change: 6.8 },
      aov: { value: 209, change: 2.1 },
      newCustomers: { value: 42, change: 3.2 },
      returning: { value: 58, change: -1.4 },
      cancelRate: { value: 4.2, change: -0.6 },
      rating: { value: 4.8, change: 0.1 },
    },
    revenueSales: [9840],
    hourBars: HOURS_TODAY,
    topProducts: [
      { id: 'pk-chicken-bowl', name: 'Chicken & rice bowl', nameAr: 'وعاء دجاج وأرز', sold: 18, revenue: 3240 },
      { id: 'pk-beef-stew', name: 'Beef stew pack', nameAr: 'علبة يخنة لحم', sold: 12, revenue: 2520 },
      { id: 'pk-salmon-cat', name: 'Salmon kitty bowl', nameAr: 'وعاء سلمون للقطط', sold: 11, revenue: 1760 },
      { id: 'pk-liver-bites', name: 'Liver training bites', nameAr: 'قطع كبد للتدريب', sold: 9, revenue: 765 },
      { id: 'pk-week-dog', name: 'Dog week bundle', nameAr: 'باقة أسبوع للكلاب', sold: 2, revenue: 1555 },
    ],
    byCategory: [
      { id: 'dog', label: 'Dog meals', sales: 4120 },
      { id: 'cat', label: 'Cat meals', sales: 2560 },
      { id: 'treats', label: 'Treats', sales: 1380 },
      { id: 'bundles', label: 'Bundles', sales: 1780 },
    ],
    byArea: [
      { id: 'Maadi', sales: 3340 },
      { id: 'Zamalek', sales: 1770 },
      { id: 'New Cairo', sales: 1580 },
      { id: 'Heliopolis', sales: 1380 },
      { id: 'Dokki', sales: 980 },
      { id: 'Nasr City', sales: 790 },
    ],
    ratings: [
      { stars: 5, count: 12 },
      { stars: 4, count: 5 },
      { stars: 3, count: 1 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ],
  },
  '7d': {
    kpis: {
      revenue: { value: 41200, change: 11.2 },
      orders: { value: 198, change: 8.4 },
      aov: { value: 208, change: 1.6 },
      newCustomers: { value: 39, change: 2.4 },
      returning: { value: 61, change: -0.8 },
      cancelRate: { value: 3.8, change: -0.9 },
      rating: { value: 4.8, change: 0 },
    },
    revenueSales: [4200, 5100, 3800, 6400, 5900, 7200, 8600],
    hourBars: HOURS_WEEK,
    topProducts: [
      { id: 'pk-chicken-bowl', name: 'Chicken & rice bowl', nameAr: 'وعاء دجاج وأرز', sold: 86, revenue: 15480 },
      { id: 'pk-beef-stew', name: 'Beef stew pack', nameAr: 'علبة يخنة لحم', sold: 58, revenue: 12180 },
      { id: 'pk-salmon-cat', name: 'Salmon kitty bowl', nameAr: 'وعاء سلمون للقطط', sold: 49, revenue: 7840 },
      { id: 'pk-week-dog', name: 'Dog week bundle', nameAr: 'باقة أسبوع للكلاب', sold: 12, revenue: 11760 },
      { id: 'pk-liver-bites', name: 'Liver training bites', nameAr: 'قطع كبد للتدريب', sold: 41, revenue: 3485 },
    ],
    byCategory: [
      { id: 'dog', label: 'Dog meals', sales: 17300 },
      { id: 'cat', label: 'Cat meals', sales: 10700 },
      { id: 'treats', label: 'Treats', sales: 5800 },
      { id: 'bundles', label: 'Bundles', sales: 7400 },
    ],
    byArea: [
      { id: 'Maadi', sales: 14000 },
      { id: 'Zamalek', sales: 7400 },
      { id: 'New Cairo', sales: 6600 },
      { id: 'Heliopolis', sales: 5800 },
      { id: 'Dokki', sales: 4100 },
      { id: 'Nasr City', sales: 3300 },
    ],
    ratings: [
      { stars: 5, count: 92 },
      { stars: 4, count: 31 },
      { stars: 3, count: 8 },
      { stars: 2, count: 3 },
      { stars: 1, count: 1 },
    ],
  },
  '30d': {
    kpis: {
      revenue: { value: 168400, change: 9.6 },
      orders: { value: 812, change: 7.2 },
      aov: { value: 207, change: 0.8 },
      newCustomers: { value: 36, change: 1.1 },
      returning: { value: 64, change: 0.4 },
      cancelRate: { value: 3.5, change: -1.1 },
      rating: { value: 4.8, change: 0.1 },
    },
    revenueSales: [
      4800, 5200, 4100, 6100, 5800, 7000, 8200, 4500, 5300, 4900, 6600, 6200, 7400, 8800, 5100,
      5600, 4700, 6900, 6400, 7600, 9100, 4300, 5000, 4600, 6300, 6000, 7200, 8500, 5400, 7800,
    ],
    hourBars: HOURS_WEEK.map((n) => n * 4),
    topProducts: [
      { id: 'pk-chicken-bowl', name: 'Chicken & rice bowl', nameAr: 'وعاء دجاج وأرز', sold: 340, revenue: 61200 },
      { id: 'pk-beef-stew', name: 'Beef stew pack', nameAr: 'علبة يخنة لحم', sold: 228, revenue: 47880 },
      { id: 'pk-salmon-cat', name: 'Salmon kitty bowl', nameAr: 'وعاء سلمون للقطط', sold: 196, revenue: 31360 },
      { id: 'pk-week-dog', name: 'Dog week bundle', nameAr: 'باقة أسبوع للكلاب', sold: 48, revenue: 47040 },
      { id: 'pk-liver-bites', name: 'Liver training bites', nameAr: 'قطع كبد للتدريب', sold: 164, revenue: 13940 },
    ],
    byCategory: [
      { id: 'dog', label: 'Dog meals', sales: 70700 },
      { id: 'cat', label: 'Cat meals', sales: 43800 },
      { id: 'treats', label: 'Treats', sales: 23600 },
      { id: 'bundles', label: 'Bundles', sales: 30300 },
    ],
    byArea: [
      { id: 'Maadi', sales: 57200 },
      { id: 'Zamalek', sales: 30300 },
      { id: 'New Cairo', sales: 26900 },
      { id: 'Heliopolis', sales: 23600 },
      { id: 'Dokki', sales: 16800 },
      { id: 'Nasr City', sales: 13600 },
    ],
    ratings: [
      { stars: 5, count: 310 },
      { stars: 4, count: 98 },
      { stars: 3, count: 24 },
      { stars: 2, count: 8 },
      { stars: 1, count: 3 },
    ],
  },
  month: {
    kpis: {
      revenue: { value: 142800, change: 8.2 },
      orders: { value: 690, change: 5.9 },
      aov: { value: 207, change: 1.2 },
      newCustomers: { value: 37, change: 1.8 },
      returning: { value: 63, change: -0.5 },
      cancelRate: { value: 3.6, change: -0.7 },
      rating: { value: 4.8, change: 0 },
    },
    revenueSales: [
      5100, 5400, 4600, 6300, 6000, 7200, 8400, 4900, 5500, 5200, 6800, 6500, 7600, 9000,
    ],
    hourBars: HOURS_WEEK.map((n) => Math.round(n * 3.4)),
    topProducts: [
      { id: 'pk-chicken-bowl', name: 'Chicken & rice bowl', nameAr: 'وعاء دجاج وأرز', sold: 288, revenue: 51840 },
      { id: 'pk-beef-stew', name: 'Beef stew pack', nameAr: 'علبة يخنة لحم', sold: 194, revenue: 40740 },
      { id: 'pk-salmon-cat', name: 'Salmon kitty bowl', nameAr: 'وعاء سلمون للقطط', sold: 166, revenue: 26560 },
      { id: 'pk-week-dog', name: 'Dog week bundle', nameAr: 'باقة أسبوع للكلاب', sold: 40, revenue: 39200 },
      { id: 'pk-liver-bites', name: 'Liver training bites', nameAr: 'قطع كبد للتدريب', sold: 138, revenue: 11730 },
    ],
    byCategory: [
      { id: 'dog', label: 'Dog meals', sales: 60000 },
      { id: 'cat', label: 'Cat meals', sales: 37100 },
      { id: 'treats', label: 'Treats', sales: 20000 },
      { id: 'bundles', label: 'Bundles', sales: 25700 },
    ],
    byArea: [
      { id: 'Maadi', sales: 48500 },
      { id: 'Zamalek', sales: 25700 },
      { id: 'New Cairo', sales: 22800 },
      { id: 'Heliopolis', sales: 20000 },
      { id: 'Dokki', sales: 14300 },
      { id: 'Nasr City', sales: 11500 },
    ],
    ratings: [
      { stars: 5, count: 264 },
      { stars: 4, count: 84 },
      { stars: 3, count: 20 },
      { stars: 2, count: 6 },
      { stars: 1, count: 2 },
    ],
  },
}

const MART = {
  today: {
    kpis: {
      revenue: { value: 12450, change: 8.2 },
      orders: { value: 38, change: -4.1 },
      aov: { value: 328, change: 3.4 },
      newCustomers: { value: 45, change: 4.0 },
      returning: { value: 55, change: -2.1 },
      cancelRate: { value: 3.1, change: -0.4 },
      rating: { value: 4.6, change: 0.1 },
    },
    revenueSales: [12450],
    hourBars: HOURS_TODAY.map((n) => Math.round(n * 0.85)),
    topProducts: [
      { id: 'pm-rc-adult', name: 'Royal Canin Adult', nameAr: 'رويال كانين بالغ', sold: 8, revenue: 5200 },
      { id: 'pm-kong', name: 'KONG Classic', nameAr: 'كونج كلاسيك', sold: 6, revenue: 3840 },
      { id: 'pm-food', name: 'Premium kibble 2kg', nameAr: 'طعام فاخر ٢ كجم', sold: 7, revenue: 3410 },
    ],
    byCategory: [
      { id: 'dry', label: 'Dry food', sales: 4730 },
      { id: 'wet', label: 'Wet food', sales: 2740 },
      { id: 'toys', label: 'Toys', sales: 2240 },
      { id: 'accessories', label: 'Accessories', sales: 1740 },
      { id: 'hygiene', label: 'Hygiene', sales: 1000 },
    ],
    byArea: [
      { id: 'Maadi', sales: 4230 },
      { id: 'Zamalek', sales: 2240 },
      { id: 'New Cairo', sales: 1990 },
      { id: 'Heliopolis', sales: 1740 },
      { id: 'Dokki', sales: 1250 },
      { id: 'Nasr City', sales: 1000 },
    ],
    ratings: [
      { stars: 5, count: 9 },
      { stars: 4, count: 4 },
      { stars: 3, count: 1 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ],
  },
  '7d': {
    kpis: {
      revenue: { value: 52800, change: 7.5 },
      orders: { value: 164, change: 3.2 },
      aov: { value: 322, change: 1.8 },
      newCustomers: { value: 41, change: 2.0 },
      returning: { value: 59, change: -1.0 },
      cancelRate: { value: 2.9, change: -0.5 },
      rating: { value: 4.6, change: 0 },
    },
    revenueSales: [6100, 7200, 5400, 8100, 7600, 8900, 9500],
    hourBars: HOURS_WEEK.map((n) => Math.round(n * 0.85)),
    topProducts: [
      { id: 'pm-rc-adult', name: 'Royal Canin Adult', nameAr: 'رويال كانين بالغ', sold: 42, revenue: 22000 },
      { id: 'pm-kong', name: 'KONG Classic', nameAr: 'كونج كلاسيك', sold: 28, revenue: 15600 },
      { id: 'pm-food', name: 'Premium kibble 2kg', nameAr: 'طعام فاخر ٢ كجم', sold: 31, revenue: 15200 },
    ],
    byCategory: [
      { id: 'dry', label: 'Dry food', sales: 20060 },
      { id: 'wet', label: 'Wet food', sales: 11620 },
      { id: 'toys', label: 'Toys', sales: 9500 },
      { id: 'accessories', label: 'Accessories', sales: 7390 },
      { id: 'hygiene', label: 'Hygiene', sales: 4230 },
    ],
    byArea: [
      { id: 'Maadi', sales: 17950 },
      { id: 'Zamalek', sales: 9500 },
      { id: 'New Cairo', sales: 8450 },
      { id: 'Heliopolis', sales: 7390 },
      { id: 'Dokki', sales: 5280 },
      { id: 'Nasr City', sales: 4230 },
    ],
    ratings: [
      { stars: 5, count: 74 },
      { stars: 4, count: 26 },
      { stars: 3, count: 6 },
      { stars: 2, count: 2 },
      { stars: 1, count: 1 },
    ],
  },
  '30d': {
    kpis: {
      revenue: { value: 214600, change: 6.8 },
      orders: { value: 682, change: 4.5 },
      aov: { value: 315, change: 0.9 },
      newCustomers: { value: 38, change: 1.4 },
      returning: { value: 62, change: 0.2 },
      cancelRate: { value: 2.7, change: -0.8 },
      rating: { value: 4.6, change: 0.1 },
    },
    revenueSales: [
      6200, 7100, 5800, 8000, 7500, 8800, 9400, 6000, 6900, 6400, 8200, 7800, 9000, 9800, 6100,
      7000, 5900, 8100, 7600, 8900, 9600, 5700, 6800, 6300, 7900, 7700, 8700, 9300, 6500, 8600,
    ],
    hourBars: HOURS_WEEK.map((n) => n * 3),
    topProducts: [
      { id: 'pm-rc-adult', name: 'Royal Canin Adult', nameAr: 'رويال كانين بالغ', sold: 168, revenue: 89600 },
      { id: 'pm-kong', name: 'KONG Classic', nameAr: 'كونج كلاسيك', sold: 112, revenue: 62400 },
      { id: 'pm-food', name: 'Premium kibble 2kg', nameAr: 'طعام فاخر ٢ كجم', sold: 124, revenue: 62600 },
    ],
    byCategory: [
      { id: 'dry', label: 'Dry food', sales: 81550 },
      { id: 'wet', label: 'Wet food', sales: 47200 },
      { id: 'toys', label: 'Toys', sales: 38600 },
      { id: 'accessories', label: 'Accessories', sales: 30000 },
      { id: 'hygiene', label: 'Hygiene', sales: 17250 },
    ],
    byArea: [
      { id: 'Maadi', sales: 72960 },
      { id: 'Zamalek', sales: 38600 },
      { id: 'New Cairo', sales: 34300 },
      { id: 'Heliopolis', sales: 30000 },
      { id: 'Dokki', sales: 21500 },
      { id: 'Nasr City', sales: 17240 },
    ],
    ratings: [
      { stars: 5, count: 248 },
      { stars: 4, count: 86 },
      { stars: 3, count: 18 },
      { stars: 2, count: 5 },
      { stars: 1, count: 2 },
    ],
  },
  month: {
    kpis: {
      revenue: { value: 186200, change: 5.4 },
      orders: { value: 590, change: 3.8 },
      aov: { value: 316, change: 1.1 },
      newCustomers: { value: 40, change: 1.6 },
      returning: { value: 60, change: -0.6 },
      cancelRate: { value: 2.8, change: -0.3 },
      rating: { value: 4.6, change: 0 },
    },
    revenueSales: [
      6400, 7300, 6000, 8200, 7800, 9000, 9600, 6200, 7100, 6600, 8400, 8000, 9100, 9900,
    ],
    hourBars: HOURS_WEEK.map((n) => Math.round(n * 2.8)),
    topProducts: [
      { id: 'pm-rc-adult', name: 'Royal Canin Adult', nameAr: 'رويال كانين بالغ', sold: 146, revenue: 77800 },
      { id: 'pm-kong', name: 'KONG Classic', nameAr: 'كونج كلاسيك', sold: 96, revenue: 54000 },
      { id: 'pm-food', name: 'Premium kibble 2kg', nameAr: 'طعام فاخر ٢ كجم', sold: 108, revenue: 54400 },
    ],
    byCategory: [
      { id: 'dry', label: 'Dry food', sales: 70750 },
      { id: 'wet', label: 'Wet food', sales: 40960 },
      { id: 'toys', label: 'Toys', sales: 33500 },
      { id: 'accessories', label: 'Accessories', sales: 26100 },
      { id: 'hygiene', label: 'Hygiene', sales: 14890 },
    ],
    byArea: [
      { id: 'Maadi', sales: 63300 },
      { id: 'Zamalek', sales: 33500 },
      { id: 'New Cairo', sales: 29800 },
      { id: 'Heliopolis', sales: 26100 },
      { id: 'Dokki', sales: 18600 },
      { id: 'Nasr City', sales: 14900 },
    ],
    ratings: [
      { stars: 5, count: 210 },
      { stars: 4, count: 72 },
      { stars: 3, count: 15 },
      { stars: 2, count: 4 },
      { stars: 1, count: 1 },
    ],
  },
}

const REVIEWS = [
  {
    id: 'ar-1',
    author: 'Nour A.',
    rating: 5,
    text: 'Fresh chicken bowl — Luna finishes every bite.',
    agoKey: '2h',
  },
  {
    id: 'ar-2',
    author: 'Omar K.',
    rating: 4,
    text: 'Great food, delivery was a little late tonight.',
    agoKey: '1d',
  },
  {
    id: 'ar-3',
    author: 'Layla M.',
    rating: 5,
    text: 'Week bundle is perfect for busy parents.',
    agoKey: '2d',
  },
]

export function getVendorAnalytics(storeId, range = '7d', custom, locale = 'en') {
  const key = range === 'custom' ? '7d' : range
  const pack = (storeId === 'pet-mart' ? MART : KITCHEN)[key] || KITCHEN['7d']
  const { start, end } = rangeWindow(range, custom)

  const revenueSeries = pack.revenueSales.map((sales, i) => {
    const offset = pack.revenueSales.length - 1 - i
    const label = dayLabel(offset, locale)
    return {
      ...label,
      sales,
      orders: Math.max(4, Math.round(sales / (storeId === 'pet-mart' ? 320 : 210))),
    }
  })

  const prepTrend = revenueSeries.map((d, i) => ({
    ...d,
    prepMin: 16 + ((i * 3) % 7),
  }))

  return {
    range,
    start,
    end,
    kpis: pack.kpis,
    revenueSeries,
    prepTrend,
    hourBars: pack.hourBars.map((count, hour) => ({ hour, count })),
    topProducts: withShare(pack.topProducts),
    byCategory: pack.byCategory,
    byArea: pack.byArea,
    ratings: pack.ratings,
    latestReviews: REVIEWS,
  }
}

export function analyticsToCsv(data, locale = 'en') {
  const lines = []
  lines.push('section,key,value')
  lines.push(`range,from,${data.start.toISOString().slice(0, 10)}`)
  lines.push(`range,to,${data.end.toISOString().slice(0, 10)}`)
  Object.entries(data.kpis).forEach(([key, v]) => {
    lines.push(`kpi,${key},${v.value}`)
    lines.push(`kpi,${key}_change,${v.change}`)
  })
  data.revenueSeries.forEach((d) => {
    lines.push(`revenue,${d.date},${d.sales}`)
    lines.push(`orders_day,${d.date},${d.orders}`)
  })
  data.hourBars.forEach((h) => lines.push(`orders_hour,${h.hour},${h.count}`))
  data.topProducts.forEach((p) => {
    const name = locale === 'ar' && p.nameAr ? p.nameAr : p.name
    lines.push(`top_product,${name.replace(/,/g, ' ')},${p.sold}|${p.revenue}|${p.share}%`)
  })
  data.byCategory.forEach((c) => lines.push(`category,${c.label},${c.sales}`))
  data.byArea.forEach((a) => lines.push(`area,${a.id},${a.sales}`))
  data.ratings.forEach((r) => lines.push(`rating,${r.stars},${r.count}`))
  return `${lines.join('\n')}\n`
}
