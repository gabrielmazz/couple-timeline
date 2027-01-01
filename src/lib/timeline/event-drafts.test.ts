import { expect, it } from 'vitest'
import { clearEventDrafts, readEventDraft, removeEventDraft, saveEventDraft } from './event-drafts'
import type { EventFormModel } from '../../types/timeline'
it('stores only chosen text and isolates account, couple, event and revision', () => {
  const map = new Map<string, string>()
  const storage: Storage = {
    get length() { return map.size },
    clear: () => map.clear(),
    key: i => [...map.keys()][i] ?? null,
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value) },
    removeItem: key => { map.delete(key) },
  }
  const scope = { userId: 'u1', coupleId: 'c1', eventId: 'e1', revision: 'before' }
  const values: EventFormModel = { title: 'Memory', subtitle: '', eventDate: '2027-01-01', eventTime: '', locationName: '', category: '', tags: [], description: 'notes', coverPhotoPath: 'secret-photo', musicUrl: 'secret-url' }
  expect(saveEventDraft(storage, scope, values, null)).toBe(true)
  expect(readEventDraft(storage, scope)?.title).toBe('Memory')
  expect(readEventDraft(storage, { ...scope, userId: 'u2' })).toBeNull()
  expect(readEventDraft(storage, { ...scope, coupleId: 'c2' })).toBeNull()
  expect(readEventDraft(storage, { ...scope, eventId: 'e2' })).toBeNull()
  expect(readEventDraft(storage, { ...scope, revision: 'after' })).toBeNull()
  expect([...map.values()].join()).not.toMatch(/secret-photo|secret-url/)
  removeEventDraft(storage, scope)
  expect(readEventDraft(storage, scope)).toBeNull()
  saveEventDraft(storage, scope, values, null)
  storage.setItem('unrelated', 'keep')
  clearEventDrafts(storage)
  expect([...map]).toEqual([['unrelated', 'keep']])
})
