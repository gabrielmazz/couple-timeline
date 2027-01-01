import { describe, expect, it } from 'vitest'
import { filterMemoryPhotos, memoryPlaces, recap, type MemoryEvent, type MemoryPhoto } from './model'

const sample = (id: string, location_name: string | null, month: string): MemoryEvent => ({
  id, couple_id: 'root', event_date: `2026-${month}-01`, year: 2026, title: 'Passeio', subtitle: null, description: null, location_name, event_time: null, category: 'Viagem', tags: [], music_url: null, cover_photo_path: null, created_by: 'user', created_at: '2026', updated_at: '2026', timelineName: 'Nossa história',
})

describe('memórias', () => {
  it('agrupa lugares sem duplicar caixa e espaços e ignora ausência de local', () => {
    const events = [sample('a', ' Cascavel  PR ', '01'), sample('b', 'cascavel PR', '02'), sample('c', null, '12')]
    expect(memoryPlaces(events).map(p => p.events.length)).toEqual([2])
    expect(recap(events, 5)).toMatchObject({ events: 3, photos: 5, locations: 1, months: [1,1,0,0,0,0,0,0,0,0,0,1], categories: [['Viagem',3]] })
  })
  it('combina filtros sem alterar os dados de origem', () => {
    const events = [sample('a', 'Cascavel', '01'), sample('b', 'Curitiba', '02')]
    const photos: MemoryPhoto[] = events.map(event => ({ id: event.id, event_id: event.id, storage_path: 'fixture', position: 0, caption: null, created_at: '2026', event }))
    expect(filterMemoryPhotos(photos, 'cascavel', new Set(['a']), true, '01').map(item => item.id)).toEqual(['a'])
    expect(filterMemoryPhotos(photos, '', new Set(['a']), true, '02')).toEqual([])
    expect(photos).toHaveLength(2)
  })
})
