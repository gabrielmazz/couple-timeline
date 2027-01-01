import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore'
const env = await initializeTestEnvironment({projectId:'demo-couple-test',firestore:{rules:readFileSync('firestore.rules','utf8')}})
const owner=env.authenticatedContext('owner').firestore()
const partner=env.authenticatedContext('partner').firestore()
const other=env.authenticatedContext('other').firestore()
const anon=env.unauthenticatedContext().firestore()
try {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore()
    const seed={
      'couples/root':{id:'root',visibility:'public',parent_id:null},
      'couples/child':{id:'child',visibility:'public',parent_id:'root'},
      'couples/other':{id:'other',visibility:'public',parent_id:null},
      'access/root/members/owner':{role:'owner'},'access/root/members/partner':{role:'partner'},
      'access/other/members/other':{role:'owner'},
      'timeline_events/e1':{couple_id:'child'},'timeline_events/other-event':{couple_id:'other'},
    }
    await Promise.all(Object.entries(seed).map(([path,value])=>setDoc(doc(db,path),value)))
  })
  const location=(db,event='e1',root='root')=>doc(db,'couple_memory_locations',root,'events',event)
  const value={event_id:'e1',latitude:-24.95,longitude:-53.45,updated_by:'owner',updated_at:serverTimestamp()}
  await assertSucceeds(setDoc(location(owner),value))
  await assertSucceeds(getDoc(location(partner)))
  if((await assertSucceeds(getDocs(collection(partner,'couple_memory_locations/root/events')))).size!==1)throw Error('Marcação não sincronizou')
  await assertFails(getDoc(location(anon)))
  await assertFails(getDoc(location(other)))
  await assertFails(getDocs(collection(anon,'couple_memory_locations/root/events')))
  await assertFails(setDoc(location(owner,'missing'),{...value,event_id:'missing'}))
  await assertFails(setDoc(location(owner,'other-event'),{...value,event_id:'other-event'}))
  await assertFails(setDoc(location(owner,'e1','other'),value))
  await assertFails(setDoc(location(owner),{...value,latitude:91}))
  await assertFails(setDoc(location(owner),{...value,longitude:181}))
  await assertFails(setDoc(location(owner),{...value,latitude:NaN}))
  await assertFails(setDoc(location(owner),{...value,updated_by:'partner'}))
  await assertFails(setDoc(location(owner),{...value,private:'extra'}))
  await assertSucceeds(setDoc(location(partner),{...value,latitude:12,updated_by:'partner'}))
  await assertFails(deleteDoc(location(other)))
  await assertSucceeds(deleteDoc(location(partner)))
  console.log('Locais privados: regras de criação, leitura, edição, validação e remoção passaram.')
} finally { await env.cleanup() }
