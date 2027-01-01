import { beforeEach, describe, expect, it, vi } from 'vitest'

const database = vi.hoisted(() => new Map<string, Record<string, unknown>>())
const rootId = vi.hoisted(() => '11111111-1111-4111-8111-111111111111')
vi.mock('../firebase/client', () => ({ firestore: {} }))
vi.mock('../timeline/queries', () => ({ requireUser: async () => ({ id: 'user-1' }), getUserTimelineContext: async () => ({root: {id: rootId}, memberRole: 'partner'}) }))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
  collection: (_db: unknown, name: string) => name,
  where: (field: string, _op: string, value: string) => ({ field, value }),
  query: (name: string, ...filters: { field: string; value: string }[]) => ({ name, filters }),
  getDocs: async ({ name, filters }: { name: string; filters: { field: string; value: string }[] }) => ({
    docs: [...database].filter(([key,data]) => key.startsWith(`${name}/`) && filters.every(({field,value})=>data[field]===value))
      .map(([key]) => ({ id: key.slice(name.length+1), ref: key })),
  }),
  serverTimestamp: () => 'server-time',
  setDoc: async (ref: string, value: Record<string, unknown>) => database.set(ref, value),
  runTransaction: async (_db: unknown, operation: (tx: unknown) => Promise<unknown>) => {
    const writes: (() => unknown)[] = []
    const result = await operation({
      get: async (ref: string) => ({ ref, exists: () => database.has(ref), data: () => database.get(ref) }),
      set: (ref: string, data: Record<string, unknown>) => writes.push(() => database.set(ref, data)),
      update: (ref: string, data: Record<string, unknown>) => writes.push(() => database.set(ref, { ...database.get(ref), ...data })),
      delete: (ref: string) => writes.push(() => database.delete(ref)),
    })
    for (const write of writes) write()
    return result
  },
}))

import { completeFutureMoment, updateFutureMoment } from './actions'
import { addMonthlyPlanToCalendar, completeMonthlyPlan, deleteMonthlyPlan, updateMonthlyPlan, updateMonthlyPlanStatus } from '../plans/actions'
import { deleteCalendarEntry, updateCalendarEntry } from '../calendar/actions'

const planInput = {
  coupleId: rootId, monthStart: '2026-07-01', title: 'Jantar', description: '', category: 'Restaurante' as const,
  status: 'planned' as const, scheduledDate: '2026-07-02', locationName: 'Praia',
}
const planSeed = {
  id: 'plan-1', couple_id: rootId, title: 'Jantar', description: null, scheduled_date: '2026-07-02', calendar_entry_id: null,
  location_name: 'Praia', address: null, status: 'planned', completed_event_id: null, completed_at: null, updated_at: 'original',
}
const momentSeed = {
  id: 'moment-1', couple_id: rootId, title: 'Viagem', category: 'Viagem', target_date: '2026-07-02',
  status: 'planned', location_name: 'Praia', description: 'Passeio', completed_event_id: null, completed_at: null,
}
const eventCount = () => [...database.keys()].filter((key) => key.startsWith('timeline_events/')).length

describe('criação de registros derivados', () => {
  beforeEach(() => database.clear())

  it('conclui, reabre e conclui novamente um momento usando a mesma memória', async () => {
    database.set('future_moments/moment-1', momentSeed)
    const first = await completeFutureMoment('moment-1')
    expect(first.reused).toBe(false)
    expect(database.get(`timeline_events/${first.eventId}`)).toMatchObject({ couple_id: rootId, title: 'Viagem', event_date: '2026-07-02', category: 'Viagem', created_by: 'user-1' })
    await updateFutureMoment('moment-1', { coupleId: rootId, title: 'Viagem', category: 'Viagem', status: 'planned', targetDate: '2026-07-03' })
    expect(database.get('future_moments/moment-1')).toMatchObject({ completed_event_id: first.eventId, completed_at: null, status: 'planned' })
    expect(await completeFutureMoment('moment-1')).toEqual({ ...first, reused: true })
    expect(database.get('future_moments/moment-1')).toMatchObject({ status: 'completed' })
    expect(database.get(`timeline_events/${first.eventId}`)).toMatchObject({ event_date: '2026-07-02' })
    expect(eventCount()).toBe(1)
  })

  it('reutiliza uma memória movida para timeline filha e respeita exclusão manual', async () => {
    database.set('future_moments/moment-1', momentSeed)
    const first = await completeFutureMoment('moment-1')
    database.set('couples/child', { parent_id: rootId })
    database.set(`timeline_events/${first.eventId}`, { ...database.get(`timeline_events/${first.eventId}`), couple_id: 'child' })
    expect(await completeFutureMoment('moment-1')).toEqual({ ...first, coupleId: 'child', reused: true })
    database.delete(`timeline_events/${first.eventId}`)
    const replacement = await completeFutureMoment('moment-1')
    expect(replacement.eventId).not.toBe(first.eventId)
    expect(eventCount()).toBe(1)
  })

  it('cria compromisso de plano uma única vez, exige data e repara vínculo órfão', async () => {
    database.set('couple_monthly_plans/plan-1', { ...planSeed, scheduled_date: null })
    await expect(addMonthlyPlanToCalendar('plan-1')).rejects.toThrow('Escolha uma data')
    database.set('couple_monthly_plans/plan-1', planSeed)
    const id = await addMonthlyPlanToCalendar('plan-1')
    expect(await addMonthlyPlanToCalendar('plan-1')).toBe(id)
    expect(database.get(`couple_calendar_entries/${id}`)).toMatchObject({ couple_id: rootId, event_date: '2026-07-02', title: 'Jantar', monthly_plan_id: 'plan-1' })
    database.delete(`couple_calendar_entries/${id}`)
    const newId = await addMonthlyPlanToCalendar('plan-1')
    expect(newId).not.toBe(id)
    expect([...database.keys()].filter((key) => key.startsWith('couple_calendar_entries/'))).toHaveLength(1)
  })

  it('sincroniza data e dados partilhados em ambas as direções', async () => {
    database.set('couple_monthly_plans/plan-1', planSeed)
    const id = await addMonthlyPlanToCalendar('plan-1')
    await updateMonthlyPlan('plan-1', {...planInput, title: 'Novo restaurante', scheduledDate: '2026-07-28', description: 'Combinado'})
    expect(database.get(`couple_calendar_entries/${id}`)).toMatchObject({ title: 'Novo restaurante', event_date: '2026-07-28', description: 'Combinado' })
    await updateCalendarEntry({ coupleId: rootId, entryId: id, title: 'Reserva nova', eventDate: '2026-08-04', eventTime: '19:00', description: 'Mesa', locationName: 'Centro', category: 'reservation', recurrence: 'none', reminderDaysBefore: '1' })
    expect(database.get('couple_monthly_plans/plan-1')).toMatchObject({ title: 'Reserva nova', scheduled_date: '2026-08-04', month_start: '2026-08-01', description: 'Mesa', location_name: 'Centro' })
    expect(database.get(`couple_calendar_entries/${id}`)).toMatchObject({ event_time: '19:00', reminder_days_before: 1 })
    await expect(updateMonthlyPlan('plan-1', planInput, 'original')).rejects.toThrow('alterado em outra sessão')
  })

  it('desvincula um compromisso legado ao excluí-lo sem remover plano', async () => {
    database.set('couple_monthly_plans/plan-1', { ...planSeed, calendar_entry_id: 'legacy' })
    database.set('couple_calendar_entries/legacy', { couple_id: rootId, id: 'legacy', title: 'Jantar' })
    database.set('couple_yearly_goals/goal', {couple_id: rootId, calendar_entry_id:'legacy', title:'Meta preservada'})
    await deleteCalendarEntry(rootId, 'legacy')
    expect(database.get('couple_yearly_goals/goal')).toMatchObject({calendar_entry_id:null, title:'Meta preservada', updated_at:'server-time'})
    expect(database.get('couple_monthly_plans/plan-1')).toMatchObject({ calendar_entry_id: null, scheduled_date: '2026-07-02' })
    expect(database.has('couple_calendar_entries/legacy')).toBe(false)
  })

  it('preserva agenda e memória ao excluir um plano ou remover a data', async () => {
    database.set('couple_monthly_plans/plan-1', planSeed)
    let id = await addMonthlyPlanToCalendar('plan-1')
    const first = await completeMonthlyPlan('plan-1', true)
    await updateMonthlyPlanStatus('plan-1', rootId, 'planned')
    expect(await completeMonthlyPlan('plan-1', true)).toEqual({ ...first, reused: true })
    await updateMonthlyPlan('plan-1', { ...planInput, scheduledDate: '' })
    expect(database.get('couple_monthly_plans/plan-1')).toMatchObject({ calendar_entry_id: null, completed_event_id: first?.eventId })
    expect(database.get(`couple_calendar_entries/${id}`)).toMatchObject({ monthly_plan_id: null, event_date: '2026-07-02' })
    await updateMonthlyPlan('plan-1', planInput)
    id = await addMonthlyPlanToCalendar('plan-1')
    await deleteMonthlyPlan('plan-1', rootId)
    expect(database.get(`couple_calendar_entries/${id}`)).toMatchObject({ monthly_plan_id: null })
    expect(database.has('couple_monthly_plans/plan-1')).toBe(false)
    expect(eventCount()).toBe(1)
  })

  it('conclui plano sem memória e sem criar evento', async () => {
    database.set('couple_monthly_plans/plan-1', planSeed)
    expect(await completeMonthlyPlan('plan-1', false)).toBeNull()
    expect(database.get('couple_monthly_plans/plan-1')).toMatchObject({ status: 'completed', completed_event_id: null })
    expect(eventCount()).toBe(0)
  })
})
