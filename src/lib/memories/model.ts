import type { TimelineEvent, TimelinePhoto } from '../../types/database'

export type MemoryEvent = TimelineEvent & { timelineName: string }
export type MemoryPhoto = TimelinePhoto & { event: MemoryEvent }

export function placeKey(value: string) {
  return value.trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleLowerCase('pt-BR')
}

export function memoryPlaces(events: MemoryEvent[]) {
  const places = new Map<string, { name: string; events: MemoryEvent[] }>()
  for (const event of events) {
    if (!event.location_name?.trim()) continue
    const key = placeKey(event.location_name)
    const location = places.get(key) ?? { name: event.location_name.trim(), events: [] }
    location.events.push(event)
    places.set(key, location)
  }
  return [...places.values()].sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name, 'pt-BR'))
}

export function recap(events: MemoryEvent[], photoCount: number | null) {
  const months = Array<number>(12).fill(0)
  const categories = new Map<string, number>()
  for (const event of events) {
    const month = Number(event.event_date.slice(5, 7))
    if (Number.isInteger(month) && month >= 1 && month <= 12) months[month - 1]++
    const category = event.category || 'Sem categoria'
    categories.set(category, (categories.get(category) ?? 0) + 1)
  }
  return { events: events.length, photos: photoCount, locations: memoryPlaces(events).length, months,
    categories: [...categories.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')) }
}

export function filterMemoryPhotos(photos: MemoryPhoto[], search: string, favorites: Set<string>, favoritesOnly: boolean, month: string | null) {
  const needle = placeKey(search)
  return photos.filter(photo => (!favoritesOnly || favorites.has(photo.id))
    && (!month || photo.event.event_date.slice(5, 7) === month)
    && (!needle || placeKey([photo.event.title, photo.event.location_name, photo.event.category, photo.caption, photo.event.timelineName].filter(Boolean).join(' ')).includes(needle)))
}
