import { describe, expect, it } from 'vitest'
import { upcomingOccurrences } from './month'
import { calendarIcs } from './ics'
import { dueReminders } from './reminders'
import type { CoupleCalendarEntry } from '../../types/database'
const entry=(id:string,event_date:string,recurrence:'none'|'yearly'='none'):CoupleCalendarEntry=>({id,event_date,recurrence,couple_id:'private',title:'Lembrete, nós; dois\nINJETADO',description:null,event_time:null,location_name:null,category:'other' as never,reminder_days_before:3,created_by:null,created_at:'',updated_at:''})
describe('planejamento',()=>{
  it('resolve recorrências de fim de ano dentro dos próximos 30 dias',()=>{
    const now=new Date(2026,11,29,12)
    const upcoming=upcomingOccurrences([entry('a','2020-01-02','yearly'),entry('b','2027-01-10'),entry('c','2027-03-01')],now)
    expect(upcoming.map(e=>e.occurrence)).toEqual(['2027-01-02','2027-01-10'])
    expect(dueReminders(upcoming,new Date(2026,11,31,12)).map(e=>e.id)).toEqual(['a'])
  })
  it('exporta datas, alarmes e texto escapado sem injeção de linhas',()=>{
    const entries=upcomingOccurrences([entry('a','2027-01-02')],new Date(2027,0,1))
    const file=calendarIcs(entries,new Date('2027-01-01T00:00:00Z'))
    expect(file).toContain('DTSTART;VALUE=DATE:20270102')
    expect(file).toContain('TRIGGER:-P3D')
    expect(file).toContain('SUMMARY:Lembrete\\, nós\\; dois\\nINJETADO')
    expect(file).not.toContain('\r\nINJETADO')
  })
})
