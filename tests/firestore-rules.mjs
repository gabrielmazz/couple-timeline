import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, runTransaction, query, where, writeBatch, serverTimestamp } from 'firebase/firestore'
const env = await initializeTestEnvironment({ projectId: 'demo-couple-test', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
const own = env.authenticatedContext('owner', { email: 'owner@example.test', email_verified: true }).firestore()
const partner = env.authenticatedContext('partner', { email: 'partner@example.test', email_verified: true }).firestore()
const other = env.authenticatedContext('other', { email: 'other@example.test', email_verified: true }).firestore()
const anon = env.unauthenticatedContext().firestore()
try {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const data = {
      'couples/private': { id: 'private', parent_id: null, visibility: 'private', created_by: 'owner', name: 'Privado', created_at: '2026' },
      'couples/child': { id: 'child', parent_id: 'private', visibility: 'private', created_by: 'owner', name: 'Filha', created_at: '2026' },
      'couples/public': { id: 'public', parent_id: null, visibility: 'public', created_by: 'other', name: 'Público', created_at: '2026' },
      'couples/public-child': { id: 'public-child', parent_id: 'public', visibility: 'private', created_by: 'other', name: 'Filha', created_at: '2026' },
      'access/private/members/owner': { couple_id: 'private', user_id: 'owner', role: 'owner', membership_id: 'm1' },
      'access/private/members/partner': { couple_id: 'private', user_id: 'partner', role: 'partner', membership_id: 'm2' },
      'access/private/slots/partner': { user_id: 'partner', membership_id: 'm2' },
      'user_roots/owner': { root_id: 'private', membership_id: 'm1' },
      'user_roots/partner': { root_id: 'private', membership_id: 'm2' },
      'couple_members/m1': { id: 'm1', couple_id: 'private', user_id: 'owner', role: 'owner', created_at: '2026' },
      'couple_members/m2': { id: 'm2', couple_id: 'private', user_id: 'partner', role: 'partner', created_at: '2026' },
      'profiles/owner': { id: 'owner', name: 'Owner', email: 'owner@example.test', birth_date: null, bio: null, created_at: '2026' },
      'profiles/partner': { id: 'partner', name: 'Partner', email: 'partner@example.test', birth_date: null, bio: null, created_at: '2026' },
      'timeline_events/e1': { id: 'e1', couple_id: 'child', created_by: 'owner', title: 'Evento', created_at: '2026', updated_at: '2026' },
      'timeline_events/e2': { id: 'e2', couple_id: 'public-child', created_by: 'other', title: 'Evento', created_at: '2026', updated_at: '2026' },
      'timeline_photos/p1': { id: 'p1', event_id: 'e1', storage_path: 'couples/child/events/e1/a.jpg', created_at: '2026' },
      'timeline_event_comments/c1': { id: 'c1', couple_id: 'child', event_id: 'e1', author_id: 'owner', content: 'ok', parent_comment_id: null, created_at: '2026', updated_at: '2026' },
      'timeline_event_comment_reactions/r1': { id: 'r1', comment_id: 'c1', user_id: 'owner', emoji: '❤️', created_at: '2026' },
      'couple_monthly_plans/p1': { id: 'p1', couple_id: 'private', created_by: 'owner', title: 'Plano', created_at: '2026', updated_at: '2026' },
      'couple_monthly_plans/p2': { id: 'p2', couple_id: 'private', created_by: 'partner', title: 'Plano', created_at: '2026', updated_at: '2026' },
      'couple_monthly_plans/p4': { id: 'p4', couple_id: 'private', created_by: 'owner', title: 'Plano', created_at: '2026', updated_at: '2026' },
      'couple_monthly_plans/p5': { id: 'p5', couple_id: 'private', created_by: 'partner', title: 'Plano', created_at: '2026', updated_at: '2026' },
      'couple_monthly_plans/p3': { id: 'p3', couple_id: 'private', created_by: 'owner', title: 'Plano', created_at: '2026', updated_at: '2026' },
      'couple_calendar_entries/private-entry': {id:'private-entry',couple_id:'private',title:'Encontro'},
      'couple_calendar_entries/foreign-entry': {id:'foreign-entry',couple_id:'public',title:'Outro'},
      'couple_gifts/g1': { id: 'g1', couple_id: 'private', created_by: 'owner', recipient_id: 'partner', title: 'Presente', status: 'wanted', created_at: '2026', updated_at: '2026' },
    }
    await Promise.all(Object.entries(data).map(([key, value]) => setDoc(doc(db,key), value)))
  })
  const sharedRule = { id: 'rule-1', couple_id: 'private', title: 'Conversar sempre', description: 'Com respeito', created_by: 'owner', created_at: serverTimestamp(), updated_at: serverTimestamp() }
  await assertSucceeds(setDoc(doc(own, 'couple_relationship_rules/rule-1'), sharedRule))
  await assertSucceeds(getDocs(query(collection(partner, 'couple_relationship_rules'), where('couple_id', '==', 'private'))))
  await assertFails(getDocs(query(collection(anon, 'couple_relationship_rules'), where('couple_id', '==', 'private'))))
  await assertFails(getDoc(doc(other, 'couple_relationship_rules/rule-1')))
  await assertFails(setDoc(doc(other, 'couple_relationship_rules/rule-2'), { ...sharedRule, id: 'rule-2', created_by: 'other' }))
  await assertFails(updateDoc(doc(partner, 'couple_relationship_rules/rule-1'), { created_by: 'partner', updated_at: serverTimestamp() }))
  await assertFails(updateDoc(doc(partner, 'couple_relationship_rules/rule-1'), { description: 'x'.repeat(5001), updated_at: serverTimestamp() }))
  await assertFails(updateDoc(doc(partner, 'couple_relationship_rules/rule-1'), { extra: true, updated_at: serverTimestamp() }))
  await assertFails(updateDoc(doc(other, 'couple_relationship_rules/rule-1'), { title: 'Alterado', updated_at: serverTimestamp() }))
  await assertSucceeds(updateDoc(doc(partner, 'couple_relationship_rules/rule-1'), { title: 'Ouvir e conversar', updated_at: serverTimestamp() }))
  await assertFails(deleteDoc(doc(other, 'couple_relationship_rules/rule-1')))
  await assertSucceeds(deleteDoc(doc(partner, 'couple_relationship_rules/rule-1')))
  // Goals: both partners can share, complete, reopen and edit only their own root.
  const goal = { id: 'goal-1', couple_id: 'private', year: 2027, title: 'Viajar juntos', description: '', category: 'Viagens',
    target_month: 7, completed: false, completed_by: null, completed_at: null, created_by: 'owner', created_at: serverTimestamp(), updated_at: serverTimestamp() }
  const ownGoal = doc(own, 'couple_yearly_goals/goal-1')
  const partnerGoal = doc(partner, 'couple_yearly_goals/goal-1')
  await assertSucceeds(setDoc(ownGoal, goal))
  await assertSucceeds(getDocs(query(collection(partner, 'couple_yearly_goals'), where('couple_id', '==', 'private'), where('year', '==', 2027))))
  await assertFails(getDoc(doc(other, 'couple_yearly_goals/goal-1')))
  await assertFails(getDocs(query(collection(anon, 'couple_yearly_goals'), where('couple_id', '==', 'private'), where('year', '==', 2027))))
  await assertFails(setDoc(doc(other, 'couple_yearly_goals/forged'), { ...goal, id: 'forged', created_by: 'other' }))
  await assertFails(setDoc(doc(own, 'couple_yearly_goals/wrong-year'), { ...goal, id: 'wrong-year', year: 2027.5 }))
  await assertFails(setDoc(doc(own, 'couple_yearly_goals/wrong-month'), { ...goal, id: 'wrong-month', target_month: 13 }))
  await assertFails(setDoc(doc(own, 'couple_yearly_goals/child-goal'), { ...goal, id: 'child-goal', couple_id: 'child' }))
  await assertFails(setDoc(doc(own, 'couple_yearly_goals/fake-completion'), { ...goal, id: 'fake-completion', completed: true, completed_by: 'owner', completed_at: serverTimestamp() }))
  await assertFails(updateDoc(partnerGoal, { couple_id: 'public', updated_at: serverTimestamp() }))
  await assertFails(updateDoc(partnerGoal, { year: 2028, updated_at: serverTimestamp() }))
  await assertFails(updateDoc(partnerGoal, { completed: true, completed_by: 'owner', completed_at: serverTimestamp(), updated_at: serverTimestamp() }))
  await assertSucceeds(updateDoc(partnerGoal, { completed: true, completed_by: 'partner', completed_at: serverTimestamp(), updated_at: serverTimestamp() }))
  await assertSucceeds(updateDoc(ownGoal, { title: 'Viajar em julho', updated_at: serverTimestamp() }))
  if (!(await getDoc(ownGoal)).data().completed) throw Error('Edição apagou conclusão')
  await assertFails(updateDoc(ownGoal, { completed_by: 'owner', updated_at: serverTimestamp() }))
  await assertFails(updateDoc(ownGoal, { completed: false, updated_at: serverTimestamp() }))
  await assertSucceeds(updateDoc(ownGoal, { completed: false, completed_by: null, completed_at: null, updated_at: serverTimestamp() }))
  const steps=[{title:'Reservar hotel',completed:false}]
  await assertSucceeds(updateDoc(ownGoal,{steps,responsible:'creator',calendar_entry_id:'private-entry',updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{calendar_entry_id:'foreign-entry',updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{calendar_entry_id:'non-existent',updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{responsible:'invalid',updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{steps:[{title:'',completed:false}],updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{steps:[{title:'Meta',completed:false,extra:true}],updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{steps:Array.from({length:9},()=>steps[0]),updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{completed:true,completed_by:'partner',completed_at:serverTimestamp(),updated_at:serverTimestamp()}))
  await assertSucceeds(updateDoc(partnerGoal,{steps:[{title:'Reservar hotel',completed:true}],updated_at:serverTimestamp()}))
  await assertSucceeds(updateDoc(partnerGoal,{completed:true,completed_by:'partner',completed_at:serverTimestamp(),updated_at:serverTimestamp()}))
  await assertFails(updateDoc(partnerGoal,{steps,updated_at:serverTimestamp()}))
  await assertFails(updateDoc(doc(other,'couple_yearly_goals/goal-1'),{steps:[],updated_at:serverTimestamp()}))
  await assertFails(deleteDoc(doc(other, 'couple_yearly_goals/goal-1')))
  await assertSucceeds(deleteDoc(partnerGoal))
  // Public timeline visibility does not expose annual goals.
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'couple_yearly_goals/public-goal'), { ...goal, id: 'public-goal', couple_id: 'public', created_by: 'other' })
  })
  await assertFails(getDoc(doc(anon, 'couple_yearly_goals/public-goal')))
  await assertSucceeds(getDocs(query(collection(own, 'couple_monthly_plans'), where('couple_id', '==', 'private'))))
  await assertFails(deleteDoc(doc(other, 'couple_monthly_plans/p3')))
  await assertSucceeds(deleteDoc(doc(partner, 'couple_monthly_plans/p1')))
  await assertSucceeds(deleteDoc(doc(own, 'couple_monthly_plans/p2')))
  for (const [db, planId] of [[own, 'p5'], [partner, 'p4']]) {
    await assertSucceeds(runTransaction(db, async (tx) => {
      const ref = doc(db, 'couple_monthly_plans', planId)
      await tx.get(ref)
      tx.delete(ref)
    }))
  }
  await assertSucceeds(getDoc(doc(own, 'profiles/partner')))
  await assertFails(getDoc(doc(other, 'profiles/partner')))
  await assertFails(getDoc(doc(anon, 'couples/private')))
  await assertSucceeds(getDoc(doc(anon, 'couples/public-child')))
  await assertSucceeds(getDocs(query(collection(own, 'couples'), where('parent_id', '==', 'private'))))
  await assertSucceeds(getDocs(query(collection(own, 'couple_members'), where('couple_id', '==', 'private'))))
  await assertSucceeds(getDocs(query(collection(own, 'timeline_events'), where('couple_id', '==', 'child'))))
  await assertSucceeds(getDocs(query(collection(anon, 'timeline_events'), where('couple_id', '==', 'public-child'))))
  await assertSucceeds(getDocs(query(collection(own, 'timeline_photos'), where('event_id', '==', 'e1'))))
  await assertSucceeds(getDocs(query(collection(own, 'timeline_event_comments'), where('event_id', '==', 'e1'))))
  await assertSucceeds(getDocs(query(collection(own, 'timeline_event_comment_reactions'), where('comment_id', '==', 'c1'))))
  await assertFails(getDocs(query(collection(other, 'timeline_events'), where('couple_id', '==', 'child'))))
  await assertFails(setDoc(doc(other, 'access/private/members/other'), { couple_id: 'private', user_id: 'other', role: 'owner', membership_id: 'x' }))
  await assertFails(updateDoc(doc(partner, 'couple_gifts/g1'), { title: 'Alterado' }))
  await assertSucceeds(updateDoc(doc(partner, 'couple_gifts/g1'), { status: 'purchased', updated_at: '2027' }))
  await assertFails(updateDoc(doc(partner, 'couple_gifts/g1'), { status: 'wanted', updated_at: '2027' }))
  const newUser = env.authenticatedContext('new', { email: 'new@example.test', email_verified: true }).firestore()
  const batch = writeBatch(newUser)
  batch.set(doc(newUser, 'couples/new-root'), { id: 'new-root', name: 'Novo', visibility: 'private', created_by: 'new', parent_id: null, relationship_started_at: null, slug: null, created_at: '2026' })
  batch.set(doc(newUser, 'user_roots/new'), { root_id: 'new-root', membership_id: 'new-member' })
  batch.set(doc(newUser, 'couple_members/new-member'), { id: 'new-member', couple_id: 'new-root', user_id: 'new', role: 'owner', created_at: '2026' })
  batch.set(doc(newUser, 'access/new-root/members/new'), { couple_id: 'new-root', user_id: 'new', role: 'owner', membership_id: 'new-member' })
  await assertSucceeds(batch.commit())
  const photoBatch = writeBatch(own)
  photoBatch.set(doc(own, 'timeline_events/e-new'), { id: 'e-new', couple_id: 'child', created_by: 'owner', title: 'Nova foto', created_at: '2026', updated_at: '2026' })
  photoBatch.set(doc(own, 'timeline_photos/p-new'), { id: 'p-new', event_id: 'e-new', storage_path: 'couples/child/events/e-new/foto.jpg', position: 0, caption: null, created_at: '2026' })
  await assertSucceeds(photoBatch.commit())
  const invalidMove = writeBatch(own)
  invalidMove.update(doc(own, 'timeline_events/e-new'), { couple_id: 'private' })
  invalidMove.update(doc(own, 'timeline_photos/p-new'), { storage_path: 'couples/other/events/e-new/foto.jpg' })
  await assertFails(invalidMove.commit())
  const move = writeBatch(own)
  move.update(doc(own, 'timeline_events/e-new'), { couple_id: 'private' })
  move.update(doc(own, 'timeline_photos/p-new'), { storage_path: 'couples/private/events/e-new/foto.jpg' })
  await assertSucceeds(move.commit())

  // Move a comment-bearing event into the parent, then delete the source.
  // Its comment/reactions must still be accessible by members of the parent.
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore()
    await setDoc(doc(db,'couples/old-child'),{id:'old-child', parent_id:'private', visibility:'private', created_by:'owner', name:'Origem', created_at:'2026'})
    await setDoc(doc(db,'timeline_events/moved-comment-event'),{id:'moved-comment-event', couple_id:'old-child', created_by:'owner', title:'Evento movido', created_at:'2026', updated_at:'2026'})
    await setDoc(doc(db,'timeline_event_comments/legacy-comment'),{id:'legacy-comment', couple_id:'old-child', event_id:'moved-comment-event', author_id:'owner', parent_comment_id:null, content:'Histórico', created_at:'2026', updated_at:'2026'})
    await setDoc(doc(db,'timeline_event_comment_reactions/legacy-reaction'),{id:'legacy-reaction', comment_id:'legacy-comment', user_id:'partner', emoji:'❤️', created_at:'2026'})
  })
  await assertSucceeds(updateDoc(doc(own,'timeline_events/moved-comment-event'),{couple_id:'private'}))
  await assertSucceeds(deleteDoc(doc(own,'couples/old-child')))
  await assertSucceeds(getDoc(doc(partner,'timeline_event_comments/legacy-comment')))
  await assertSucceeds(getDoc(doc(partner,'timeline_event_comment_reactions/legacy-reaction')))
  await assertSucceeds(getDocs(query(collection(partner,'timeline_event_comment_reactions'),where('comment_id','==','legacy-comment'))))
  await assertFails(getDoc(doc(other,'timeline_event_comment_reactions/legacy-reaction')))
  await assertFails(updateDoc(doc(partner,'timeline_event_comments/legacy-comment'),{content:'Inválido'}))
  await assertSucceeds(updateDoc(doc(own,'timeline_event_comments/legacy-comment'),{content:'Histórico editado'}))
  await assertSucceeds(setDoc(doc(partner,'timeline_event_comments/moved-reply'),{id:'moved-reply', couple_id:'private', event_id:'moved-comment-event', author_id:'partner', parent_comment_id:'legacy-comment', content:'Resposta', created_at:'2026', updated_at:'2026'}))
  await assertFails(setDoc(doc(partner,'timeline_event_comments/cross-reply'),{id:'cross-reply', couple_id:'child', event_id:'e1', author_id:'partner', parent_comment_id:'legacy-comment', content:'Resposta inválida', created_at:'2026', updated_at:'2026'}))
  await assertSucceeds(deleteDoc(doc(partner,'timeline_event_comment_reactions/legacy-reaction')))
  await assertSucceeds(setDoc(doc(partner,'timeline_event_comment_reactions/moved-reaction'),{id:'moved-reaction', comment_id:'legacy-comment', user_id:'partner', emoji:'❤️', created_at:'2026'}))
  const movedCascade=writeBatch(partner)
  movedCascade.delete(doc(partner,'timeline_event_comment_reactions/moved-reaction'))
  movedCascade.delete(doc(partner,'timeline_event_comments/legacy-comment'))
  movedCascade.delete(doc(partner,'timeline_event_comments/moved-reply'))
  movedCascade.delete(doc(partner,'timeline_events/moved-comment-event'))
  await assertSucceeds(movedCascade.commit())
  await assertFails(setDoc(doc(other, 'timeline_event_comment_reactions/forged'), { id: 'forged', comment_id: 'c1', user_id: 'other', emoji: '❤️', created_at: '2026' }))
  await assertSucceeds(getDoc(doc(partner, 'timeline_event_comment_reactions/new-reaction')))
  await assertSucceeds(setDoc(doc(partner, 'timeline_event_comment_reactions/r2'), { id: 'r2', comment_id: 'c1', user_id: 'partner', emoji: '❤️', created_at: '2026' }))
  const cascade = writeBatch(partner)
  cascade.delete(doc(partner, 'timeline_event_comment_reactions/r1'))
  cascade.delete(doc(partner, 'timeline_event_comment_reactions/r2'))
  cascade.delete(doc(partner, 'timeline_event_comments/c1'))
  cascade.delete(doc(partner, 'timeline_photos/p1'))
  cascade.delete(doc(partner, 'timeline_events/e1'))
  await assertSucceeds(cascade.commit())
  await assertSucceeds(setDoc(doc(newUser, 'invites/i1'), { id: 'i1', couple_id: 'new-root', email: 'invitee@example.test', created_by: 'new', status: 'pending', created_at: '2026' }))
  const invitee = env.authenticatedContext('invitee', { email: 'invitee@example.test', email_verified: true }).firestore()
  await assertSucceeds(getDocs(query(collection(invitee, 'invites'), where('email', '==', 'invitee@example.test'))))
  const accept = writeBatch(invitee)
  accept.update(doc(invitee, 'invites/i1'), { status: 'accepted', accepted_by: 'invitee', accepted_at: '2026' })
  accept.set(doc(invitee, 'couple_members/m3'), { id: 'm3', couple_id: 'new-root', user_id: 'invitee', role: 'partner', created_at: '2026' })
  accept.set(doc(invitee, 'access/new-root/members/invitee'), { couple_id: 'new-root', user_id: 'invitee', role: 'partner', membership_id: 'm3', invite_id: 'i1' })
  accept.set(doc(invitee, 'access/new-root/slots/partner'), { user_id: 'invitee', membership_id: 'm3', invite_id: 'i1' })
  accept.set(doc(invitee, 'user_roots/invitee'), { root_id: 'new-root', membership_id: 'm3', invite_id: 'i1' })
  await assertSucceeds(accept.commit())
  await assertSucceeds(setDoc(doc(newUser, 'invites/i2'), { id: 'i2', couple_id: 'new-root', email: 'other@example.test', created_by: 'new', status: 'pending', created_at: '2026' }))
  const second = writeBatch(other)
  second.update(doc(other, 'invites/i2'), { status: 'accepted', accepted_by: 'other', accepted_at: '2026' })
  second.set(doc(other, 'couple_members/m4'), { id: 'm4', couple_id: 'new-root', user_id: 'other', role: 'partner', created_at: '2026' })
  second.set(doc(other, 'access/new-root/members/other'), { couple_id: 'new-root', user_id: 'other', role: 'partner', membership_id: 'm4', invite_id: 'i2' })
  second.set(doc(other, 'access/new-root/slots/partner'), { user_id: 'other', membership_id: 'm4', invite_id: 'i2' })
  second.set(doc(other, 'user_roots/other'), { root_id: 'new-root', membership_id: 'm4', invite_id: 'i2' })
  await assertFails(second.commit())
  console.log('Firestore permission checks passed')
} finally { await env.cleanup() }
