import { collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import type { CoupleCalendarEntry } from '../../types/database'
import { requireUser } from '../timeline/queries'
import { goalSchema, normalizeGoal, validateGoalYear, type GoalValues, type YearlyGoal } from './model'

const goalsCollection = 'couple_yearly_goals'

export async function getGoalsRootId() {
  const user = await requireUser()
  const root = await getDoc(doc(firestore, 'user_roots', user.id))
  if (!root.exists()) return null
  const id = root.data().root_id as string
  const [couple, access] = await Promise.all([
    getDoc(doc(firestore, 'couples', id)),
    getDoc(doc(firestore, 'access', id, 'members', user.id)),
  ])
  if (!couple.exists() || couple.data().parent_id !== null || !access.exists() || !['owner', 'partner'].includes(access.data().role)) {
    throw new Error('Não foi possível acessar as metas do casal.')
  }
  return id
}

export function watchYearlyGoals(coupleId: string, year: number, onChange: (items: YearlyGoal[]) => void, onError: (error: Error) => void) {
  validateGoalYear(year)
  return onSnapshot(query(collection(firestore, goalsCollection), where('couple_id', '==', coupleId), where('year', '==', year)), snapshot => {
    onChange(snapshot.docs.map(item => normalizeGoal({ ...item.data(), id: item.id } as YearlyGoal)))
  }, onError)
}

export async function saveYearlyGoal(coupleId: string, year: number, values: GoalValues, goal?: YearlyGoal) {
  const parsed = goalSchema.parse(values)
  validateGoalYear(year)
  if (goal) {
    if (goal.couple_id !== coupleId || goal.year !== year) throw Error('A meta pertence a outro ano ou casal.')
    // Preserve concurrent completion by another account. Reject stale checklist edits.
    const ref=doc(firestore,goalsCollection,goal.id)
    await runTransaction(firestore,async tx=>{
      const snap=await tx.get(ref)
      if(!snap.exists()) throw Error('A meta não existe mais.')
      const current=normalizeGoal(snap.data() as YearlyGoal)
      if(current.couple_id!==coupleId||current.year!==year||current.updated_at?.toMillis()!==goal.updated_at?.toMillis()) throw Error('A meta mudou. Reabra o formulário antes de salvar.')
      if(current.completed&&parsed.steps.some(step=>!step.completed)) throw Error('Reabra a meta antes de criar etapas pendentes.')
      tx.update(ref,{...parsed,updated_at:serverTimestamp()})
    })
    return
  }
  const user = await requireUser()
  const ref = doc(collection(firestore, goalsCollection))
  await setDoc(ref, { id: ref.id, couple_id: coupleId, year, ...parsed, completed: false, completed_by: null, completed_at: null,
    created_by: user.id, created_at: serverTimestamp(), updated_at: serverTimestamp() })
}

export async function setYearlyGoalCompleted(goal: YearlyGoal, completed: boolean) {
  const user = await requireUser()
  const ref = doc(firestore, goalsCollection, goal.id)
  await runTransaction(firestore, async tx => {
    const snapshot = await tx.get(ref)
    if (!snapshot.exists()) throw Error('A meta não existe mais.')
    const current = snapshot.data() as YearlyGoal
    if (current.couple_id !== goal.couple_id || current.year !== goal.year) throw Error('A meta foi alterada.')
    if (current.completed === completed) return
    if (completed && (current.steps ?? []).some(step=>!step.completed)) throw Error('Conclua as etapas antes de concluir a meta.')
    tx.update(ref, { completed, completed_by: completed ? user.id : null, completed_at: completed ? serverTimestamp() : null, updated_at: serverTimestamp() })
  })
}

export async function deleteYearlyGoal(goal: YearlyGoal) {
  await deleteDoc(doc(firestore, goalsCollection, goal.id))
}


export async function setYearlyGoalStep(goal: YearlyGoal, index:number, checked:boolean) {
  const ref=doc(firestore,goalsCollection,goal.id)
  await runTransaction(firestore,async tx=>{
    const snap=await tx.get(ref)
    if(!snap.exists()) throw Error('A meta foi excluída.')
    const current=normalizeGoal(snap.data() as YearlyGoal)
    if(current.couple_id!==goal.couple_id||current.year!==goal.year||current.completed) throw Error('Reabra a meta antes de alterar as etapas.')
    if(current.steps.length!==goal.steps.length || current.steps.some((step,i)=>step.title!==goal.steps[i]?.title) || !current.steps[index]) throw Error('As etapas foram alteradas. Tente novamente.')
    const steps=current.steps.map((step,i)=>i===index?{...step,completed:checked}:step)
    tx.update(ref,{steps,updated_at:serverTimestamp()})
  })
}

export async function listGoalCalendarEntries(coupleId:string,year:number) {
  validateGoalYear(year)
  if(await getGoalsRootId()!==coupleId) throw Error('Sem acesso ao calendário.')
  const snap=await getDocs(query(collection(firestore,'couple_calendar_entries'),where('couple_id','==',coupleId),where('event_date','>=',`${year}-01-01`),where('event_date','<=',`${year}-12-31`),orderBy('event_date'),limit(101)))
  return {entries:snap.docs.slice(0,100).map(item=>({...item.data(),id:item.id}) as CoupleCalendarEntry),truncated:snap.size>100}
}
