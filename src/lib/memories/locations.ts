export type Coordinates = { latitude: number; longitude: number }
export type MemoryLocation = Coordinates & { event_id: string }

export function validCoordinates(latitude: unknown, longitude: unknown): boolean {
  return typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180
}

export function parseCoordinates(latitude: string, longitude: string): Coordinates | null {
  if (!latitude.trim() || !longitude.trim()) return null
  const lat = Number(latitude.trim().replace(',', '.'))
  const lng = Number(longitude.trim().replace(',', '.'))
  return validCoordinates(lat, lng) ? { latitude: lat, longitude: lng } : null
}

/** MapLibre uses Mercator, so bound only the display latitude (not the stored value). */
export function displayCoordinates(point: Coordinates): [number, number] {
  return [point.longitude, Math.min(85.051129, Math.max(-85.051129, point.latitude))]
}
