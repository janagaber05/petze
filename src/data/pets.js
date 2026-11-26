export const petOwner = {
  name: 'Jana Gaber',
  phone: '+20 114 112 0002',
  avatar: '/photos/avatar.jpg',
  verified: true,
}

export const pets = [
  {
    id: 'luna',
    name: 'Luna',
    breed: 'Siberian Husky',
    gender: 'Female',
    ageMonths: 24,
    weight: '18 kg',
    microchip: true,
    microchipNo: '985 112 004 567 890',
    birthday: '12 Mar 2024',
    color: 'Black & white',
    neutered: true,
    photo: '/photos/husky1.jpg',
    avatar: '/photos/luna-face.jpg',
    bio: "Luna is a playful husky who loves morning walks along the Nile and stealing socks. She's great with kids and always ready for a run.",
    personality: ['Friendly', 'Energetic', 'Good with kids'],
    allergies: ['Chicken', 'Pollen'],
    conditions: ['Seasonal allergies'],
    nextUp: {
      title: 'Rabies booster',
      titleAr: 'جرعة داء الكلب',
      dateMs: new Date(new Date().getFullYear(), 10, 12).getTime(),
      doctor: 'Dr. Hana Karim',
      doctorAr: 'د. هناء كريم',
      meta: '12 Nov · Dr. Hana Karim',
    },
    vaccinations: [
      { id: 'v1', name: 'Rabies', date: '12 Nov 2025', status: 'due' },
      { id: 'v2', name: 'DHPP', date: '2 Aug 2025', status: 'done' },
      { id: 'v3', name: 'Bordetella', date: '18 Jan 2025', status: 'done' },
      { id: 'v4', name: 'Leptospirosis', date: '4 Oct 2024', status: 'overdue' },
    ],
    weights: [
      { month: 'May', kg: 16.8 },
      { month: 'Jun', kg: 17.1 },
      { month: 'Jul', kg: 17.4 },
      { month: 'Aug', kg: 17.6 },
      { month: 'Sep', kg: 17.9 },
      { month: 'Oct', kg: 18.0 },
    ],
    history: [
      {
        id: 'h1',
        date: '2 Aug 2025',
        type: 'Vaccination',
        vet: 'Dr. Hana Karim',
        verified: true,
        note: 'DHPP booster — all clear.',
      },
      {
        id: 'h2',
        date: '14 May 2025',
        type: 'Check-up',
        vet: 'Dr. Ahmed Samir',
        verified: true,
        note: 'Healthy weight, coat looking great.',
      },
      {
        id: 'h3',
        date: '18 Jan 2025',
        type: 'Vaccination',
        vet: 'Dr. Hana Karim',
        verified: true,
        note: 'Bordetella given before kennel stay.',
      },
    ],
    documents: [
      {
        id: 'd1',
        title: 'Vaccination card',
        date: '2 Aug 2025',
        type: 'pdf',
        preview: '/photos/clinic1.jpg',
      },
      {
        id: 'd2',
        title: 'Adoption certificate',
        date: '12 Mar 2024',
        type: 'image',
        preview: '/photos/luna.jpg',
      },
      {
        id: 'd3',
        title: 'Microchip certificate',
        date: '20 Mar 2024',
        type: 'pdf',
        preview: '/photos/clinic2.jpg',
      },
    ],
  },
  {
    id: 'max',
    name: 'Max',
    breed: 'Golden Retriever',
    gender: 'Male',
    ageMonths: 36,
    weight: '28 kg',
    microchip: true,
    microchipNo: '985 112 009 221 334',
    birthday: '8 Jun 2023',
    color: 'Golden',
    neutered: true,
    photo: '/photos/max.jpg',
    avatar: '/photos/max.jpg',
    bio: 'Max is a gentle giant who lives for belly rubs and beach days. Calm at home, unstoppable when a ball appears.',
    personality: ['Gentle', 'Loyal', 'Foodie'],
    allergies: [],
    conditions: [],
    nextUp: null,
    vaccinations: [],
    weights: [
      { month: 'May', kg: 27.2 },
      { month: 'Jun', kg: 27.4 },
      { month: 'Jul', kg: 27.6 },
      { month: 'Aug', kg: 27.8 },
      { month: 'Sep', kg: 28.0 },
      { month: 'Oct', kg: 28.0 },
    ],
    history: [],
    documents: [
      {
        id: 'd1',
        title: 'Microchip certificate',
        date: '15 Jun 2023',
        type: 'pdf',
        preview: '/photos/clinic3.jpg',
      },
    ],
  },
]

export function getPet(id) {
  return pets.find((pet) => pet.id === id) || null
}

export function getPetSummaries() {
  return pets.map((pet) => ({
    id: pet.id,
    name: pet.name,
    breed: pet.breed,
    ageMonths: pet.ageMonths,
    photo: pet.avatar || pet.photo,
    species: /cat|persian|siamese/i.test(pet.breed || '') ? 'Cat' : 'Dog',
    weightKg: Number(String(pet.weight || '').replace(/[^\d.]/g, '')) || 0,
    vaccinesOk:
      pet.vaccinations.length > 0 && pet.vaccinations.every((v) => v.status === 'done'),
  }))
}
