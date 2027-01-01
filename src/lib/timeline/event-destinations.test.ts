import { describe, expect, it } from 'vitest'
import { eventDateMonthKey, linkedTimelinesForEventDate, parseEventDateInput, timelineMonthKey } from './event-destinations'

const timelines = [
  { id: 'root', name: 'Principal', parent_id: null, created_at: '2025-01-01T12:00:00' },
  { id: 'dec', name: 'Dezembro', parent_id: 'root', created_at: '2026-12-04T12:00:00' },
  { id: 'jan1', name: 'Janeiro 1', parent_id: 'root', created_at: '2027-01-01T12:00:00' },
  { id: 'jan2', name: 'Janeiro 2', parent_id: 'root', created_at: '2027-01-29T12:00:00' },
  { id: 'jan26', name: 'Janeiro de 2026', parent_id: 'root', created_at: '2026-01-01T12:00:00' },
  { id: 'invalid', name: 'Incompatível', parent_id: 'root', created_at: 'invalid' },
]
describe('timelines vinculadas por data', () => {
  it('exibe apenas os vínculos do mesmo mês e ano, inclusive no primeiro e último dia', () => {
    expect(linkedTimelinesForEventDate(timelines, '2027-01-01').map(t => t.id)).toEqual(['jan1', 'jan2'])
    expect(linkedTimelinesForEventDate(timelines, '2027-01-31').map(t => t.id)).toEqual(['jan1', 'jan2'])
    expect(linkedTimelinesForEventDate(timelines, '2026-12-31').map(t => t.id)).toEqual(['dec'])
    expect(linkedTimelinesForEventDate(timelines, '2026-01-01').map(t => t.id)).toEqual(['jan26'])
  })
  it('não exibe vínculos enquanto a data estiver vazia, inválida ou sem resultados', () => {
    for (const date of ['', '2027-02-30', '2027-02', '2027-02-15']) expect(linkedTimelinesForEventDate(timelines, date)).toEqual([])
    expect(eventDateMonthKey('2028-02-29')).toBe('2028-02')
    expect(timelineMonthKey('invalid')).toBeNull()
  })
  it('preserva apenas o vínculo legado do evento em edição no período original', () => {
    const existing = { coupleId: 'dec', eventDate: '2027-01-10' }
    const options = linkedTimelinesForEventDate(timelines, '2027-01-15', existing)
    expect(options.map(t => [t.id, t.existingOutsidePeriod])).toEqual([['dec', true], ['jan1', false], ['jan2', false]])
    expect(linkedTimelinesForEventDate(timelines, '2027-02-01', existing)).toEqual([])
  })
  it('interpreta DD/MM/YYYY sem inverter dia e mês', () => {
    expect(parseEventDateInput('15/12/2026')).toBe('2026-12-15')
    expect(parseEventDateInput('05/02/2027')).toBe('2027-02-05')
    expect(parseEventDateInput('29/02/2027')).toBeNull()
    expect(parseEventDateInput('2027-01-01')).toBe('2027-01-01')
  })
  it('usa a mesma leitura local de timestamp que o filtro do dashboard', () => {
    const date = new Date('2027-01-01T00:30:00Z')
    expect(timelineMonthKey(date.toISOString())).toBe(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
    expect(eventDateMonthKey('2027-01-01')).toBe('2027-01')
  })
})
