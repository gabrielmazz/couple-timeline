import { collection, doc, getDoc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, where } from 'firebase/firestore'
import { firebaseAuth, firestore } from '../firebase/client'
import { requireUser } from '../timeline/queries'
import type { Couple } from '../../types/database'
import type { MemoryEvent, MemoryPhoto } from './model'

export type MemoryScope = { rootId: string; name: string; userId: string; timelines: { id: string; name: string }[] }

async function inBatches<T, R>(items: readonly T[], read: (item: T) => Promise<R>): Promise<R[]> {
  const result: R[] = []
  for (let index = 0; index < items.length; index += 6) result.push(...await Promise.all(items.slice(index, index + 6).map(read)))
  return result
}

function assertSession(scope: MemoryScope) {
  if (firebaseAuth.currentUser?.uid !== scope.userId) throw new Error('A sessão mudou. Entre novamente.')
}

/** Resolve only membership and timeline metadata. No unbounded event fetch. */
export async function getMemoryScope(): Promise<MemoryScope | null> {
  const user = await requireUser()
  const ref = await getDoc(doc(firestore, 'user_roots', user.id))
  if (!ref.exists()) return null
  const rootId = ref.data().root_id as string
  const [root, access, children] = await Promise.all([
    getDoc(doc(firestore, 'couples', rootId)),
    getDoc(doc(firestore, 'access', rootId, 'members', user.id)),
    getDocs(query(collection(firestore, 'couples'), where('parent_id', '==', rootId))),
  ])
  if (firebaseAuth.currentUser?.uid !== user.id || !root.exists() || !access.exists() || !['owner', 'partner'].includes(access.data().role)) throw new Error('Relacionamento não encontrado ou sem permissão.')
  const name = (root.data() as Couple).name
  return { rootId, name, userId: user.id, timelines: [{ id: rootId, name }, ...children.docs.map(item => ({ id: item.id, name: (item.data() as Couple).name }))] }
}

export async function getMemoryEvents(scope: MemoryScope, year: number): Promise<MemoryEvent[]> {
  assertSession(scope)
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw new Error('Ano inválido.')
  const groups = await inBatches(scope.timelines, async timeline => {
    assertSession(scope)
    const snapshot = await getDocs(query(collection(firestore, 'timeline_events'), where('couple_id', '==', timeline.id), where('year', '==', year)))
    return snapshot.docs.map(item => ({ ...item.data(), id: item.id, timelineName: timeline.name }) as MemoryEvent)
  })
  assertSession(scope)
  return groups.flat().sort((a, b) => b.event_date.localeCompare(a.event_date) || a.id.localeCompare(b.id))
}

export async function getMemoryPhotos(scope: MemoryScope, events: MemoryEvent[]): Promise<MemoryPhoto[]> {
  const groups = await inBatches(events, async event => {
    assertSession(scope)
    const snapshot = await getDocs(query(collection(firestore, 'timeline_photos'), where('event_id', '==', event.id)))
    return snapshot.docs.map(item => ({ ...item.data(), id: item.id, event }) as MemoryPhoto)
      .sort((a,b) => (a.position ?? 0) - (b.position ?? 0) || a.id.localeCompare(b.id))
  })
  assertSession(scope)
  return groups.flat()
}

export function watchFavoritePhotos(scope: MemoryScope, callback: (ids: Set<string>) => void, onError: () => void) {
  assertSession(scope)
  return onSnapshot(collection(firestore, 'couple_memory_favorites', scope.rootId, 'photos'), snapshot => {
    if (firebaseAuth.currentUser?.uid === scope.userId) callback(new Set(snapshot.docs.map(item => item.id)))
  }, onError)
}

export async function setFavoritePhoto(scope: MemoryScope, photo: MemoryPhoto, favorite: boolean) {
  assertSession(scope)
  const ref = doc(firestore, 'couple_memory_favorites', scope.rootId, 'photos', photo.id)
  await runTransaction(firestore, async transaction => {
    assertSession(scope)
    const current = await transaction.get(ref)
    if (favorite && !current.exists()) transaction.set(ref, { photo_id: photo.id, created_by: scope.userId, created_at: serverTimestamp() })
    if (!favorite && current.exists()) transaction.delete(ref)
  })
}
