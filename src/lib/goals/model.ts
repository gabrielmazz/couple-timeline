import { z } from 'zod'
import type { Timestamp } from 'firebase/firestore'

export const goalCategories = ['Relacionamento', 'Viagens', 'Saúde', 'Finanças', 'Casa', 'Fé', 'Estudos', 'Outros'] as const
export const goalMonths = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const minGoalYear = 1900
export const maxGoalYear = 2200
export const goalResponsible = ['both','creator','other'] as const
export const goalStepSchema = z.object({title:z.string().trim().min(1).max(160),completed:z.boolean()})
export const goalSchema = z.object({
  title: z.string().trim().min(2, 'Informe um título com pelo menos 2 caracteres.').max(120, 'Use até 120 caracteres.'),
  description: z.string().trim().max(2000, 'Use até 2000 caracteres.'),
  category: z.enum(goalCategories),
  target_month: z.number().int().min(1).max(12).nullable(),
  responsible: z.enum(goalResponsible).default('both'),
  steps: z.array(goalStepSchema).max(8).default([]),
  calendar_entry_id: z.string().min(1).max(100).nullable().default(null),
})
export type GoalValues = z.infer<typeof goalSchema>
export type YearlyGoal = GoalValues & {
  id: string
  couple_id: string
  year: number
  completed: boolean
  completed_by: string | null
  completed_at: Timestamp | null
  created_by: string
  created_at: Timestamp | null
  updated_at: Timestamp | null
}
export type GoalFilter = 'all' | 'pending' | 'completed'
export const newGoalValues = (): GoalValues => ({ title: '', description: '', category: 'Relacionamento', target_month: null, responsible:'both', steps:[], calendar_entry_id:null })

export function goalProgress(goals: Pick<YearlyGoal, 'completed'>[]) {
  const completed = goals.filter(goal => goal.completed).length
  const total = goals.length
  return { total, completed, pending: total - completed, percent: total ? Math.round(completed / total * 100) : 0 }
}

export function filterGoals(goals: YearlyGoal[], filter: GoalFilter, search: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
  const term = normalize(search.trim())
  return goals.filter(goal => (
    (filter === 'all' || goal.completed === (filter === 'completed')) &&
    normalize(`${goal.title} ${goal.description} ${goal.category}`).includes(term)
  )).sort((a, b) => Number(a.completed) - Number(b.completed) ||
    (a.target_month ?? 13) - (b.target_month ?? 13) ||
    (a.created_at?.toMillis() ?? 0) - (b.created_at?.toMillis() ?? 0) ||
    a.id.localeCompare(b.id))
}

export function validateGoalYear(year: number) {
  if (!Number.isInteger(year) || year < minGoalYear || year > maxGoalYear) throw Error('Selecione um ano válido.')
  return year
}


export function normalizeGoal(goal: YearlyGoal): YearlyGoal {
  return { ...goal, responsible:goal.responsible??'both', steps:goal.steps??[], calendar_entry_id:goal.calendar_entry_id??null }
}

export function goalStepProgress(goal: Pick<YearlyGoal,'steps'|'completed'>) {
  const steps=goal.steps??[], total=steps.length, done=steps.filter(step=>step.completed).length
  return {done,total,percent: total ? Math.round(done*100/total) : goal.completed ? 100 : 0}
}

export function responsibleLabel(responsible: GoalValues['responsible'], createdBy: string, userId: string) {
  if(responsible==='both') return 'Nós dois'
  return (responsible==='creator') === (createdBy===userId) ? 'Você' : 'Seu par'
}
