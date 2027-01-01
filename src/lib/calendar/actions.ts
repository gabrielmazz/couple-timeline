import { z } from 'zod'
import { collection, doc, getDocs, query, runTransaction, serverTimestamp, setDoc, where, type Transaction } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import { getUserTimelineContext, requireUser } from '../timeline/queries'
import type { CalendarEntryCategory, CoupleCalendarEntry, CoupleMonthlyPlan } from '../../types/database'
import type { CalendarEntryFormModel } from '../../types/calendar'

export const calendarEntryCategories: { value: CalendarEntryCategory; label: string }[] = [
  { value: 'trip', label: 'Viagem' },
  { value: 'reservation', label: 'Reserva' },
  { value: 'appointment', label: 'Compromisso' },
  { value: 'special_date', label: 'Data especial' },
  { value: 'other', label: 'Outro' },
]

const calendarEntrySchema = z.object({
  title: z.string().trim().min(2, 'Informe um título.').max(120, 'Use até 120 caracteres.'),
  description: z.string().trim().max(5000, 'Use até 5000 caracteres.'),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.'),
  eventTime: z.string().regex(/^$|^\d{2}:\d{2}$/, 'Informe um horário válido.'),
  locationName: z.string().trim().max(240, 'Use até 240 caracteres.'),
  category: z.enum(['trip', 'reservation', 'appointment', 'special_date', 'other']),
  recurrence: z.enum(['none', 'yearly']),
  reminderDaysBefore: z.coerce.number().int().min(0).max(30),
})

export type CreateCalendarEntryInput = CalendarEntryFormModel & {
  coupleId: string
}

export type UpdateCalendarEntryInput = CreateCalendarEntryInput & {
  entryId: string
}

async function requireEditableRootTimeline(coupleId: string) {
  const tree = await getUserTimelineContext()

  if (!tree || tree.root.id !== coupleId || (tree.memberRole !== 'owner' && tree.memberRole !== 'partner')) {
    throw new Error('Você não tem permissão para alterar o calendário deste casal.')
  }

  return tree.root.id
}

function toDatabaseValues(values: CalendarEntryFormModel) {
  const parsed = calendarEntrySchema.parse(values)

  return {
    title: parsed.title,
    description: parsed.description || null,
    event_date: parsed.eventDate,
    event_time: parsed.eventTime || null,
    location_name: parsed.locationName || null,
    category: parsed.category,
    recurrence: parsed.recurrence,
    reminder_days_before: parsed.reminderDaysBefore,
  }
}

export async function createCalendarEntry(input: CreateCalendarEntryInput) {
  const user = await requireUser()
  const coupleId = await requireEditableRootTimeline(input.coupleId)

  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const data: CoupleCalendarEntry = { id, couple_id: coupleId, created_by: user.id, ...toDatabaseValues(input), created_at: now, updated_at: now }
  await setDoc(doc(firestore, 'couple_calendar_entries', id), data)
  return data
}

/** Legacy appointments contain no monthly_plan_id. Look up only plans from
 * this couple, and re-read each candidate inside the write transaction. */
async function findPlanIds(coupleId: string, entryId: string) {
  const snapshot = await getDocs(query(collection(firestore, 'couple_monthly_plans'),
    where('couple_id', '==', coupleId), where('calendar_entry_id', '==', entryId)))
  return snapshot.docs.map(plan => plan.id)
}

async function readLinkedPlans(tx: Transaction, entry: CoupleCalendarEntry, entryId: string, candidates: string[]) {
  const ids = [...new Set([...candidates, ...(entry.monthly_plan_id ? [entry.monthly_plan_id] : [])])]
  const linked = []
  for (const id of ids) {
    const ref = doc(firestore, 'couple_monthly_plans', id)
    const plan = (await tx.get(ref)).data() as CoupleMonthlyPlan | undefined
    if (plan?.couple_id === entry.couple_id && plan.calendar_entry_id === entryId) linked.push({ ref, plan, id })
  }
  return linked
}

export async function updateCalendarEntry(input: UpdateCalendarEntryInput, expectedUpdatedAt?: string) {
  await requireUser()
  const coupleId = await requireEditableRootTimeline(input.coupleId)
  const values = toDatabaseValues(input)
  const candidates = await findPlanIds(coupleId, input.entryId)

  return runTransaction(firestore, async (tx) => {
    const ref = doc(firestore, 'couple_calendar_entries', input.entryId)
    const snapshot = await tx.get(ref)
    const current = snapshot.data() as CoupleCalendarEntry | undefined
    if (!current || current.couple_id !== coupleId) throw new Error('Compromisso não encontrado.')
    if (expectedUpdatedAt !== undefined && current.updated_at !== expectedUpdatedAt) throw new Error('O compromisso foi alterado em outra sessão. Reabra antes de salvar.')
    const linked = await readLinkedPlans(tx, current, input.entryId, candidates)
    if (linked.length > 1) throw new Error('Mais de um plano está vinculado a este compromisso. Exclua o compromisso para liberar os vínculos antes de reagendar.')
    const now = new Date().toISOString()
    const data = { ...current, ...values, monthly_plan_id: linked[0]?.id ?? null, updated_at: now }
    if (linked.length) {
      const { ref: planRef, plan } = linked[0]
      const changedLocation = values.location_name !== (plan.location_name ?? plan.address ?? null)
      const location = values.location_name
      tx.update(planRef, {
        title: data.title,
        description: data.description,
        scheduled_date: data.event_date,
        month_start: `${data.event_date.slice(0, 7)}-01`,
        ...(changedLocation ? {
          location_name: location && location.length <= 120 ? location : null,
          address: location && location.length > 120 ? location : null,
          latitude: null, longitude: null, source: 'manual', source_place_id: null,
          google_maps_url: null, source_url: null,
        } : {}),
        updated_at: now,
      })
    }
    tx.set(ref, data)
    return data
  })
}

export async function deleteCalendarEntry(coupleId: string, entryId: string) {
  await requireUser()
  const rootId = await requireEditableRootTimeline(coupleId)
  const [candidates, goalLinks] = await Promise.all([
    findPlanIds(rootId, entryId),
    getDocs(query(collection(firestore, 'couple_yearly_goals'), where('couple_id', '==', rootId), where('calendar_entry_id', '==', entryId))),
  ])
  await runTransaction(firestore, async (tx) => {
    const ref = doc(firestore, 'couple_calendar_entries', entryId)
    const entry = (await tx.get(ref)).data() as CoupleCalendarEntry | undefined
    if (!entry || entry.couple_id !== rootId) throw new Error('Compromisso não encontrado.')
    const linked = await readLinkedPlans(tx, entry, entryId, candidates)
    const goals = await Promise.all(goalLinks.docs.map(goal => tx.get(goal.ref)))
    const attachedGoals = goals.filter(goal => goal.exists() && goal.data().couple_id === rootId && goal.data().calendar_entry_id === entryId)
    if (linked.length + attachedGoals.length > 440) throw Error('Este compromisso possui muitos vínculos. Remova alguns antes de excluir.')
    for (const goal of attachedGoals) tx.update(goal.ref, { calendar_entry_id: null, updated_at: serverTimestamp() })
    for (const { ref: planRef } of linked) {
      tx.update(planRef, { calendar_entry_id: null, updated_at: new Date().toISOString() })
    }
    tx.delete(ref)
  })
}
