import { AREAS } from '../utils/areas.js'

const STORAGE_KEY = 'petze.selectedArea'
const listeners = new Set()

export const cairoGizaAreas = AREAS.filter((a) => a.id !== 'digla' && a.id !== 'cairo').map(
  (a) => a.en,
)

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return 'Cairo'
    const parsed = JSON.parse(raw)
    return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : 'Cairo'
  } catch {
    return 'Cairo'
  }
}

let selectedArea = readStored()

const snapshots = {
  area: selectedArea,
}

function rebuild() {
  snapshots.area = selectedArea
}

function notify() {
  rebuild()
  listeners.forEach((listener) => listener())
}

export function subscribeLocation(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSelectedArea() {
  return snapshots.area
}

export function setSelectedArea(area) {
  const next = String(area || '').trim() || 'Cairo'
  if (next === selectedArea) return selectedArea
  selectedArea = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedArea))
  } catch {
    // ignore
  }
  notify()
  return selectedArea
}

rebuild()
