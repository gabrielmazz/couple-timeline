import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import { getGoalsRootId } from '../goals/actions'
import { getCalendarEntryDate } from '../calendar/recurrence'
import type { YearlyGoal } from '../goals/model'
import type { CoupleCalendarEntry, CoupleMonthlyPlan, TimelineEvent } from '../../types/database'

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
export async function fetchMonthOverview(rootId: string, timelineIds: string[], now = new Date()) {
  if (await getGoalsRootId() !== rootId) throw new Error('Sem acesso ao planejamento do casal.')
  const monthStart = localDate(now).slice(0,7)+'-01'
  const oldStart = `${now.getFullYear()-1}-${monthStart.slice(5)}`
  const oldEnd = localDate(new Date(now.getFullYear()-1,now.getMonth()+1,1,12))
  const [goals, plans, calendar, ...memories] = await Promise.all([
    getDocs(query(collection(firestore,'couple_yearly_goals'),where('couple_id','==',rootId),where('year','==',now.getFullYear()),limit(51))),
    getDocs(query(collection(firestore,'couple_monthly_plans'),where('couple_id','==',rootId),where('month_start','==',monthStart),limit(31))),
    fetchUpcomingEntries(rootId,now),
    ...[...new Set([rootId,...timelineIds])].slice(0,6).map(id => getDocs(query(collection(firestore,'timeline_events'),where('couple_id','==',id),where('event_date','>=',oldStart),where('event_date','<',oldEnd),orderBy('event_date'),limit(1)))),
  ])
  const memory = memories.flatMap(read<TimelineEvent>).sort((a,b) => a.event_date.localeCompare(b.event_date))[0] ?? null
  return {
    goals: read<YearlyGoal>(goals).slice(0,50), goalsTruncated:goals.size > 50,
    plans: read<CoupleMonthlyPlan>(plans).slice(0,30), plansTruncated:plans.size > 30,
    upcoming:calendar.entries, upcomingTruncated:calendar.truncated, memory,
  }
}
