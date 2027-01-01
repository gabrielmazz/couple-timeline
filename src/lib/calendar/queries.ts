import { collection, doc, getDoc, getDocs, onSnapshot, query, where } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import { getUserTimelineContext } from '../timeline/queries'
import type { Couple, CoupleCalendarEntry, CoupleMember, Profile, TimelineEvent } from '../../types/database'
import type { CalendarMember, CalendarPageData, CalendarTimelineEvent } from '../../types/calendar'

export async function fetchCalendarPage(): Promise<CalendarPageData> {
  const tree = await getUserTimelineContext()
  if (!tree) throw new Error('Crie uma timeline para começar a usar o calendário.')
  const ids = [tree.root.id, ...tree.children.map((timeline) => timeline.id)]
  const [entrySnapshot, memberSnapshot, ...eventSnapshots] = await Promise.all([
    getDocs(query(collection(firestore, 'couple_calendar_entries'), where('couple_id', '==', tree.root.id))),
    getDocs(query(collection(firestore, 'couple_members'), where('couple_id', '==', tree.root.id))),
    ...ids.map((id) => getDocs(query(collection(firestore, 'timeline_events'), where('couple_id', '==', id)))),
  ])
  const memberRows = memberSnapshot.docs.map((item) => item.data() as CoupleMember)
  const profiles = await Promise.all(memberRows.map((member) => getDoc(doc(firestore, 'profiles', member.user_id))))
  const profileMap = new Map(profiles.filter((item) => item.exists()).map((item) => [item.id, item.data() as Profile]))
  const names = new Map([[tree.root.id, tree.root.name], ...tree.children.map((item) => [item.id, item.name] as const)])
  const timelineEvents: CalendarTimelineEvent[] = eventSnapshots.flatMap((snapshot) => snapshot.docs.map((item) => {
    const event = item.data() as TimelineEvent
    return { id: event.id, couple_id: event.couple_id, event_date: event.event_date, event_time: event.event_time, title: event.title, category: event.category, location_name: event.location_name, timelineName: names.get(event.couple_id) ?? tree.root.name }
  })).sort((a, b) => a.event_date.localeCompare(b.event_date) || a.id.localeCompare(b.id))
  const entries = entrySnapshot.docs.map((item) => item.data() as CoupleCalendarEntry)
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || (a.event_time ?? '99').localeCompare(b.event_time ?? '99') || a.id.localeCompare(b.id))
  const members: CalendarMember[] = memberRows.map((member) => ({ id: member.user_id, name: profileMap.get(member.user_id)?.name ?? null, birth_date: profileMap.get(member.user_id)?.birth_date ?? null, role: member.role }))
  return { couple: tree.root, entries, timelineEvents, members, canEdit: tree.memberRole === 'owner' || tree.memberRole === 'partner' }
}

/** Subscribe to the root's shared calendar + all visible linked timelines.
 * Child additions/removals rebuild only event subscriptions; profile metadata
 * is read once. The caller receives full consistent snapshots. */
export function watchCalendarPage(update: (data: CalendarPageData) => void, onError: (error: unknown) => void) {
  let active = true
  let eventVersion = 0
  const unsubs: (() => void)[] = []
  let eventUnsubs: (() => void)[] = []
  const fail = (error: unknown) => { if (active) onError(error) }
  void getUserTimelineContext().then(async tree => {
    if (!active) return
    if (!tree) throw new Error('Crie uma timeline para começar a usar o calendário.')
    const rootId = tree.root.id
    const memberSnapshot = await getDocs(query(collection(firestore, 'couple_members'), where('couple_id', '==', rootId)))
    const memberRows = memberSnapshot.docs.map(item => item.data() as CoupleMember)
    const profiles = await Promise.all(memberRows.map(member => getDoc(doc(firestore, 'profiles', member.user_id))))
    if (!active) return
    const profileMap = new Map(profiles.filter(item => item.exists()).map(item => [item.id, item.data() as Profile]))
    const members: CalendarMember[] = memberRows.map(member => ({ id: member.user_id, name: profileMap.get(member.user_id)?.name ?? null, birth_date: profileMap.get(member.user_id)?.birth_date ?? null, role: member.role }))
    let entries: CoupleCalendarEntry[] | null = null
    let timelines: Couple[] = []
    let eventMap = new Map<string, CalendarTimelineEvent[]>()
    const emit = () => {
      if (!active || !entries || timelines.some(t => !eventMap.has(t.id)) || !timelines.length) return
      const timelineEvents = [...eventMap.values()].flat().sort((a,b) => a.event_date.localeCompare(b.event_date) || a.id.localeCompare(b.id))
      update({ couple: tree.root, canEdit: tree.memberRole === 'owner' || tree.memberRole === 'partner', members, entries, timelineEvents })
    }
    unsubs.push(onSnapshot(query(collection(firestore, 'couple_calendar_entries'), where('couple_id','==',rootId)), snapshot => {
      if (!active) return
      entries = snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as CoupleCalendarEntry)
        .sort((a,b) => a.event_date.localeCompare(b.event_date) || (a.event_time ?? '99').localeCompare(b.event_time ?? '99') || a.id.localeCompare(b.id))
      emit()
    }, fail))
    unsubs.push(onSnapshot(query(collection(firestore,'couples'), where('parent_id','==',rootId)), snapshot => {
      if (!active) return
      const version = ++eventVersion
      eventUnsubs.forEach(stop => stop())
      eventMap = new Map()
      timelines = [tree.root, ...snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as Couple)]
      eventUnsubs = timelines.map(timeline =>
        onSnapshot(query(collection(firestore,'timeline_events'), where('couple_id','==',timeline.id)), events => {
          if (!active || version !== eventVersion) return
          eventMap.set(timeline.id, events.docs.map(item => {
            const event = item.data() as TimelineEvent
            return { id: item.id, couple_id: event.couple_id, event_date: event.event_date, event_time: event.event_time, title: event.title, category: event.category, location_name: event.location_name, timelineName: timeline.name }
          }))
          emit()
        }, error => { if (version === eventVersion) fail(error) })
      )
    }, fail))
  }).catch(fail)
  return () => {
    active = false
    unsubs.forEach(stop => stop())
    eventUnsubs.forEach(stop => stop())
  }
}
