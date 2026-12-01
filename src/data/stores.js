import { getReviewsFor } from './reviews.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as StoresService from '../services/stores.service.js'

export const storesQueryKey = (params = {}) => ['order-now-stores', params]
export const storeQueryKey = (id) => ['store', id]

export async function fetchStores(locale = 'en') {
  if (!useLiveBackend()) {
    return getHomeStores().map((s) => ({ ...s, categoryId: undefined }))
  }
  return StoresService.listStores({ locale })
}

export async function fetchStore(id, locale = 'en') {
  if (!useLiveBackend()) return getStore(id)
  return StoresService.getStore(id, { locale })
}

const food = '/photos/food.jpg'
const foodB = '/photos/food-b.jpg'
const foodC = '/photos/food-c.jpg'
const foodD = '/photos/food-d.jpg'

function meal(partial) {
  return {
    tags: [],
    soldOut: false,
    optionType: 'kitchen',
    petSizes: ['Small', 'Medium', 'Large'],
    proteins: ['Chicken', 'Beef', 'Fish'],
    portions: [
      { id: 'single', label: 'Single', priceDelta: 0 },
      { id: 'daily', label: 'Daily pack', priceDelta: 40 },
      { id: 'weekly', label: 'Weekly pack', priceDelta: 160 },
    ],
    ingredients:
      'Fresh meat, steamed vegetables, brown rice, omega oils, and vet-formulated vitamins.',
    nutrition: 'Protein 28% · Fat 12% · Fiber 3% · Moisture 68%',
    ...partial,
  }
}

function stock(partial) {
  return {
    tags: [],
    soldOut: false,
    optionType: 'store',
    weights: [
      { id: '1kg', label: '1 kg', priceDelta: 0 },
      { id: '3kg', label: '3 kg', priceDelta: 420 },
      { id: '7kg', label: '7 kg', priceDelta: 980 },
    ],
    ingredients: 'See packaging for full ingredient list.',
    nutrition: 'Complete and balanced for adult pets.',
    ...partial,
  }
}

export const storeDetails = {
  'paws-kitchen': {
    id: 'paws-kitchen',
    name: 'Paws Kitchen',
    kind: 'kitchen',
    verified: true,
    category: 'Pet Kitchen',
    specialty: 'Fresh cooked meals',
    rating: 4.8,
    reviews: 320,
    eta: '25–35 min',
    deliveryFee: '15 EGP delivery',
    deliveryFeeEgp: 15,
    minOrder: 100,
    open: true,
    closesAt: '11 PM',
    opensAt: null,
    cover: food,
    logo: '/photos/seller1.jpg',
    offers: ['20% off first order', 'Free delivery over 300 EGP'],
    address: '12 St. 9, Maadi, Cairo',
    mapImage: foodB,
    hours: [
      { label: 'Sat–Thu', value: '10 AM – 11 PM' },
      { label: 'Friday', value: '12 PM – 11 PM' },
    ],
    tabs: [
      { id: 'popular', label: 'Popular' },
      { id: 'dog', label: 'Dog meals' },
      { id: 'cat', label: 'Cat meals' },
      { id: 'treats', label: 'Treats' },
      { id: 'bundles', label: 'Bundles' },
    ],
    sections: [
      {
        id: 'popular',
        title: 'Popular',
        layout: 'cards',
        items: [
          meal({
            id: 'pk-chicken-bowl',
            name: 'Chicken & rice bowl',
            nameAr: 'وعاء دجاج وأرز',
            description: 'Slow-cooked chicken with brown rice and carrots. Ideal daily meal.',
            descriptionAr: 'دجاج مطهو ببطء مع أرز بني وجزر. وجبة يومية مثالية.',
            price: 180,
            oldPrice: 220,
            image: food,
            tags: ['Bestseller', 'Vet approved'],
          }),
          meal({
            id: 'pk-beef-stew',
            name: 'Beef stew pack',
            nameAr: 'علبة يخنة لحم',
            description: 'Hearty beef chunks with sweet potato and peas for active dogs.',
            descriptionAr: 'قطع لحم بقري مع بطاطا حلوة وبازلاء للكلاب النشطة.',
            price: 210,
            image: foodB,
            tags: ['Bestseller'],
          }),
          meal({
            id: 'pk-salmon-cat',
            name: 'Salmon kitty bowl',
            nameAr: 'وعاء سلمون للقطط',
            description: 'Flaked salmon with pumpkin puree. Gentle on sensitive tummies.',
            descriptionAr: 'سلمون مفتت مع مهروس القرع. لطيف على المعدة الحساسة.',
            price: 160,
            image: foodC,
            tags: ['Grain free'],
          }),
        ],
      },
      {
        id: 'dog',
        title: 'Dog meals',
        layout: 'rows',
        items: [
          meal({
            id: 'pk-chicken-bowl',
            name: 'Chicken & rice bowl',
            nameAr: 'وعاء دجاج وأرز',
            description: 'Slow-cooked chicken with brown rice and carrots. Ideal daily meal.',
            descriptionAr: 'دجاج مطهو ببطء مع أرز بني وجزر. وجبة يومية مثالية.',
            price: 180,
            oldPrice: 220,
            image: food,
            tags: ['Bestseller', 'Vet approved'],
          }),
          meal({
            id: 'pk-beef-stew',
            name: 'Beef stew pack',
            nameAr: 'علبة يخنة لحم',
            description: 'Hearty beef chunks with sweet potato and peas for active dogs.',
            descriptionAr: 'قطع لحم بقري مع بطاطا حلوة وبازلاء للكلاب النشطة.',
            price: 210,
            image: foodB,
            tags: ['Bestseller'],
          }),
          meal({
            id: 'pk-turkey-lite',
            name: 'Turkey light bowl',
            nameAr: 'وعاء ديك رومي خفيف',
            description: 'Lean turkey with zucchini and quinoa. Lower calorie for seniors.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 190,
            image: foodD,
            tags: ['Vet approved'],
          }),
          meal({
            id: 'pk-lamb-mix',
            name: 'Lamb garden mix',
            nameAr: 'خليط لحم ضأن بالخضار',
            description: 'Grass-fed lamb with green beans and oats. Rich aroma dogs love.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 230,
            image: foodC,
            soldOut: true,
          }),
        ],
      },
      {
        id: 'cat',
        title: 'Cat meals',
        layout: 'rows',
        items: [
          meal({
            id: 'pk-salmon-cat',
            name: 'Salmon kitty bowl',
            nameAr: 'وعاء سلمون للقطط',
            description: 'Flaked salmon with pumpkin puree. Gentle on sensitive tummies.',
            descriptionAr: 'سلمون مفتت مع مهروس القرع. لطيف على المعدة الحساسة.',
            price: 160,
            image: foodC,
            tags: ['Grain free'],
          }),
          meal({
            id: 'pk-chicken-pate',
            name: 'Chicken pâté cup',
            nameAr: 'كوب باتيه دجاج',
            description: 'Silky chicken pâté with taurine boost for indoor cats.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 140,
            image: food,
            tags: ['Vet approved'],
          }),
          meal({
            id: 'pk-tuna-flakes',
            name: 'Tuna flake bowl',
            nameAr: 'وعاء رقائق تونة',
            description: 'Ocean tuna flakes in light broth. High protein, low fillers.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 155,
            image: foodB,
            tags: ['Grain free'],
          }),
        ],
      },
      {
        id: 'treats',
        title: 'Treats',
        layout: 'rows',
        items: [
          meal({
            id: 'pk-liver-bites',
            name: 'Liver training bites',
            nameAr: 'قطع كبد للتدريب',
            description: 'Soft liver cubes for training. No artificial colors.',
            descriptionAr: 'مكعبات كبد طرية للتدريب. بدون ألوان صناعية.',
            price: 85,
            image: foodD,
            tags: ['Bestseller'],
            portions: [
              { id: 'single', label: 'Bag', priceDelta: 0 },
              { id: 'daily', label: 'Twin pack', priceDelta: 60 },
            ],
          }),
          meal({
            id: 'pk-cheese-crisp',
            name: 'Cheese crisp sticks',
            nameAr: 'عيدان جبن مقرمشة',
            description: 'Baked cheese sticks dogs crunch happily after walks.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 95,
            image: foodB,
          }),
        ],
      },
      {
        id: 'bundles',
        title: 'Bundles',
        layout: 'rows',
        items: [
          meal({
            id: 'pk-week-dog',
            name: 'Dog week bundle',
            nameAr: 'باقة أسبوع للكلاب',
            description: '7 mixed fresh meals for one medium dog. Fridge-ready packs.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 980,
            oldPrice: 1190,
            image: food,
            tags: ['Bestseller'],
            portions: [{ id: 'weekly', label: '7-day pack', priceDelta: 0 }],
          }),
          meal({
            id: 'pk-week-cat',
            name: 'Cat week bundle',
            nameAr: 'باقة أسبوع للقطط',
            description: '7 seafood and poultry meals sized for adult cats.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 790,
            image: foodC,
            tags: ['Vet approved'],
            portions: [{ id: 'weekly', label: '7-day pack', priceDelta: 0 }],
          }),
        ],
      },
    ],
  },

  'pet-mart': {
    id: 'pet-mart',
    name: 'Pet Mart Maadi',
    kind: 'store',
    verified: true,
    category: 'Pet Store',
    specialty: 'Food & accessories',
    rating: 4.6,
    reviews: 210,
    eta: '20–30 min',
    deliveryFee: '20 EGP delivery',
    deliveryFeeEgp: 20,
    minOrder: 80,
    open: true,
    closesAt: '10 PM',
    opensAt: null,
    cover: foodB,
    logo: '/photos/seller2.jpg',
    offers: ['20% off first order', 'Free delivery over 300 EGP'],
    address: '45 Road 9, Maadi, Cairo',
    mapImage: foodC,
    hours: [
      { label: 'Daily', value: '9 AM – 10 PM' },
    ],
    tabs: [
      { id: 'popular', label: 'Popular' },
      { id: 'dry', label: 'Dry food' },
      { id: 'wet', label: 'Wet food' },
      { id: 'toys', label: 'Toys' },
      { id: 'accessories', label: 'Accessories' },
      { id: 'hygiene', label: 'Hygiene' },
    ],
    sections: [
      {
        id: 'popular',
        title: 'Popular',
        layout: 'cards',
        items: [
          stock({
            id: 'pm-rc-adult',
            name: 'Royal Canin Adult',
            nameAr: 'رويال كانين للبالغين',
            description: 'Complete dry food for medium adult dogs. Digestive care formula.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 480,
            oldPrice: 560,
            image: foodB,
            tags: ['Bestseller', 'Vet approved'],
          }),
          stock({
            id: 'pm-whiskas-tuna',
            name: 'Whiskas Tuna pouch',
            nameAr: 'ويسكاس تونة',
            description: 'Savory tuna in gravy. Everyday wet meal for adult cats.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 35,
            image: foodC,
            tags: ['Bestseller'],
            weights: [
              { id: '1kg', label: '85 g', priceDelta: 0 },
              { id: '3kg', label: '12-pack', priceDelta: 320 },
              { id: '7kg', label: '24-pack', priceDelta: 620 },
            ],
          }),
          stock({
            id: 'pm-kong',
            name: 'KONG Classic',
            nameAr: 'كونج كلاسيك',
            description: 'Durable rubber chew toy. Stuff with treats for longer play.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 320,
            image: foodD,
            tags: ['Bestseller'],
            weights: [
              { id: '1kg', label: 'Small', priceDelta: 0 },
              { id: '3kg', label: 'Medium', priceDelta: 60 },
              { id: '7kg', label: 'Large', priceDelta: 120 },
            ],
          }),
        ],
      },
      {
        id: 'dry',
        title: 'Dry food',
        layout: 'rows',
        items: [
          stock({
            id: 'pm-rc-adult',
            name: 'Royal Canin Adult',
            nameAr: 'رويال كانين للبالغين',
            description: 'Complete dry food for medium adult dogs. Digestive care formula.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 480,
            oldPrice: 560,
            image: foodB,
            tags: ['Bestseller', 'Vet approved'],
          }),
          stock({
            id: 'pm-proplan',
            name: 'Pro Plan Sensitive',
            nameAr: 'برو بلان للحساسية',
            description: 'Salmon dry formula for skin and coat support.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 520,
            image: food,
            tags: ['Grain free'],
          }),
          stock({
            id: 'pm-hills',
            name: "Hill's Science Plan",
            description: 'Vet-recommended dry food for adult cats with vital nutrients.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 610,
            image: foodC,
            tags: ['Vet approved'],
            soldOut: true,
          }),
        ],
      },
      {
        id: 'wet',
        title: 'Wet food',
        layout: 'rows',
        items: [
          stock({
            id: 'pm-whiskas-tuna',
            name: 'Whiskas Tuna pouch',
            nameAr: 'ويسكاس تونة',
            description: 'Savory tuna in gravy. Everyday wet meal for adult cats.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 35,
            image: foodC,
            tags: ['Bestseller'],
            weights: [
              { id: '1kg', label: '85 g', priceDelta: 0 },
              { id: '3kg', label: '12-pack', priceDelta: 320 },
              { id: '7kg', label: '24-pack', priceDelta: 620 },
            ],
          }),
          stock({
            id: 'pm-cesar',
            name: 'Cesar Classic tray',
            nameAr: 'سيزار كلاسيك',
            description: 'Chicken and vegetables in a soft pâté dogs finish fast.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 45,
            image: foodD,
            weights: [
              { id: '1kg', label: '150 g', priceDelta: 0 },
              { id: '3kg', label: '6-pack', priceDelta: 200 },
              { id: '7kg', label: '12-pack', priceDelta: 380 },
            ],
          }),
        ],
      },
      {
        id: 'toys',
        title: 'Toys',
        layout: 'rows',
        items: [
          stock({
            id: 'pm-kong',
            name: 'KONG Classic',
            nameAr: 'كونج كلاسيك',
            description: 'Durable rubber chew toy. Stuff with treats for longer play.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 320,
            image: foodD,
            tags: ['Bestseller'],
            weights: [
              { id: '1kg', label: 'Small', priceDelta: 0 },
              { id: '3kg', label: 'Medium', priceDelta: 60 },
              { id: '7kg', label: 'Large', priceDelta: 120 },
            ],
          }),
          stock({
            id: 'pm-wand',
            name: 'Feather wand',
            nameAr: 'عصا ريش',
            description: 'Interactive wand with replaceable feathers for indoor cats.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 110,
            image: foodB,
            weights: [{ id: '1kg', label: 'One size', priceDelta: 0 }],
          }),
        ],
      },
      {
        id: 'accessories',
        title: 'Accessories',
        layout: 'rows',
        items: [
          stock({
            id: 'pm-bowl-set',
            name: 'Steel bowl set',
            nameAr: 'طقم أطباق استانلس',
            description: 'Non-slip double bowl set for food and water.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 260,
            image: food,
            weights: [
              { id: '1kg', label: 'Small', priceDelta: 0 },
              { id: '3kg', label: 'Large', priceDelta: 80 },
            ],
          }),
          stock({
            id: 'pm-leash',
            name: 'Reflective leash',
            nameAr: 'مقود عاكس',
            description: '2 m padded leash with night-safe reflective stitch.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 180,
            image: foodC,
            weights: [{ id: '1kg', label: 'Standard', priceDelta: 0 }],
          }),
        ],
      },
      {
        id: 'hygiene',
        title: 'Hygiene',
        layout: 'rows',
        items: [
          stock({
            id: 'pm-litter',
            name: 'Clumping litter',
            nameAr: 'رمل متكتل',
            description: 'Low-dust clumping litter with light fresh scent.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 160,
            image: foodD,
            tags: ['Bestseller'],
          }),
          stock({
            id: 'pm-shampoo',
            name: 'Oatmeal shampoo',
            nameAr: 'شامبو شوفان',
            description: 'Gentle wash for itchy coats. Tear-free formula.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 145,
            image: foodB,
            tags: ['Vet approved'],
            weights: [
              { id: '1kg', label: '250 ml', priceDelta: 0 },
              { id: '3kg', label: '500 ml', priceDelta: 90 },
            ],
          }),
        ],
      },
    ],
  },

  'royal-kennels': {
    id: 'royal-kennels',
    name: 'Royal Kennels Supply',
    kind: 'store',
    verified: true,
    category: 'Pet Store',
    specialty: 'Bulk kennel food',
    rating: 4.7,
    reviews: 148,
    eta: '35–45 min',
    deliveryFee: '25 EGP delivery',
    deliveryFeeEgp: 25,
    minOrder: 150,
    open: false,
    closesAt: '9 PM',
    opensAt: 'Opens at 9 AM',
    cover: foodC,
    logo: '/photos/seller3.jpg',
    offers: ['Free delivery over 300 EGP'],
    address: 'Kennel Rd., New Cairo',
    mapImage: food,
    hours: [
      { label: 'Sat–Thu', value: '9 AM – 9 PM' },
      { label: 'Friday', value: 'Closed' },
    ],
    tabs: [
      { id: 'popular', label: 'Popular' },
      { id: 'food', label: 'Food' },
      { id: 'beds', label: 'Beds & crates' },
      { id: 'supplements', label: 'Supplements' },
    ],
    sections: [
      {
        id: 'popular',
        title: 'Popular',
        layout: 'cards',
        items: [
          stock({
            id: 'rk-bulk-kibble',
            name: 'Kennel kibble sack',
            nameAr: 'شوال طعام للكينل',
            description: 'High-energy dry food formulated for boarding kennels.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 890,
            oldPrice: 990,
            image: foodC,
            tags: ['Bestseller'],
            weights: [
              { id: '1kg', label: '5 kg', priceDelta: 0 },
              { id: '3kg', label: '15 kg', priceDelta: 1100 },
              { id: '7kg', label: '25 kg', priceDelta: 1900 },
            ],
          }),
          stock({
            id: 'rk-ortho-bed',
            name: 'Orthopedic kennel bed',
            nameAr: 'سرير عظام للكينل',
            description: 'Washable bolster bed that fits standard indoor crates.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 740,
            image: foodD,
            tags: ['Vet approved'],
            weights: [
              { id: '1kg', label: 'M', priceDelta: 0 },
              { id: '3kg', label: 'L', priceDelta: 120 },
              { id: '7kg', label: 'XL', priceDelta: 220 },
            ],
          }),
          stock({
            id: 'rk-joint',
            name: 'Joint care chews',
            nameAr: 'مضغات لصحة المفاصل',
            description: 'Glucosamine chews for senior and working dogs.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 360,
            image: foodB,
            tags: ['Vet approved'],
            weights: [
              { id: '1kg', label: '30 pcs', priceDelta: 0 },
              { id: '3kg', label: '60 pcs', priceDelta: 280 },
            ],
          }),
        ],
      },
      {
        id: 'food',
        title: 'Food',
        layout: 'rows',
        items: [
          stock({
            id: 'rk-bulk-kibble',
            name: 'Kennel kibble sack',
            nameAr: 'شوال طعام للكينل',
            description: 'High-energy dry food formulated for boarding kennels.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 890,
            oldPrice: 990,
            image: foodC,
            tags: ['Bestseller'],
            weights: [
              { id: '1kg', label: '5 kg', priceDelta: 0 },
              { id: '3kg', label: '15 kg', priceDelta: 1100 },
              { id: '7kg', label: '25 kg', priceDelta: 1900 },
            ],
          }),
          stock({
            id: 'rk-puppy-mix',
            name: 'Puppy growth mix',
            nameAr: 'خليط نمو للجِراء',
            description: 'Calcium-balanced kibble for growing kennel puppies.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 760,
            image: food,
            tags: ['Vet approved'],
            weights: [
              { id: '1kg', label: '5 kg', priceDelta: 0 },
              { id: '3kg', label: '15 kg', priceDelta: 980 },
            ],
          }),
          stock({
            id: 'rk-wet-tray',
            name: 'Bulk wet trays',
            nameAr: 'صواني رطبة بالجملة',
            description: 'Case of wet trays for picky boarders and recovery dogs.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 540,
            image: foodB,
            soldOut: true,
            weights: [
              { id: '1kg', label: '12 trays', priceDelta: 0 },
              { id: '3kg', label: '24 trays', priceDelta: 480 },
            ],
          }),
        ],
      },
      {
        id: 'beds',
        title: 'Beds & crates',
        layout: 'rows',
        items: [
          stock({
            id: 'rk-ortho-bed',
            name: 'Orthopedic kennel bed',
            nameAr: 'سرير عظام للكينل',
            description: 'Washable bolster bed that fits standard indoor crates.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 740,
            image: foodD,
            tags: ['Vet approved'],
            weights: [
              { id: '1kg', label: 'M', priceDelta: 0 },
              { id: '3kg', label: 'L', priceDelta: 120 },
              { id: '7kg', label: 'XL', priceDelta: 220 },
            ],
          }),
          stock({
            id: 'rk-crate',
            name: 'Folding wire crate',
            nameAr: 'قفص سلكي قابل للطي',
            description: 'Double-door crate with tray. Easy to sanitize between stays.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 1250,
            image: foodC,
            weights: [
              { id: '1kg', label: '30"', priceDelta: 0 },
              { id: '3kg', label: '36"', priceDelta: 200 },
              { id: '7kg', label: '42"', priceDelta: 380 },
            ],
          }),
        ],
      },
      {
        id: 'supplements',
        title: 'Supplements',
        layout: 'rows',
        items: [
          stock({
            id: 'rk-joint',
            name: 'Joint care chews',
            nameAr: 'مضغات لصحة المفاصل',
            description: 'Glucosamine chews for senior and working dogs.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 360,
            image: foodB,
            tags: ['Vet approved'],
            weights: [
              { id: '1kg', label: '30 pcs', priceDelta: 0 },
              { id: '3kg', label: '60 pcs', priceDelta: 280 },
            ],
          }),
          stock({
            id: 'rk-probiotic',
            name: 'Gut probiotic powder',
            nameAr: 'مسحوق بروبيوتيك للهضم',
            description: 'Daily scoop for digestion during boarding transitions.',
            descriptionAr: 'تفاصيل المنتج متوفرة بالعربية قريبًا.',
            price: 290,
            image: food,
            tags: ['Grain free'],
            weights: [
              { id: '1kg', label: '150 g', priceDelta: 0 },
              { id: '3kg', label: '300 g', priceDelta: 180 },
            ],
          }),
        ],
      },
    ],
  },
  'nile-pharmacy': {
    id: 'nile-pharmacy',
    name: 'Nile Pet Pharmacy',
    kind: 'pharmacy',
    vendorType: 'pharmacy',
    verified: true,
    category: 'Pharmacy',
    specialty: 'Pet medicines & care',
    rating: 4.7,
    reviews: 98,
    eta: '30–45 min',
    deliveryFee: '20 EGP delivery',
    deliveryFeeEgp: 20,
    minOrder: 50,
    open: true,
    closesAt: '10 PM',
    opensAt: null,
    cover: foodC,
    logo: '/photos/seller2.jpg',
    offers: ['Rx review in 15 min'],
    address: '22 Road 9, Maadi, Cairo',
    mapImage: foodB,
    hours: [
      { label: 'Sat–Thu', value: '9 AM – 10 PM' },
      { label: 'Friday', value: '12 PM – 10 PM' },
    ],
    tabs: [
      { id: 'rx', label: 'Prescription' },
      { id: 'otc', label: 'OTC' },
      { id: 'care', label: 'Care' },
    ],
    sections: [
      {
        id: 'rx',
        title: 'Prescription',
        layout: 'cards',
        items: [
          stock({
            id: 'np-amox',
            name: 'Amoxicillin 250mg',
            price: 180,
            image: foodC,
            tags: ['Rx'],
            requiresPrescription: true,
          }),
          stock({
            id: 'np-ear',
            name: 'Ear drops',
            price: 95,
            image: foodB,
            tags: ['Rx'],
            requiresPrescription: true,
          }),
        ],
      },
      {
        id: 'otc',
        title: 'OTC',
        layout: 'cards',
        items: [
          stock({
            id: 'np-flea',
            name: 'Flea spot-on',
            price: 320,
            image: food,
            tags: ['OTC'],
          }),
          stock({
            id: 'np-vit',
            name: 'Joint vitamins',
            price: 210,
            image: foodD,
            tags: ['OTC'],
          }),
        ],
      },
      {
        id: 'care',
        title: 'Care',
        layout: 'cards',
        items: [
          stock({
            id: 'np-flea',
            name: 'Flea spot-on',
            price: 320,
            image: food,
          }),
        ],
      },
    ],
  },
  'nilegold-kennel': {
    id: 'nilegold-kennel',
    name: 'Nile Gold Kennels',
    kind: 'kennel',
    vendorType: 'kennel',
    verified: false,
    category: 'Kennel',
    specialty: 'Golden & Labrador puppies',
    rating: 4.9,
    reviews: 64,
    eta: null,
    deliveryFee: null,
    deliveryFeeEgp: 0,
    minOrder: 0,
    open: true,
    closesAt: '6 PM',
    opensAt: null,
    cover: '/photos/feature-pup.jpg',
    logo: '/photos/buddy.jpg',
    offers: [],
    address: 'Street 9, Zahraa Maadi, Cairo',
    mapImage: '/photos/feature-pup.jpg',
    hours: [
      { label: 'Sat–Thu', value: '10 AM – 6 PM' },
      { label: 'Friday', value: '12 PM – 5 PM' },
    ],
    tabs: [],
    sections: [],
  },
}

const STORE_ALIASES = { 'vet-pharma': 'nile-pharmacy' }

let storeEnhancer = null

/** Customer Order Now overlay (vendor settings/status/stock). Registered by orderBridge.js */
export function registerStoreEnhancer(fn) {
  storeEnhancer = fn
}

/** Raw seed store (no vendor overlay). */
export function getStoreSeed(id) {
  const resolved = STORE_ALIASES[id] || id
  const seed = storeDetails[resolved] || storeDetails[id] || null
  return seed ? { ...seed, id: resolved } : null
}

export function getStore(id) {
  if (useLiveBackend()) {
    return (
      queryClient.getQueryData(storeQueryKey(id)) ||
      (queryClient.getQueryData(storesQueryKey({})) || []).find(
        (s) => s.id === id || s.slug === id || s.uuid === id,
      ) ||
      null
    )
  }
  const seed = getStoreSeed(id)
  if (!seed) return null
  if (typeof storeEnhancer === 'function') {
    try {
      return storeEnhancer(seed)
    } catch {
      return seed
    }
  }
  return seed
}

export function getStoreReviews(id) {
  const store = getStore(id)
  if (!store) return []
  return getReviewsFor('store', id).map((review) => ({
    id: review.id,
    name: review.name,
    avatar: review.avatar,
    rating: review.rating,
    date: review.date,
    text: review.text || (review.tags?.length ? review.tags.join(' · ') : ''),
    tags: review.tags || [],
    photos: review.photos || [],
    anonymous: Boolean(review.anonymous),
    reply: review.reply || null,
    replyFrom: review.replyFrom || (review.reply ? id : null),
    storeName: store.name,
  }))
}

export function getStoreProduct(storeId, productId) {
  const store = getStore(storeId)
  if (!store) return null
  for (const section of store.sections) {
    const item = section.items.find((entry) => entry.id === productId)
    if (item) return item
  }
  return null
}

export function getStoreSuggestions(storeId, excludeIds = [], limit = 6) {
  const store = getStore(storeId)
  if (!store) return []
  const seen = new Set(excludeIds)
  const list = []
  for (const section of store.sections) {
    for (const item of section.items) {
      if (seen.has(item.id) || item.soldOut) continue
      seen.add(item.id)
      list.push(item)
      if (list.length >= limit) return list
    }
  }
  return list
}

export function formatProductOptions(product, options = {}) {
  if (!product || !options) return ''
  const labels = []
  if (options.petSize) labels.push(options.petSize)
  if (options.protein) labels.push(options.protein)
  if (options.portion) {
    const portion = product.portions?.find((p) => p.id === options.portion)
    labels.push(portion?.label || options.portion)
  }
  if (options.weight) {
    const weight = product.weights?.find((w) => w.id === options.weight)
    labels.push(weight?.label || options.weight)
  }
  return labels.join(' · ')
}

export function getHomeStores() {
  return ['paws-kitchen', 'pet-mart', 'nile-pharmacy']
    .map((id) => {
      const store = getStore(id)
      if (!store) return null
      return {
        id: store.id,
        name: store.name,
        category: store.category,
        specialty: store.specialty,
        rating: store.rating,
        eta: store.eta,
        cover: store.cover,
        logo: store.logo,
        open: store.open,
        verified: store.verified,
        busy: store.busy,
        deliveryAreas: store.deliveryAreas || [],
        closedBanner: store.closedBanner || '',
      }
    })
    .filter(Boolean)
}

export const cartPromos = [
  {
    code: 'FIRST20',
    label: 'FIRST20 · −20%',
    type: 'percent',
    value: 20,
  },
  {
    code: 'PETZE30',
    label: 'PETZE30 · −30 EGP',
    type: 'fixed',
    value: 30,
  },
]

export const SERVICE_FEE_EGP = 5
