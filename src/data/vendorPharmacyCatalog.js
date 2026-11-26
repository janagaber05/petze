/** 40 pet medications for Nile Pet Pharmacy catalog */

export const PHARMACY_FORMS = [
  'Tablet',
  'Syrup',
  'Injection',
  'Drops',
  'Spray',
  'Ointment',
  'Collar',
  'Spot-on',
]

export const PHARMACY_SPECIES = ['Dogs', 'Cats', 'Birds', 'All']

export const PHARMACY_CATEGORIES = [
  { id: 'antiparasitic', label: 'Antiparasitic', labelAr: 'مضاد طفيليات' },
  { id: 'antibiotics', label: 'Antibiotics', labelAr: 'مضادات حيوية' },
  { id: 'vitamins', label: 'Vitamins & supplements', labelAr: 'فيتامينات ومكملات' },
  { id: 'skin', label: 'Skin & coat', labelAr: 'الجلد والفراء' },
  { id: 'eye-ear', label: 'Eye & ear', labelAr: 'العين والأذن' },
  { id: 'digestive', label: 'Digestive', labelAr: 'الهضم' },
  { id: 'pain', label: 'Pain relief', labelAr: 'مسكنات' },
  { id: 'first-aid', label: 'First aid', labelAr: 'إسعافات أولية' },
  { id: 'shampoo', label: 'Medicated shampoos', labelAr: 'شامبو علاجي' },
]

const SEED = [
  ['Amoxicillin', 'أموكسيسيلين', 'Amoxicillin', '250mg', 'Tablet', 'antibiotics', true, false, false, 180, 'Dogs'],
  ['Cephalexin', 'سيفالكسين', 'Cephalexin', '500mg', 'Tablet', 'antibiotics', true, false, false, 220, 'Dogs'],
  ['Metronidazole', 'مترونيدازول', 'Metronidazole', '250mg', 'Tablet', 'antibiotics', true, false, false, 160, 'All'],
  ['Doxycycline', 'دوكسيسايكلين', 'Doxycycline', '100mg', 'Tablet', 'antibiotics', true, false, false, 195, 'Dogs'],
  ['Clavamox syrup', 'كلافاموكس شراب', 'Amox/Clav', '50mg/ml', 'Syrup', 'antibiotics', true, true, false, 280, 'Cats'],
  ['Enrofloxacin', 'إنروفلوكساسين', 'Enrofloxacin', '50mg', 'Tablet', 'antibiotics', true, false, true, 310, 'Dogs'],
  ['Flea spot-on Dog', 'نقطة براغيث كلب', 'Fipronil', '0.67ml', 'Spot-on', 'antiparasitic', false, false, false, 320, 'Dogs'],
  ['Flea spot-on Cat', 'نقطة براغيث قط', 'Fipronil', '0.5ml', 'Spot-on', 'antiparasitic', false, false, false, 290, 'Cats'],
  ['Dewormer tablets', 'أقراص طارد ديدان', 'Praziquantel', '50mg', 'Tablet', 'antiparasitic', false, false, false, 95, 'All'],
  ['Milbemycin', 'ميلبيمايسين', 'Milbemycin', '12.5mg', 'Tablet', 'antiparasitic', true, false, false, 240, 'Dogs'],
  ['Tick collar', 'طوق قراد', 'Flumethrin', 'Medium', 'Collar', 'antiparasitic', false, false, false, 450, 'Dogs'],
  ['Ivermectin drops', 'نقط إيفرمكتين', 'Ivermectin', '1%', 'Drops', 'antiparasitic', true, false, false, 140, 'Dogs'],
  ['Joint vitamins', 'فيتامينات المفاصل', 'Glucosamine', '500mg', 'Tablet', 'vitamins', false, false, false, 210, 'Dogs'],
  ['Omega-3 oil', 'زيت أوميغا ٣', 'Fish oil', '250ml', 'Syrup', 'vitamins', false, false, false, 185, 'All'],
  ['Calcium syrup', 'شراب كالسيوم', 'Calcium', '120ml', 'Syrup', 'vitamins', false, false, false, 110, 'Dogs'],
  ['Probiotic paste', 'معجون بروبيوتيك', 'Enterococcus', '15ml', 'Ointment', 'digestive', false, false, false, 130, 'All'],
  ['Multivitamin cat', 'مالتي فيتامين قطط', 'Multivitamin', '30 tabs', 'Tablet', 'vitamins', false, false, false, 155, 'Cats'],
  ['Skin soothe spray', 'بخاخ مهدئ للجلد', 'Aloe/chlorhex', '100ml', 'Spray', 'skin', false, false, false, 125, 'All'],
  ['Antifungal cream', 'كريم مضاد فطريات', 'Miconazole', '30g', 'Ointment', 'skin', true, false, false, 170, 'Dogs'],
  ['Allergy tablets', 'أقراص حساسية', 'Cetirizine', '10mg', 'Tablet', 'skin', true, false, false, 90, 'Dogs'],
  ['Ear drops Rx', 'نقط أذن بوصفة', 'Gentamicin', '15ml', 'Drops', 'eye-ear', true, false, false, 95, 'Dogs'],
  ['Eye drops OTC', 'نقط عين', 'Saline', '10ml', 'Drops', 'eye-ear', false, false, false, 65, 'All'],
  ['Ear cleaner', 'منظف أذن', 'Chlorhexidine', '120ml', 'Drops', 'eye-ear', false, false, false, 85, 'All'],
  ['Digestive enzyme', 'إنزيم هضمي', 'Pancreatin', '50 caps', 'Tablet', 'digestive', false, false, false, 200, 'Dogs'],
  ['Anti-diarrheal', 'مضاد إسهال', 'Kaolin/pectin', '60ml', 'Syrup', 'digestive', false, false, false, 75, 'All'],
  ['Antacid gel', 'جل مضاد حموضة', 'Sucralfate', '100ml', 'Syrup', 'digestive', true, false, false, 145, 'Dogs'],
  ['Carprofen', 'كاربروفين', 'Carprofen', '50mg', 'Tablet', 'pain', true, false, false, 260, 'Dogs'],
  ['Meloxicam oral', 'ميلوكسيكام', 'Meloxicam', '1.5mg/ml', 'Syrup', 'pain', true, false, false, 230, 'Dogs'],
  ['Tramadol', 'ترامادول', 'Tramadol', '50mg', 'Tablet', 'pain', true, false, true, 190, 'Dogs'],
  ['Gabapentin', 'جابابنتين', 'Gabapentin', '100mg', 'Tablet', 'pain', true, false, false, 175, 'Cats'],
  ['Wound spray', 'بخاخ جروح', 'Povidone', '100ml', 'Spray', 'first-aid', false, false, false, 70, 'All'],
  ['Bandage roll', 'رباط طبي', 'Gauze', '5cm', 'Spray', 'first-aid', false, false, false, 35, 'All'],
  ['Antiseptic wash', 'غسول مطهر', 'Chlorhexidine', '250ml', 'Syrup', 'first-aid', false, false, false, 80, 'All'],
  ['Hydrogen peroxide', 'ماء أكسجين', 'H2O2', '100ml', 'Syrup', 'first-aid', false, false, false, 25, 'All'],
  ['Medicated shampoo', 'شامبو علاجي', 'Ketoconazole', '250ml', 'Syrup', 'shampoo', false, false, false, 160, 'Dogs'],
  ['Flea shampoo', 'شامبو براغيث', 'Pyrethrin', '200ml', 'Syrup', 'shampoo', false, false, false, 120, 'Dogs'],
  ['Hypoallergenic wash', 'غسول حساسية', 'Oatmeal', '300ml', 'Syrup', 'shampoo', false, false, false, 140, 'All'],
  ['Insulin vial', 'إنسولين', 'Insulin', '10ml', 'Injection', 'vitamins', true, true, true, 520, 'Dogs'],
  ['Vaccine diluent', 'مخفف لقاح', 'Sterile water', '1ml', 'Injection', 'first-aid', true, true, false, 40, 'All'],
  ['Bird antibiotic', 'مضاد حيوي طيور', 'Doxycycline', '10ml', 'Drops', 'antibiotics', true, false, false, 115, 'Birds'],
]

function slug(name, i) {
  return `np-${String(i + 1).padStart(2, '0')}-${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 24)}`
}

export const pharmacyMedications = SEED.map((row, i) => {
  const [name, nameAr, ingredient, strength, form, category, rx, cold, controlled, price, species] = row
  const id = slug(name, i)
  return {
    id,
    storeId: 'nile-pharmacy',
    name,
    nameAr,
    activeIngredient: ingredient,
    strength,
    dosageForm: form,
    packSize: form === 'Tablet' ? '20 tabs' : form === 'Injection' ? '1 vial' : '1 unit',
    species: species === 'All' ? ['Dogs', 'Cats'] : [species],
    manufacturer: i % 2 === 0 ? 'Vetoquinol EG' : 'PetCare Pharma',
    price,
    category,
    requiresPrescription: rx,
    coldStorage: cold,
    controlled,
    usage:
      rx
        ? 'Use only as prescribed by your veterinarian. Complete the full course.'
        : 'Follow label directions. Consult a vet if symptoms persist.',
    warnings: cold
      ? 'Keep refrigerated. Do not freeze.'
      : controlled
        ? 'Controlled substance — pharmacy log required.'
        : 'Keep out of reach of children.',
    equivalents: [],
    image: '',
    available: true,
  }
})

// Link a few generics/alternatives
pharmacyMedications[0].equivalents = [pharmacyMedications[1].id]
pharmacyMedications[1].equivalents = [pharmacyMedications[0].id]
pharmacyMedications[6].equivalents = [pharmacyMedications[7].id]
pharmacyMedications[20].equivalents = [pharmacyMedications[22].id]

export function getPharmacyMedication(id) {
  return pharmacyMedications.find((m) => m.id === id) || null
}

export function getPharmacyMedications({ category = 'all', query = '', rxOnly = false } = {}) {
  let list = [...pharmacyMedications]
  if (category !== 'all') list = list.filter((m) => m.category === category)
  if (rxOnly) list = list.filter((m) => m.requiresPrescription)
  if (query) {
    const q = query.toLowerCase()
    list = list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.nameAr.includes(q) ||
        m.activeIngredient.toLowerCase().includes(q),
    )
  }
  return list
}

/** Build store.sections for nile-pharmacy from catalog */
export function buildPharmacyStoreSections() {
  const byCat = {}
  pharmacyMedications.forEach((m) => {
    if (!byCat[m.category]) byCat[m.category] = []
    byCat[m.category].push({
      id: m.id,
      name: m.name,
      nameAr: m.nameAr,
      price: m.price,
      image: m.image || '',
      dosageForm: m.dosageForm,
      tags: [
        m.requiresPrescription ? 'Rx' : 'OTC',
        ...(m.coldStorage ? ['Cold'] : []),
        ...(m.controlled ? ['Controlled'] : []),
      ],
      requiresPrescription: m.requiresPrescription,
      coldStorage: m.coldStorage,
      controlled: m.controlled,
      description: `${m.activeIngredient} · ${m.strength} · ${m.dosageForm}`,
      available: m.available,
    })
  })
  return PHARMACY_CATEGORIES.map((c) => ({
    id: c.id,
    title: c.label,
    titleAr: c.labelAr,
    layout: 'cards',
    items: byCat[c.id] || [],
  })).filter((s) => s.items.length > 0)
}
