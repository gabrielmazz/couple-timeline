import { z } from 'zod'
import type { EventFormModel } from '../../types/timeline'

export const beforeSignOutEvent = 'couple-timeline:before-signout'
export function eventDraftStorage(): Storage | null {
  try { return window.sessionStorage } catch { return null }
}
const prefix = 'couple-timeline:event-draft:v1:'
type Scope = { userId: string; coupleId: string; eventId?: string; revision?: string }
const draftSchema = z.object({
  title: z.string().max(120),
  subtitle: z.string().max(160),
  eventDate: z.string().max(10),
  eventTime: z.string().max(40),
  locationName: z.string().max(120),
  category: z.string().max(100),
  tags: z.array(z.string().max(30)).max(8),
  description: z.string().max(5000),
  timelineId: z.string().nullable(),
})
type Draft = z.infer<typeof draftSchema>
function draftKey(scope: Scope) {
  return prefix + JSON.stringify([scope.userId, scope.coupleId, scope.eventId ?? 'new', scope.revision ?? 'new'])
}
export function readEventDraft(store: Storage | null, scope: Scope): Draft | null {
  try {
    const parsed = draftSchema.safeParse(JSON.parse(store?.getItem(draftKey(scope)) ?? 'null'))
    return parsed.success ? parsed.data : null
  } catch { return null }
}
export function saveEventDraft(store: Storage | null, scope: Scope, values: EventFormModel, timelineId: string | null) {
  try {
    // Pick fields explicitly. Photos, links and credentials are intentionally absent.
    const draft = draftSchema.parse({
      title: values.title, subtitle: values.subtitle, eventDate: values.eventDate,
      eventTime: values.eventTime, locationName: values.locationName,
      category: values.category, tags: values.tags, description: values.description, timelineId,
    })
    if (!store) return false
    store.setItem(draftKey(scope), JSON.stringify(draft))
    return true
  } catch { return false }
}
export function removeEventDraft(store: Storage | null, scope: Scope) {
  try { store?.removeItem(draftKey(scope)) } catch { /* storage may be disabled */ }
}
export function clearEventDrafts(store: Storage | null) {
  try {
    if (!store) return
    for (let i = store.length - 1; i >= 0; i--) {
      const key = store.key(i)
      if (key?.startsWith(prefix)) store.removeItem(key)
    }
  } catch { /* storage may be disabled */ }
}
