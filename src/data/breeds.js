/** Common breed + color labels EN/AR for Marketplace, Lost & Found, Create Listing. */

export const BREEDS = [
  { id: 'golden', en: 'Golden Retriever', ar: 'جولدن ريتريفر' },
  { id: 'labrador', en: 'Labrador', ar: 'لابرادور' },
  { id: 'german-shepherd', en: 'German Shepherd', ar: 'جيرمن شيبرد' },
  { id: 'husky', en: 'Siberian Husky', ar: 'هاسكي سيبيري' },
  { id: 'bulldog', en: 'French Bulldog', ar: 'فرنش بولدوغ' },
  { id: 'poodle', en: 'Poodle', ar: 'بودل' },
  { id: 'beagle', en: 'Beagle', ar: 'بيغل' },
  { id: 'persian', en: 'Persian', ar: 'شيرازي' },
  { id: 'siamese', en: 'Siamese', ar: 'سيامي' },
  { id: 'british-shorthair', en: 'British Shorthair', ar: 'بريطاني قصير الشعر' },
  { id: 'domestic-shorthair', en: 'Domestic shorthair', ar: 'قط منزلي قصير الشعر' },
  { id: 'domestic', en: 'Domestic', ar: 'منزلي' },
  { id: 'mixed', en: 'Mixed', ar: 'خليط' },
  { id: 'lab-mix', en: 'Lab mix', ar: 'لاب خليط' },
  { id: 'cockatiel', en: 'Cockatiel', ar: 'كوكتيل' },
  { id: 'cavalier', en: 'Cavalier', ar: 'كافاليير' },
  { id: 'pug', en: 'Pug', ar: 'بج' },
  { id: 'malamute', en: 'Alaskan Malamute', ar: 'مالاموت ألاسكي' },
]

export const COLORS = [
  { id: 'black', en: 'Black', ar: 'أسود' },
  { id: 'white', en: 'White', ar: 'أبيض' },
  { id: 'brown', en: 'Brown', ar: 'بني' },
  { id: 'golden', en: 'Golden', ar: 'ذهبي' },
  { id: 'cream', en: 'Cream', ar: 'كريمي' },
  { id: 'gray', en: 'Gray', ar: 'رمادي' },
  { id: 'grey', en: 'Grey', ar: 'رمادي' },
  { id: 'tabby', en: 'Tabby', ar: 'مخطط' },
  { id: 'orange', en: 'Orange', ar: 'برتقالي' },
  { id: 'orange-tabby', en: 'Orange tabby', ar: 'برتقالي مخطط' },
  { id: 'tricolor', en: 'Tricolor', ar: 'ثلاثي الألوان' },
  { id: 'spotted', en: 'Spotted', ar: 'أرقط' },
  { id: 'black-white', en: 'Black & white', ar: 'أسود وأبيض' },
  { id: 'brown-white', en: 'Brown & white', ar: 'بني وأبيض' },
  { id: 'grey-yellow', en: 'Grey & yellow', ar: 'رمادي وأصفر' },
  { id: 'green-yellow', en: 'Green & yellow', ar: 'أخضر وأصفر' },
  { id: 'black-tan', en: 'Black & tan', ar: 'أسود وبني فاتح' },
  { id: 'chocolate', en: 'Chocolate', ar: 'شوكولاتة' },
  { id: 'tan', en: 'Tan', ar: 'بني فاتح' },
  { id: 'calico', en: 'Calico', ar: 'كاليكو' },
  { id: 'other', en: 'Other', ar: 'أخرى' },
]

function matchLabel(list, value) {
  const raw = String(value || '').trim()
  if (!raw) return null
  const lower = raw.toLowerCase().replace(/\s+/g, ' ')
  const slug = lower.replace(/\s*&\s*/g, '-').replace(/\s+/g, '-')
  return (
    list.find(
      (x) =>
        x.id === lower ||
        x.id === slug ||
        x.en.toLowerCase() === lower ||
        x.ar === raw,
    ) || null
  )
}

export function formatBreed(value, locale = 'en') {
  const hit = matchLabel(BREEDS, value)
  if (!hit) return value || ''
  return locale === 'ar' ? hit.ar : hit.en
}

export function formatColor(value, locale = 'en') {
  const hit = matchLabel(COLORS, value)
  if (!hit) return value || ''
  return locale === 'ar' ? hit.ar : hit.en
}

export function breedOptions(locale = 'en') {
  return BREEDS.map((b) => ({ id: b.id, label: locale === 'ar' ? b.ar : b.en }))
}

export function colorOptions(locale = 'en') {
  return COLORS.map((c) => ({ id: c.id, label: locale === 'ar' ? c.ar : c.en }))
}
