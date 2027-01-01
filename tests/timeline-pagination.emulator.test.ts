import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDocs, query, setDoc, where, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = vi.hoisted(() => ({ db: null as Firestore | null }))
vi.mock('../src/lib/firebase/client', () => ({
  get firestore() { return fixture.db },
  firebaseAuth: { authStateReady: async () => {}, currentUser: { uid: 'owner', email: 'owner@example.test' } },
}))
vi.mock('../src/lib/timeline/storage', () => ({ createSignedUrlMap: async () => new Map() }))
import { fetchTimeline } from '../src/lib/timeline/queries'

const projectId = 'demo-couple-test'
const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST)
describe.skipIf(!enabled)('Firestore timeline pagination', () => {
  let env: RulesTestEnvironment
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId,
      firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    })
    fixture.db = env.authenticatedContext('owner').firestore() as unknown as Firestore
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore()
      const root = { id: 'root', parent_id: null, visibility: 'private', created_by: 'owner', name: 'Root', created_at: '2026' }
      const data = {
        'couples/root': root,
        'couples/child': { ...root, id: 'child', parent_id: 'root', name: 'Child' },
        'access/root/members/owner': { couple_id: 'root', user_id: 'owner', role: 'owner', membership_id: 'm1' },
        'user_roots/owner': { root_id: 'root', membership_id: 'm1' },
      }
      await Promise.all(Object.entries(data).map(([path, value]) => setDoc(doc(db,path),value)))
      const rows = [
        ['a','root','2026-12-30'], ['b','child','2026-12-31'], ['c','root','2026-12-31'],
        ['d','child','2027-01-01'], ['e','root','2027-01-01'], ['f','child','2027-01-02'],
        ['g','root','2027-12-31'], ['h','child','2028-02-01'],
      ]
      await Promise.all(rows.map(([id,couple_id,event_date]) => setDoc(doc(db,'timeline_events',id), { id, couple_id, event_date, year: Number(event_date.slice(0,4)), created_by: 'owner', updated_at: '2027', title: id })))
      await Promise.all(['2027-01-01','2027-02-01'].map((month_start, index) => setDoc(doc(db,'couple_monthly_plans',`p${index}`), { id: `p${index}`, couple_id: 'root', month_start, created_by:'owner', title: 'Plano' })))
    })
  }, 30000)
  afterAll(async () => { if (env) await env.cleanup() })
  it('paginates across root and child through identical dates, both directions', async () => {
    for (const sortOrder of ['asc','desc'] as const) {
      const ids: string[] = []
      let cursor = null
      let years: number[] | undefined
      do {
        const page = await fetchTimeline('root', { filters: { year: null, month: null, sortOrder }, cursor, knownYears: years, pageSize: 2 })
        expect(page.events.length).toBeLessThanOrEqual(2)
        expect(page.includesChildren).toBe(true)
        ids.push(...page.events.map(event => event.id))
        years = page.years
        cursor = page.nextCursor
      } while (cursor && ids.length < 10)
      expect(ids).toEqual(sortOrder === 'asc' ? ['a','b','c','d','e','f','g','h'] : ['h','g','f','e','d','c','b','a'])
      expect(years).toEqual([2026,2027,2028])
    }
  }, 30000)
  it('filters one month across years, and restricts monthly plan queries', async () => {
    const page = await fetchTimeline('root', { filters: { year: null, month: 12, sortOrder: 'asc' }, pageSize: 8 })
    expect(page.events.map(event => event.id)).toEqual(['a','b','c','g'])
    const plans = await getDocs(query(collection(fixture.db!, 'couple_monthly_plans'), where('couple_id','==','root'),where('month_start','==','2027-01-01')))
    expect(plans.docs.map(item => item.id)).toEqual(['p0'])
  }, 30000)
})
