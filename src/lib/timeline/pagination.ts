import type { TimelineCursor, TimelineFilters } from '../../types/timeline'
import type { TimelineEvent } from '../../types/database'

export type DateRange = { from?: string; until?: string }

export const compareTimelineEvents = (a: Pick<TimelineEvent, 'event_date' | 'id'>, b: Pick<TimelineEvent, 'event_date' | 'id'>) =>
  (a.event_date === b.event_date ? 0 : a.event_date < b.event_date ? -1 : 1) ||
  (a.id === b.id ? 0 : a.id < b.id ? -1 : 1)

const yearKey = (year: number) => String(year).padStart(4, '0')
const monthKey = (year: number, month: number) => `${yearKey(year)}-${String(month).padStart(2, '0')}-01`

export function timelineDateRanges(filters: TimelineFilters, years: number[]): DateRange[] {
  if (filters.year === null && filters.month === null) return [{}]
  const selectedYears = filters.year === null ? years : [filters.year]
  return selectedYears.map(year => filters.month === null
    ? { from: monthKey(year, 1), until: monthKey(year + 1, 1) }
    : {
      from: monthKey(year, filters.month),
      until: filters.month === 12 ? monthKey(year + 1, 1) : monthKey(year, filters.month + 1),
    })
}

export function rangeCanFollowCursor(range: DateRange, cursor: TimelineCursor | null | undefined, order: TimelineFilters['sortOrder']) {
  if (!cursor) return true
  return order === 'asc' ? !range.until || range.until > cursor.eventDate : !range.from || range.from <= cursor.eventDate
}

/** All input streams contain their first pageSize + 1 rows after the same global
 * cursor. None can contribute more than pageSize rows to the merged page. */
export function mergeTimelinePage<T extends Pick<TimelineEvent, 'event_date' | 'id'>>(groups: T[][], pageSize: number, order: TimelineFilters['sortOrder']) {
  const direction = order === 'asc' ? 1 : -1
  const rows = [...new Map(groups.flat().map(row => [row.id, row])).values()].sort((a, b) => compareTimelineEvents(a, b) * direction)
  const items = rows.slice(0, pageSize)
  const last = items.at(-1)
  const nextCursor = rows.length > pageSize && last ? { eventDate: last.event_date, id: last.id } : null
  return { items, nextCursor }
}
