/**
 * Pets facade — mock seeds (default) or live Pet Profile Hub via pets.service.
 */
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as PetsService from '../services/pets.service.js'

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

export const petsQueryKey = ['pets']
export const petQueryKey = (id) => ['pet', id]

export function petRouteId(pet) {
  if (!pet) return ''
  return pet.slug || pet.id
}

/** Sync mock lookup; live callers should use fetchPet / useQuery. */
export function getPet(id) {
  if (useLiveBackend()) {
    const cached =
      queryClient.getQueryData(petQueryKey(id)) ||
      (queryClient.getQueryData(petsQueryKey) || []).find(
        (p) => p.id === id || p.slug === id,
      )
    if (cached && cached.vaccinations) return cached
    return null
  }
  return pets.find((pet) => pet.id === id) || null
}

export function getPetSummaries() {
  if (useLiveBackend()) {
    return queryClient.getQueryData(petsQueryKey) || []
  }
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

export async function fetchPetSummaries(locale = 'en') {
  if (!useLiveBackend()) return getPetSummaries()
  return PetsService.listMyPets({ locale })
}

export async function fetchPet(id, locale = 'en') {
  if (!useLiveBackend()) return getPet(id)
  return PetsService.getPet(id, { locale })
}

export async function fetchPetOwner() {
  if (!useLiveBackend()) return petOwner
  return PetsService.getPetOwnerCard()
}

export async function createPet(input) {
  if (!useLiveBackend()) {
    const id = String(input.name || 'pet')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
    const pet = {
      id,
      slug: id,
      name: input.name,
      breed: input.breed || '',
      gender: input.gender || 'Female',
      ageMonths: 0,
      weight: input.weight ? `${input.weight} kg` : '',
      microchip: Boolean(input.microchip),
      microchipNo: input.microchipNo || '',
      birthday: input.birthday || '',
      color: input.color || '',
      neutered: Boolean(input.neutered),
      photo: input.photo || '',
      avatar: input.photo || '',
      bio: input.bio || '',
      personality: [],
      allergies: input.allergies || [],
      conditions: [],
      nextUp: null,
      vaccinations: [],
      weights: [],
      history: [],
      documents: [],
    }
    pets.push(pet)
    return pet
  }
  const pet = await PetsService.createPet(input)
  await invalidatePets(pet)
  return pet
}

export async function updatePet(id, patch) {
  if (!useLiveBackend()) {
    const pet = getPet(id)
    if (!pet) throw new Error('pet_not_found')
    Object.assign(pet, patch)
    if (patch.weight != null && !String(patch.weight).includes('kg')) {
      pet.weight = `${patch.weight} kg`
    }
    return pet
  }
  const pet = await PetsService.updatePet(id, patch)
  await invalidatePets(pet)
  return pet
}

export async function deletePet(id) {
  if (!useLiveBackend()) {
    const idx = pets.findIndex((p) => p.id === id)
    if (idx >= 0) pets.splice(idx, 1)
    return { ok: true }
  }
  const result = await PetsService.deletePet(id)
  await queryClient.invalidateQueries({ queryKey: petsQueryKey })
  await queryClient.removeQueries({ queryKey: petQueryKey(id) })
  return result
}

export async function addVaccination(petId, input) {
  if (!useLiveBackend()) return { ok: true }
  const row = await PetsService.addVaccination(petId, input)
  await invalidatePetId(petId)
  return row
}

export async function addWeight(petId, input) {
  if (!useLiveBackend()) return { ok: true }
  const row = await PetsService.addWeight(petId, input)
  await invalidatePetId(petId)
  return row
}

export async function addMedicalHistory(petId, input) {
  if (!useLiveBackend()) return { ok: true }
  const row = await PetsService.addMedicalHistory(petId, input)
  await invalidatePetId(petId)
  return row
}

export async function updateMedicalHistory(id, petId, patch) {
  if (!useLiveBackend()) return { ok: true }
  try {
    const row = await PetsService.updateMedicalHistory(id, patch)
    if (petId) await invalidatePetId(petId)
    return row
  } catch (err) {
    if (err?.message === PetsService.VERIFIED_HISTORY_EDIT_ERROR) throw err
    throw err
  }
}

export async function requestRecordVerification(recordId, providerId, petId) {
  if (!useLiveBackend()) return { ok: true }
  const row = await PetsService.requestRecordVerification(recordId, providerId)
  if (petId) await invalidatePetId(petId)
  return row
}

export async function cancelRecordVerification(recordId, petId) {
  if (!useLiveBackend()) return { ok: true }
  const row = await PetsService.cancelRecordVerification(recordId)
  if (petId) await invalidatePetId(petId)
  return row
}

export { VERIFIED_HISTORY_EDIT_ERROR, PENDING_VERIFY_EDIT_ERROR } from '../services/pets.service.js'

export async function addDocument(petId, input) {
  if (!useLiveBackend()) return { ok: true }
  const row = await PetsService.addDocument(petId, input)
  await invalidatePetId(petId)
  return row
}

async function invalidatePetId(petId) {
  await queryClient.invalidateQueries({ queryKey: petsQueryKey })
  await queryClient.invalidateQueries({ queryKey: petQueryKey(petId) })
}

async function invalidatePets(pet) {
  await queryClient.invalidateQueries({ queryKey: petsQueryKey })
  if (pet?.id) await queryClient.invalidateQueries({ queryKey: petQueryKey(pet.id) })
  if (pet?.slug) await queryClient.invalidateQueries({ queryKey: petQueryKey(pet.slug) })
}
