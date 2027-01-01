import { collection, doc, documentId, getCountFromServer, getDoc, getDocs, limit, onSnapshot, orderBy, query, setDoc, startAfter, startAt, where, type QueryConstraint } from 'firebase/firestore'
import { firebaseAuth, firestore } from '../firebase/client'
import { getBackgroundImagesFromUrls } from './background'
import { createSignedUrlMap } from './storage'
import { mergeTimelinePage, rangeCanFollowCursor, timelineDateRanges, type DateRange } from './pagination'
import type { Couple, CoupleMember, CoupleRole, Profile, TimelineEvent, TimelineEventComment, TimelineEventCommentReaction, TimelinePhoto } from '../../types/database'
import type { TimelineCursor, TimelineEventCommentWithAuthor, TimelineEventWithPhotos, TimelineFilters, TimelinePage, TimelinePhotoWithUrl, TimelineTree, TimelineTreeItem } from '../../types/timeline'

export type FetchTimelineOptions = {
  cursor?: TimelineCursor | null
  filters?: TimelineFilters
  pageSize?: number
  knownYears?: number[]
}

const DEFAULT_TIMELINE_FILTERS: TimelineFilters = { year: null, month: null, sortOrder: 'asc' }
const DEFAULT_TIMELINE_PAGE_SIZE = 12
const MAX_TIMELINE_PAGE_SIZE = 48
const BACKGROUND_EVENT_LIMIT = 48

async function listByField<T>(collectionName: string, field: string, value: string): Promise<T[]> {
  const result = await getDocs(query(collection(firestore, collectionName), where(field, '==', value)))
  return result.docs.map((item) => ({ ...item.data(), id: item.id }) as T)
}

async function getRow<T>(collectionName: string, id: string): Promise<T | null> {
  const result = await getDoc(doc(firestore, collectionName, id))
  return result.exists() ? ({ ...result.data(), id: result.id } as T) : null
}

function sortPhotos(photos: TimelinePhoto[]) {
  return photos.slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
}

async function getPhotos(eventId: string) {
  return sortPhotos(await listByField<TimelinePhoto>('timeline_photos', 'event_id', eventId))
}

export async function getCurrentUser() {
  await firebaseAuth.authStateReady()
  const user = firebaseAuth.currentUser
  return user ? { id: user.uid, uid: user.uid, email: user.email, displayName: user.displayName } : null
}

export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) throw new Error('Você precisa estar autenticado para continuar.')
  return user
}

export async function ensureProfile(name?: string | null) {
  const user = await requireUser()
  const ref = doc(firestore, 'profiles', user.id)
  const current = await getDoc(ref)
  if (current.exists()) {
    if (name) await setDoc(ref, { name, email: user.email }, { merge: true })
    return
  }
  await setDoc(ref, {
    id: user.id,
    name: name || user.displayName || user.email || null,
    email: user.email ?? null,
    birth_date: null,
    bio: null,
    created_at: new Date().toISOString(),
  })
}

export async function getUserTimelineContext(): Promise<TimelineTree | null> {
  const user = await requireUser()
  const rootRef = await getDoc(doc(firestore, 'user_roots', user.id))
  if (!rootRef.exists()) return null
  const rootId = rootRef.data().root_id as string
  const [root, access, children, members] = await Promise.all([
    getRow<Couple>('couples', rootId),
    getDoc(doc(firestore, 'access', rootId, 'members', user.id)),
    listByField<Couple>('couples', 'parent_id', rootId),
    listByField<CoupleMember>('couple_members', 'couple_id', rootId),
  ])
  if (!root || !access.exists()) throw new Error('Relacionamento não encontrado ou sem permissão de leitura.')
  const role = access.data().role as CoupleRole
  children.sort((a, b) => a.created_at.localeCompare(b.created_at))
  return {
    root: { ...root, memberRole: role },
    children: children.map((item) => ({ ...item, eventCount: 0, lastEventDate: null })),
    memberRole: role,
    hasPartner: members.some((item) => item.role === 'partner'),
  }
}

export async function getUserTimelineTree(): Promise<TimelineTree | null> {
  const context = await getUserTimelineContext()
  if (!context) return null
  const children: TimelineTreeItem[] = await Promise.all(context.children.map(async child => {
    const [count, last] = await Promise.all([
      getCountFromServer(eventQuery(child.id)),
      getDocs(eventQuery(child.id, {}, 'desc', 1)),
    ])
    return { ...child, eventCount: count.data().count, lastEventDate: last.docs[0]?.data().event_date ?? null }
  }))
  return { ...context, children }
}

/** The navigation only needs the member's root id; keep it current without
 * fetching events, memberships or another account's cached tree. */
export function watchUserTimelineRoot(userId: string, update: (rootId: string | null) => void, onError: () => void) {
  return onSnapshot(doc(firestore, 'user_roots', userId), snapshot => update(snapshot.exists() ? snapshot.data().root_id as string : null), onError)
}

export async function getEventTimelineDestinations(coupleId: string) {
  const { couple, canEdit } = await getCouple(coupleId)
  if (!canEdit) throw new Error('Você não tem permissão para criar eventos nesta timeline.')
  const rootId = couple.parent_id ?? couple.id
  const [root, children] = await Promise.all([
    getRow<Couple>('couples', rootId),
    listByField<Couple>('couples', 'parent_id', rootId),
  ])
  if (!root) throw new Error('Timeline principal não encontrada.')
  return [root, ...children.sort((a, b) => a.created_at.localeCompare(b.created_at))]
}

export async function fetchTimelineBackgroundImages(coupleIds: string[]) {
  const groups = await Promise.all([...new Set(coupleIds)].map(id => eventRows(id, {}, 'desc', BACKGROUND_EVENT_LIMIT)))
  const { items: events } = mergeTimelinePage(groups, BACKGROUND_EVENT_LIMIT, 'desc')
  const paths = await Promise.all(events.map(async (event) => event.cover_photo_path ?? (await getPhotos(event.id))[0]?.storage_path ?? null))
  const signedUrls = await createSignedUrlMap(paths.filter((path): path is string => Boolean(path)))
  return getBackgroundImagesFromUrls(paths.map((path) => (path ? signedUrls.get(path) : null)))
}

export async function fetchTimelineTreeBackgroundImages(rootCoupleId: string) {
  const { couple } = await getCouple(rootCoupleId)
  const rootId = couple.parent_id ?? couple.id
  const children = await listByField<Couple>('couples', 'parent_id', rootId)
  return fetchTimelineBackgroundImages([rootId, ...children.map((item) => item.id)])
}

export async function getMembership(coupleId: string): Promise<CoupleMember | null> {
  const user = await getCurrentUser()
  if (!user) return null
  const couple = await getRow<Couple>('couples', coupleId)
  if (!couple) return null
  const memberships = await listByField<CoupleMember>('couple_members', 'user_id', user.id)
  return memberships.find((item) => item.couple_id === (couple.parent_id ?? couple.id)) ?? null
}

export async function getCouple(coupleId: string) {
  const [couple, user] = await Promise.all([getRow<Couple>('couples', coupleId), getCurrentUser()])
  if (!couple) throw new Error('Timeline não encontrada ou sem permissão de leitura.')
  const access = user ? await getDoc(doc(firestore, 'access', couple.parent_id ?? couple.id, 'members', user.id)) : null
  const isMember = Boolean(access?.exists())
  const role = access?.data()?.role as CoupleRole | undefined
  return { couple, isMember, canEdit: role === 'owner' || role === 'partner' }
}

function eventQuery(coupleId: string, range: DateRange = {}, direction?: TimelineFilters['sortOrder'], pageLimit?: number, cursor?: TimelineCursor | null) {
  const constraints: QueryConstraint[] = [where('couple_id', '==', coupleId)]
  if (range.from) constraints.push(where('event_date', '>=', range.from))
  if (range.until) constraints.push(where('event_date', '<', range.until))
  if (direction) constraints.push(orderBy('event_date', direction), orderBy(documentId(), direction))
  if (cursor) constraints.push(startAfter(cursor.eventDate, cursor.id))
  if (pageLimit) constraints.push(limit(pageLimit))
  return query(collection(firestore, 'timeline_events'), ...constraints)
}

async function eventRows(coupleId: string, range: DateRange, direction: TimelineFilters['sortOrder'], pageLimit: number, cursor?: TimelineCursor | null) {
  const snapshot = await getDocs(eventQuery(coupleId, range, direction, pageLimit, cursor))
  return snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as TimelineEvent)
}

/** Jump to the first event of each following year. Unlike downloading all
 * events to enumerate years, this needs at most one document per year/timeline. */
async function timelineYears(coupleId: string) {
  const years: number[] = []
  let from: string | undefined
  for (;;) {
    const constraints: QueryConstraint[] = [where('couple_id', '==', coupleId), orderBy('event_date'), orderBy(documentId()), limit(1)]
    if (from) constraints.push(startAt(from))
    const snapshot = await getDocs(query(collection(firestore, 'timeline_events'), ...constraints))
    const eventDate = snapshot.docs[0]?.data().event_date
    if (typeof eventDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) break
    const year = Number(eventDate.slice(0, 4))
    if (years.includes(year)) break
    years.push(year)
    if (year >= 9999) break
    from = `${String(year + 1).padStart(4, '0')}-01-01`
  }
  return years
}

export async function fetchTimeline(coupleId: string, options: FetchTimelineOptions = {}): Promise<TimelinePage> {
  const filters = options.filters ?? DEFAULT_TIMELINE_FILTERS
  const pageSize = Math.min(Math.max(options.pageSize ?? DEFAULT_TIMELINE_PAGE_SIZE, 1), MAX_TIMELINE_PAGE_SIZE)
  const access = await getCouple(coupleId)
  const children = access.couple.parent_id ? [] : await listByField<Couple>('couples', 'parent_id', coupleId)
  const timelines = [access.couple, ...children]
  const timelinesById = new Map(timelines.map((item) => [item.id, item]))
  const needYears = !options.cursor || (filters.month !== null && filters.year === null && !options.knownYears)
  const years = needYears ? [...new Set((await Promise.all(timelines.map(item => timelineYears(item.id)))).flat())].sort((a, b) => a - b) : options.knownYears ?? []
  const ranges = timelineDateRanges(filters, years).filter(range => rangeCanFollowCursor(range, options.cursor, filters.sortOrder))
  const groups = await Promise.all(timelines.flatMap(timeline => ranges.map(range =>
    eventRows(timeline.id, range, filters.sortOrder, pageSize + 1, options.cursor))))
  const { items: pageRows, nextCursor } = mergeTimelinePage(groups, pageSize, filters.sortOrder)
  const signedUrls = await createSignedUrlMap(pageRows.map((event) => event.cover_photo_path).filter((path): path is string => Boolean(path)))
  const events: TimelineEventWithPhotos[] = pageRows.map((event) => ({
    ...event,
    photos: [],
    coverUrl: event.cover_photo_path ? signedUrls.get(event.cover_photo_path) ?? null : null,
    sourceTimeline: { id: event.couple_id, name: (timelinesById.get(event.couple_id) ?? access.couple).name },
  }))
  const today = new Date()
  const [currentMonth] = timelineDateRanges({ year: today.getFullYear(), month: today.getMonth() + 1, sortOrder: 'asc' }, [])
  const count = options.cursor ? 0 : (await Promise.all(timelines.map(item => getCountFromServer(eventQuery(item.id, currentMonth))))).reduce((sum, result) => sum + result.data().count, 0)
  return {
    ...access,
    events,
    years,
    includesChildren: children.length > 0,
    currentMonthEventCount: count,
    nextCursor,
  }
}

export function watchTimelineWindow(
  coupleId: string,
  filters: TimelineFilters,
  knownYears: number[],
  visibleCount: number,
  onWindow: (window: { events: TimelineEvent[]; hasMore: boolean; includesChildren: boolean }) => void,
  onError: (error: unknown) => void,
) {
  let active = true
  let childStop: (() => void) | undefined
  let stops: (() => void)[] = []
  let generation = 0
  let timer: number | undefined
  const fail = (error: unknown) => { if (active) onError(error) }
  const count = Math.max(visibleCount, DEFAULT_TIMELINE_PAGE_SIZE)
  function start(timelines: Couple[]) {
    const current = ++generation
    stops.forEach(stop => stop())
    stops = []
    const queries = timelines.flatMap(timeline => timelineDateRanges(filters, knownYears)
      .map(range => eventQuery(timeline.id, range, filters.sortOrder, count + 1)))
    const items = new Map<number, TimelineEvent[]>()
    const emit = () => {
      if (!active || current !== generation || items.size !== queries.length) return
      window.clearTimeout(timer)
      // A transaction moving an event may change two streams. Coalesce both
      // observations before comparing the ordered visible window.
      timer = window.setTimeout(() => {
        if (!active || current !== generation) return
        const page = mergeTimelinePage([...items.values()], count, filters.sortOrder)
        onWindow({ events: page.items, hasMore: Boolean(page.nextCursor), includesChildren: timelines.length > 1 })
      }, 100)
    }
    stops = queries.map((selection, index) => onSnapshot(selection, snapshot => {
      if (!active || current !== generation) return
      items.set(index, snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as TimelineEvent))
      emit()
    }, error => { if (current === generation) fail(error) }))
    emit()
  }
  void getCouple(coupleId).then(access => {
    if (!active) return
    if (access.couple.parent_id) start([access.couple])
    else childStop = onSnapshot(query(collection(firestore,'couples'), where('parent_id','==',coupleId)), snapshot => {
      if (active) start([access.couple, ...snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as Couple)])
    }, fail)
  }).catch(fail)
  return () => {
    active = false
    window.clearTimeout(timer)
    childStop?.()
    stops.forEach(stop => stop())
  }
}

export async function fetchTimelineEventPhotos(event: TimelineEventWithPhotos) {
  const row = await getRow<TimelineEvent>('timeline_events', event.id)
  if (!row) throw new Error('Evento não encontrado ou sem permissão de leitura.')
  const photos = await getPhotos(event.id)
  const signedUrls = await createSignedUrlMap([row.cover_photo_path, ...photos.map((photo) => photo.storage_path)].filter((path): path is string => Boolean(path)))
  const photoItems: TimelinePhotoWithUrl[] = photos.map((photo) => ({ ...photo, signedUrl: signedUrls.get(photo.storage_path) ?? null }))
  const fallbackCover = photoItems[0]?.signedUrl ?? null
  return { ...event, photos: photoItems, coverUrl: row.cover_photo_path ? signedUrls.get(row.cover_photo_path) ?? fallbackCover : fallbackCover }
}

export async function getTimelineEventComments(eventId: string): Promise<TimelineEventCommentWithAuthor[]> {
  await requireUser()
  const comments = (await listByField<TimelineEventComment>('timeline_event_comments', 'event_id', eventId))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const authorIds = [...new Set(comments.map((item) => item.author_id))]
  const [profiles, reactionGroups] = await Promise.all([
    Promise.all(authorIds.map((id) => getRow<Profile>('profiles', id))),
    Promise.all(comments.map((item) => listByField<TimelineEventCommentReaction>('timeline_event_comment_reactions', 'comment_id', item.id))),
  ])
  const names = new Map(profiles.filter((profile): profile is Profile => Boolean(profile)).map((profile) => [profile.id, profile.name]))
  return comments.map((item, index) => ({ ...item, authorName: names.get(item.author_id) || 'Pessoa do casal', reactions: reactionGroups[index] }))
}

export async function fetchEventForEdit(coupleId: string, eventId: string) {
  const { canEdit } = await getCouple(coupleId)
  if (!canEdit) throw new Error('Você não tem permissão para editar esta timeline.')
  const event = await getRow<TimelineEvent>('timeline_events', eventId)
  if (!event || event.couple_id !== coupleId) throw new Error('Evento não encontrado.')
  const photos = await getPhotos(eventId)
  const signedUrls = await createSignedUrlMap(photos.map((photo) => photo.storage_path))
  return { ...event, photos: photos.map((photo) => ({ ...photo, signedUrl: signedUrls.get(photo.storage_path) ?? null })) }
}
