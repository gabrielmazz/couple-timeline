import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import { getCalendarEntryDate } from '../calendar/recurrence'
import type { CoupleCalendarEntry } from '../../types/database'

export function localDate(date = new Date()) {
  return `${String(date.getFullYear()).padStart(4,'0')}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
export function daysFrom(date: Date, days: number) {
  return localDate(new Date(date.getFullYear(), date.getMonth(), date.getDate()+days, 12))
}
export type UpcomingEntry = CoupleCalendarEntry & { occurrence: string }
export function upcomingOccurrences(entries: CoupleCalendarEntry[], now = new Date(), horizon = 30): UpcomingEntry[] {
  const today = localDate(now), end = daysFrom(now, horizon)
  const occurrences = entries.flatMap(entry => {
    const dates = [now.getFullYear(), now.getFullYear()+1].map(year => getCalendarEntryDate(entry, year)).filter((value): value is string => !!value && value >= today && value <= end)
    return dates.map(occurrence => ({ ...entry, occurrence }))
  })
  return occurrences.sort((a,b) => a.occurrence.localeCompare(b.occurrence) || String(a.event_time ?? '99').localeCompare(String(b.event_time ?? '99')))
}
function read<T>(snap: { docs: { data: () => unknown; id: string }[] }) {
  return snap.docs.map(d => ({ ...d.data() as T, id: d.id }))
}
export async function fetchUpcomingEntries(rootId: string, now = new Date()) {
  const c = collection(firestore,'couple_calendar_entries')
  const [dated, recurring] = await Promise.all([
    getDocs(query(c, where('couple_id','==',rootId), where('event_date','>=',localDate(now)), where('event_date','<=',daysFrom(now,30)), orderBy('event_date'), limit(40))),
    getDocs(query(c, where('couple_id','==',rootId), where('recurrence','==','yearly'), limit(40))),
  ])
  const entries = [...new Map([...read<CoupleCalendarEntry>(dated), ...read<CoupleCalendarEntry>(recurring)].map(e => [e.id,e])).values()]
  return { entries: upcomingOccurrences(entries,now), truncated: dated.size===40 || recurring.size===40 }
}
