import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { firebaseAuth, firestore } from '../firebase/client'
import type { MemoryScope } from './queries'
import type { MemoryEvent } from './model'
import { validCoordinates, type Coordinates, type MemoryLocation } from './locations'

function assertSession(scope: MemoryScope, event?: MemoryEvent) {
  if (firebaseAuth.currentUser?.uid !== scope.userId || (event && !scope.timelines.some(timeline => timeline.id === event.couple_id))) throw new Error('Sessão ou timeline inválida.')
}

export function watchMemoryLocations(scope: MemoryScope, callback: (points: Map<string, MemoryLocation>) => void, onError: () => void) {
  assertSession(scope)
  return onSnapshot(collection(firestore, 'couple_memory_locations', scope.rootId, 'events'), snapshot => {
    if (firebaseAuth.currentUser?.uid !== scope.userId) return
    const points = new Map<string, MemoryLocation>()
    snapshot.docs.forEach(item => {
      const value = item.data()
      if (value.event_id === item.id && validCoordinates(value.latitude, value.longitude)) {
        points.set(item.id, { event_id: item.id, latitude: value.latitude, longitude: value.longitude })
      }
    })
    callback(points)
  }, onError)
}

export async function saveMemoryLocation(scope: MemoryScope, event: MemoryEvent, coords: Coordinates) {
  assertSession(scope, event)
  if (!validCoordinates(coords.latitude, coords.longitude)) throw new Error('Coordenadas inválidas.')
  await setDoc(doc(firestore, 'couple_memory_locations', scope.rootId, 'events', event.id), {
    event_id: event.id, ...coords, updated_by: scope.userId, updated_at: serverTimestamp(),
  })
}

export async function deleteMemoryLocation(scope: MemoryScope, event: MemoryEvent) {
  assertSession(scope, event)
  await deleteDoc(doc(firestore, 'couple_memory_locations', scope.rootId, 'events', event.id))
}

/** Suggestions are read only for the chosen event, never inferred from a place name. */
export async function getLinkedPlanCoordinates(scope: MemoryScope, event: MemoryEvent): Promise<Coordinates | null> {
  assertSession(scope, event)
  const snapshot = await getDocs(query(collection(firestore, 'couple_monthly_plans'), where('couple_id', '==', scope.rootId), where('completed_event_id', '==', event.id)))
  assertSession(scope, event)
  const matches = snapshot.docs.map(item => item.data()).filter(data =>
    data.status === 'completed' && data.completed_event_id === event.id && validCoordinates(data.latitude, data.longitude))
  if (!matches.length) return null
  // Do not select arbitrarily if several completed plans disagree.
  const first = matches[0]
  if (matches.some(item => item.latitude !== first.latitude || item.longitude !== first.longitude)) {
    throw new Error('Há coordenadas diferentes nos planos vinculados. Informe a localização manualmente.')
  }
  return { latitude: first.latitude, longitude: first.longitude }
}
