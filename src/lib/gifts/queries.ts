import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import { getProfilePageData } from '../profile/queries'
import type { CoupleGift } from '../../types/database'
import type { ProfilePageData } from '../../types/profile'

/** This flag is a client-only locator; it is never written to a gift. */
export type GiftPageItem = CoupleGift & { privateSurprise?: boolean }
export type GiftPageData = ProfilePageData & { gifts: GiftPageItem[] }

export async function getGiftPageData(): Promise<GiftPageData> {
  return { ...await getProfilePageData(), gifts: [] }
}

export function watchGifts(coupleId: string, userId: string, onChange: (gifts: GiftPageItem[]) => void, onError: (error: unknown) => void) {
  let active = true
  let shared: GiftPageItem[] | null = null
  let surprises: GiftPageItem[] | null = null
  function emit() {
    if (!active || !shared || !surprises) return
    // A reveal moves a document atomically. Two listeners can arrive in a
    // different order; the revealed/shared copy always wins.
    const gifts = new Map(surprises.map(gift => [gift.id, gift]))
    shared.forEach(gift => gifts.set(gift.id, gift))
    onChange([...gifts.values()].sort((a,b) => b.created_at.localeCompare(a.created_at)))
  }
  function fail(error: unknown) {
    if (active) { active = false; onError(error) }
  }
  const stopShared = onSnapshot(query(collection(firestore, 'couple_gifts'), where('couple_id', '==', coupleId)), snapshot => {
    shared = snapshot.docs.map(item => ({ ...item.data(), id: item.id, privateSurprise: false }) as GiftPageItem)
    emit()
  }, fail)
  // Firestore rules enforce that only the creator may read secret items.
  // Never load the partner's surprise collection for client-side filtering.
  const stopSurprises = onSnapshot(query(collection(firestore, 'couple_surprise_gifts'), where('couple_id', '==', coupleId), where('created_by', '==', userId)), snapshot => {
    surprises = snapshot.docs.map(item => ({ ...item.data(), id: item.id, privateSurprise: true }) as GiftPageItem)
    emit()
  }, fail)
  return () => { active = false; stopShared(); stopSurprises() }
}
