import type { EventTimelineDestination } from '../../types/timeline'

/** Dates in the event form are civil dates, not UTC instants. */
export function eventDateMonthKey(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(`${value}T12:00:00`)
  if (!Number.isFinite(date.getTime()) || date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return null
  return value.slice(0, 7)
}

/** Mantine's fallback parser may interpret slash-separated dates as US dates.
 * Parse the actual Brazilian display format without relying on Date.parse. */
export function parseEventDateInput(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim())
  const date = match ? `${match[3]}-${match[2]}-${match[1]}` : value.trim()
  return eventDateMonthKey(date) ? date : null
}

export function timelineMonthKey(createdAt: string): string | null {
  // Use the same local-calendar interpretation of created_at as the dashboard.
  const date = new Date(createdAt)
  if (!Number.isFinite(date.getTime())) return null
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export type LinkedTimelineOption = EventTimelineDestination & { existingOutsidePeriod: boolean }

export function linkedTimelinesForEventDate(
  timelines: EventTimelineDestination[],
  eventDate: string,
  existing?: { coupleId: string; eventDate: string },
): LinkedTimelineOption[] {
  const period = eventDateMonthKey(eventDate)
  if (period === null) return []
  return timelines.filter(timeline => timeline.parent_id !== null).flatMap<LinkedTimelineOption>(timeline => {
    if (timelineMonthKey(timeline.created_at) === period) return [{ ...timeline, existingOutsidePeriod: false }]
    // An older event can already be linked outside its creation month. Keep
    // that association available on edits within the original event period;
    // do not expose other out-of-period timelines or silently move old events.
    if (existing?.coupleId === timeline.id && eventDateMonthKey(existing.eventDate) === period) {
      return [{ ...timeline, existingOutsidePeriod: true }]
    }
    return []
  })
}
