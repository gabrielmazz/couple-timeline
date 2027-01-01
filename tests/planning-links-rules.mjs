import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore'

const env = await initializeTestEnvironment({
  projectId: 'demo-couple-test',
  firestore: { rules: readFileSync('firestore.rules', 'utf8') },
})
const own = env.authenticatedContext('owner').firestore()
const partner = env.authenticatedContext('partner').firestore()
const outside = env.authenticatedContext('outside').firestore()
const base = { couple_id: 'private', created_by: 'owner', title: 'Viajar', description: 'Juntos', location_name: 'Praia', created_at: '2027', updated_at: '2027' }
const plan = { ...base, id: 'plan', scheduled_date: '2027-01-01', calendar_entry_id: 'entry' }
const entry = { ...base, id: 'entry', event_date: '2027-01-01', monthly_plan_id: 'plan' }
const planPath = 'couple_monthly_plans/plan'
const entryPath = 'couple_calendar_entries/entry'
try {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'couples/private'), { id: 'private', parent_id: null, visibility: 'private', created_by: 'owner' })
    for (const uid of ['owner', 'partner']) {
      await setDoc(doc(db, 'access/private/members/' + uid), { role: uid, user_id: uid, couple_id: 'private' })
    }
  })
  await assertFails(setDoc(doc(own, planPath), plan))
  await assertFails(setDoc(doc(own, entryPath), entry))
  const create = writeBatch(own)
  create.set(doc(own, planPath), plan)
  create.set(doc(own, entryPath), entry)
  await assertSucceeds(create.commit())
  await assertFails(getDoc(doc(outside, planPath)))
  await assertFails(getDoc(doc(outside, entryPath)))
  await assertSucceeds(getDoc(doc(own, 'couple_calendar_entries/missing')))
  await assertSucceeds(getDoc(doc(own, 'timeline_events/missing')))
  await assertFails(updateDoc(doc(partner, planPath), { title: 'Outra viagem' }))
  await assertFails(updateDoc(doc(partner, entryPath), { event_date: '2027-02-02' }))
  await assertFails(deleteDoc(doc(partner, entryPath)))
  await assertFails(deleteDoc(doc(partner, planPath)))
  const change = writeBatch(partner)
  change.update(doc(partner, planPath), { title: 'Outra viagem', scheduled_date: '2027-02-02' })
  change.update(doc(partner, entryPath), { title: 'Outra viagem', event_date: '2027-02-02' })
  await assertSucceeds(change.commit())
  const remove = writeBatch(partner)
  remove.update(doc(partner, planPath), { calendar_entry_id: null })
  remove.delete(doc(partner, entryPath))
  await assertSucceeds(remove.commit())
  // Legacy one-way links remain readable and can be reconciled.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, planPath), plan)
    const { monthly_plan_id, ...legacyEntry } = entry
    await setDoc(doc(db, entryPath), legacyEntry)
  })
  const migrate = writeBatch(partner)
  migrate.update(doc(partner, planPath), { updated_at: '2028' })
  migrate.update(doc(partner, entryPath), { monthly_plan_id: 'plan', updated_at: '2028' })
  await assertSucceeds(migrate.commit())
  const deletePlan = writeBatch(partner)
  deletePlan.update(doc(partner, entryPath), { monthly_plan_id: null })
  deletePlan.delete(doc(partner, planPath))
  await assertSucceeds(deletePlan.commit())
  if (!(await getDoc(doc(own, entryPath))).exists()) throw Error('Agenda removida ao excluir plano')
  console.log('Planning link rules checks passed')
} finally { await env.cleanup() }
