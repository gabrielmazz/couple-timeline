import { describe, expect, it } from 'vitest'
import { filterGoals, goalProgress, goalSchema, goalStepProgress, normalizeGoal, responsibleLabel, newGoalValues, validateGoalYear, type YearlyGoal } from './model'

const goal = (id: string, title: string, completed: boolean, month: number | null): YearlyGoal => ({
  ...newGoalValues(), id, title, completed, target_month: month,
  couple_id: 'root', year: 2027, completed_at: null, completed_by: null, created_by: 'owner', created_at: null, updated_at: null,
})
describe('metas anuais', () => {
  it('calcula progresso anual inclusive quando a lista está vazia', () => {
    expect(goalProgress([])).toEqual({ total: 0, completed: 0, pending: 0, percent: 0 })
    expect(goalProgress([goal('a', 'Meta A', true, null), goal('b', 'Meta B', false, 5), goal('c', 'Meta C', false, 2)])).toEqual({ total: 3, completed: 1, pending: 2, percent: 33 })
  })
  it('busca sem acentos, separa estados e ordena prazos das pendentes', () => {
    const goals = [goal('a', 'Café', true, 1), goal('b', 'Férias', false, 8), goal('c', 'Casa', false, 2), goal('d', 'Café juntos', false, null)]
    expect(filterGoals(goals, 'all', '').map(value => value.id)).toEqual(['c', 'b', 'd', 'a'])
    expect(filterGoals(goals, 'pending', 'cafe').map(value => value.id)).toEqual(['d'])
    expect(filterGoals(goals, 'completed', 'cafe').map(value => value.id)).toEqual(['a'])
  })
  it('valida título, mês e ano', () => {
    expect(goalSchema.parse({ ...newGoalValues(), title: '  Viajar  ' }).title).toBe('Viajar')
    expect(goalSchema.safeParse({ ...newGoalValues(), title: ' ' }).success).toBe(false)
    expect(goalSchema.safeParse({ ...newGoalValues(), title: 'Meta', target_month: 13 }).success).toBe(false)
    expect(validateGoalYear(2027)).toBe(2027)
    expect(() => validateGoalYear(2027.5)).toThrow()
  })
})

it('mantém metas antigas e valida etapas e responsável',()=>{
  const legacy=goal('a','Viajar',false,null); legacy.steps=undefined as never; legacy.responsible=undefined as never; legacy.calendar_entry_id=undefined as never
  expect(normalizeGoal(legacy)).toMatchObject({steps:[],responsible:'both',calendar_entry_id:null})
  expect(goalStepProgress({...legacy,steps:[{title:'Comprar passagens',completed:true},{title:'Fazer reservas',completed:false}]})).toEqual({done:1,total:2,percent:50})
  expect(goalSchema.safeParse({...newGoalValues(),title:'Viajar',steps:Array.from({length:9},()=>({title:'Etapa',completed:false}))}).success).toBe(false)
  expect(responsibleLabel('creator','partner','owner')).toBe('Seu par')
  expect(responsibleLabel('other','partner','owner')).toBe('Você')
})
