import { collection, deleteDoc, doc, getDoc, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'
import { firestore } from '../firebase/client'
import { requireUser } from '../timeline/queries'
import { goalSchema, validateGoalYear, type GoalValues, type YearlyGoal } from './model'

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
    onChange(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as YearlyGoal))
  }, onError)
}

export async function saveYearlyGoal(coupleId: string, year: number, values: GoalValues, goal?: YearlyGoal) {
  const parsed = goalSchema.parse(values)
  validateGoalYear(year)
  if (goal) {
    if (goal.couple_id !== coupleId || goal.year !== year) throw Error('A meta pertence a outro ano ou casal.')
    // Editing the description never overwrites completion made by the partner.
    await updateDoc(doc(firestore, goalsCollection, goal.id), { ...parsed, updated_at: serverTimestamp() })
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
    tx.update(ref, { completed, completed_by: completed ? user.id : null, completed_at: completed ? serverTimestamp() : null, updated_at: serverTimestamp() })
  })
}

export async function deleteYearlyGoal(goal: YearlyGoal) {
  await deleteDoc(doc(firestore, goalsCollection, goal.id))
}
