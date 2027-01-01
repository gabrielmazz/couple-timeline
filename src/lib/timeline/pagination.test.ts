import { describe, expect, it } from 'vitest'
import { mergeTimelinePage, rangeCanFollowCursor, timelineDateRanges } from './pagination'

const row = (id: string, event_date: string) => ({ id, event_date })
describe('timeline pagination', () => {
  it('merges timelines using a global stable date/id cursor', () => {
    const a = [row('a','2027-01-01'), row('c','2027-01-02'), row('e','2027-01-03')]
    const b = [row('b','2027-01-01'), row('d','2027-01-02'), row('f','2027-01-04')]
    expect(mergeTimelinePage([a,b],3,'asc')).toEqual({ items:[a[0],b[0],a[1]],nextCursor:{eventDate:'2027-01-02',id:'c'} })
    expect(mergeTimelinePage([a,b],3,'desc')).toEqual({ items:[b[2],a[2],b[1]],nextCursor:{eventDate:'2027-01-02',id:'d'} })
    expect(mergeTimelinePage([[b[0]],[b[0]]],3,'asc')).toEqual({items:[b[0]],nextCursor:null})
  })
  it('uses bounded half-open civil date ranges even across years', () => {
    expect(timelineDateRanges({year:null,month:12,sortOrder:'desc'},[2026,2027])).toEqual([
      {from:'2026-12-01',until:'2027-01-01'},{from:'2027-12-01',until:'2028-01-01'}
    ])
    expect(timelineDateRanges({year:2026,month:null,sortOrder:'asc'},[])).toEqual([{from:'2026-01-01',until:'2027-01-01'}])
    expect(timelineDateRanges({year:null,month:null,sortOrder:'asc'},[])).toEqual([{}])
    expect(rangeCanFollowCursor({from:'2026-01-01',until:'2027-01-01'},{eventDate:'2027-01-01',id:'x'},'asc')).toBe(false)
    expect(rangeCanFollowCursor({from:'2027-01-01',until:'2028-01-01'},{eventDate:'2027-01-01',id:'x'},'desc')).toBe(true)
  })
})
