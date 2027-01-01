import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, writeBatch, serverTimestamp } from 'firebase/firestore'
const env = await initializeTestEnvironment({projectId: 'demo-couple-test', firestore: {rules: readFileSync('firestore.rules','utf8')}})
const owner=env.authenticatedContext('owner').firestore()
const partner=env.authenticatedContext('partner').firestore()
const other=env.authenticatedContext('other').firestore()
const anon=env.unauthenticatedContext().firestore()
try {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    const db=ctx.firestore()
    const fixtures={
      'couples/root': {id:'root',parent_id:null,visibility:'public'},
      'couples/child': {id:'child',parent_id:'root',visibility:'public'},
      'couples/other': {id:'other',parent_id:null,visibility:'public'},
      'access/root/members/owner': {role:'owner'},
      'access/root/members/partner': {role:'partner'},
      'access/other/members/other': {role:'owner'},
      'timeline_events/e1': {couple_id:'child',year:2027},
      'timeline_events/e2': {couple_id:'other',year:2027},
      'timeline_photos/p1': {event_id:'e1'},
      'timeline_photos/p2': {event_id:'e2'},
      'couple_gifts/legacy': {id:'legacy',couple_id:'root',recipient_id:'partner',created_by:'owner',title:'Legado',status:'wanted',is_surprise:true,created_at:'2027',updated_at:'2027'},
    }
    await Promise.all(Object.entries(fixtures).map(([path,data])=>setDoc(doc(db,path),data)))
  })
  const secret={id:'secret',couple_id:'root',recipient_id:'partner',title:'Surpresa',description:null,image_url:null,link_url:null,
    price_min:10,price_max:20,category:'Outro',priority:'medium',status:'wanted',is_surprise:true,related_date:null,
    created_by:'owner',created_at:'2027',updated_at:'2027'}
  const s=db=>doc(db,'couple_surprise_gifts/secret')
  const q=(db,uid)=>query(collection(db,'couple_surprise_gifts'),where('couple_id','==','root'),where('created_by','==',uid))
  await assertSucceeds(setDoc(s(owner),secret))
  await assertSucceeds(getDoc(s(owner)))
  if ((await assertSucceeds(getDocs(q(owner,'owner')))).size !== 1) throw Error('Surpresa não aparece ao autor')
  if ((await assertSucceeds(getDocs(q(partner,'partner')))).size !== 0) throw Error('Vazamento ao destinatário')
  await assertFails(getDoc(s(partner)))
  await assertFails(getDocs(q(partner,'owner')))
  await assertFails(getDoc(s(anon)))
  await assertFails(getDoc(s(other)))
  await assertFails(updateDoc(s(partner),{status:'received'}))
  await assertFails(updateDoc(s(owner),{status:'received'}))
  await assertFails(setDoc(doc(owner,'couple_gifts/secret'),secret))
  await assertSucceeds(getDoc(doc(partner,'couple_gifts/legacy')))
  await assertSucceeds(updateDoc(s(owner),{status:'purchased'}))
  const batch=writeBatch(owner)
  batch.set(doc(owner,'couple_gifts/secret'),{...secret,status:'received'})
  batch.delete(s(owner))
  await assertSucceeds(batch.commit())
  if (!(await assertSucceeds(getDoc(doc(partner,'couple_gifts/secret')))).exists()) throw Error('Entrega não revelou')
  await assertFails(getDoc(s(partner)))
  const f=(db,id='p1',root='root')=>doc(db,'couple_memory_favorites',root,'photos',id)
  await assertSucceeds(setDoc(f(owner),{photo_id:'p1',created_by:'owner',created_at:serverTimestamp()}))
  await assertSucceeds(getDocs(collection(partner,'couple_memory_favorites/root/photos')))
  await assertFails(getDoc(f(anon)))
  await assertFails(getDoc(f(other)))
  await assertFails(setDoc(f(owner,'p2'),{photo_id:'p2',created_by:'owner',created_at:serverTimestamp()}))
  await assertFails(setDoc(f(owner,'p2','other'),{photo_id:'p2',created_by:'owner',created_at:serverTimestamp()}))
  await assertFails(deleteDoc(f(other)))
  await assertSucceeds(deleteDoc(f(partner)))
  await assertSucceeds(getDocs(query(collection(owner,'timeline_events'),where('couple_id','==','child'),where('year','==',2027))))
  console.log('Presente privado, revelação e favoritos: testes de segurança passaram.')
} finally {await env.cleanup()}
