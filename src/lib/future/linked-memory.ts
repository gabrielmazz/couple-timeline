import { doc, type Transaction } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import type { Couple, TimelineEvent } from '../../types/database'

export type CompletedMemory = { eventId: string; coupleId: string; reused: boolean }

/** Resolve a memory through its original ID, even after it moves to a child timeline. */
export async function readCompletedMemory(tx: Transaction, eventId: string | null, rootId: string): Promise<CompletedMemory | null> {
  if (!eventId) return null
  const event = (await tx.get(doc(firestore, 'timeline_events', eventId))).data() as TimelineEvent | undefined
  if (!event) return null
  if (event.couple_id !== rootId) {
    const child = (await tx.get(doc(firestore, 'couples', event.couple_id))).data() as Couple | undefined
    if (child?.parent_id !== rootId) throw new Error('A memória vinculada não pertence a este casal.')
  }
  return { eventId, coupleId: event.couple_id, reused: true }
}
