import { Alert, Badge, Button, Card, Group, Select, Stack, Text, TextInput, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { MapPin } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import type { MemoryEvent } from '../../lib/memories/model'
import type { MemoryScope } from '../../lib/memories/queries'
import { deleteMemoryLocation, getLinkedPlanCoordinates, saveMemoryLocation, watchMemoryLocations } from '../../lib/memories/location-queries'
import { parseCoordinates, type Coordinates, type MemoryLocation } from '../../lib/memories/locations'
import './memory-map.css'

const MapCanvas = lazy(() => import('./MemoryMapCanvas'))

export function MemoryMap({ scope, events }: { scope: MemoryScope; events: MemoryEvent[] }) {
  const [points, setPoints] = useState<Map<string, MemoryLocation> | null>(null)
  const [error, setError] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [busy, setBusy] = useState(false)
  const [suggestion, setSuggestion] = useState('')
  useEffect(() => {
    let active = true
    const stop = watchMemoryLocations(scope, data => {
      if (active) { setPoints(data); setError(false) }
    }, () => { if (active) { setPoints(null); setError(true) } })
    return () => { active = false; stop() }
  }, [scope])
  const markers = useMemo(() => events.flatMap(event => {
    const point = points?.get(event.id)
    return point ? [{ ...point, id: event.id, title: event.title, location: event.location_name || event.timelineName }] : []
  }), [events, points])
  const active = events.find(item => item.id === selected)
  const coords = useMemo(() => parseCoordinates(latitude, longitude),[latitude,longitude])
  const selectEvent = (id: string | null) => {
    setSelected(id)
    const value = id ? points?.get(id) : undefined
    setLatitude(value ? String(value.latitude) : '')
    setLongitude(value ? String(value.longitude) : '')
    setSuggestion('')
  }
  const pick = useCallback((value: Coordinates) => {
    setLatitude(String(value.latitude))
    setLongitude(String(value.longitude))
    setSuggestion('')
  }, [])
  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true)
    try { await action(); notifications.show({ color:'green', title:success, message:'A localização do evento foi atualizada.' }) }
    catch (problem) { notifications.show({ color:'red', title:'Não foi possível atualizar', message:problem instanceof Error ? problem.message : 'Tente novamente.' }) }
    finally { setBusy(false) }
  }
  return <Card className="glass-panel memory-map-card" withBorder p="lg"><Stack gap="md">
    <Group justify="space-between" align="flex-start"><Group gap="xs"><MapPin size={22}/><Title order={3} size="h4">Mapa dos lugares visitados</Title></Group><Badge color="pink" variant="light">{markers.length} {markers.length === 1 ? 'local marcado' : 'locais marcados'}</Badge></Group>
    <Text size="sm" c="dimmed">Marquem os lugares dos eventos que realmente aconteceram. As coordenadas são privadas do casal e não serão pesquisadas automaticamente.</Text>
    <Alert variant="light" color="pink" title="Privacidade do mapa">Ao abrir o mapa de fundo, a CARTO e sua infraestrutura de mapas recebem as áreas visualizadas e os dados comuns da conexão. Os títulos e descrições dos eventos não são enviados. Você pode registrar coordenadas sem abrir o mapa.</Alert>
    <Button color="pink" variant="light" onClick={() => setShowMap(value => !value)}>{showMap ? 'Fechar mapa de fundo' : 'Abrir mapa de fundo (CARTO)'}</Button>
    {showMap && <Suspense fallback={<Text size="sm">Preparando mapa…</Text>}><MapCanvas points={markers} draft={active ? coords : null} onPick={active && !busy ? pick : undefined} /></Suspense>}
    {error ? <Alert color="red">Não foi possível ler locais privados. As demais memórias continuam disponíveis.</Alert> :
      <Stack gap="sm">
        <Select searchable clearable label="Evento que você quer marcar" placeholder="Selecione um momento" value={selected}
          disabled={points === null || busy} onChange={selectEvent}
          data={events.map(event => ({value:event.id,label:`${event.title} · ${event.event_date}${points?.has(event.id) ? ' • já marcado' : ''}`}))} />
        {active && <Stack gap="sm">
          <Text size="xs" c="dimmed">Informe latitude e longitude, use o local de um plano vinculado, ou abra o mapa e toque no local.</Text>
          <Group grow align="flex-start"><TextInput label="Latitude" inputMode="decimal" placeholder="-24.95" value={latitude} disabled={busy} onChange={event => setLatitude(event.currentTarget.value)} />
          <TextInput label="Longitude" inputMode="decimal" placeholder="-53.45" value={longitude} disabled={busy} onChange={event => setLongitude(event.currentTarget.value)} /></Group>
          <Button size="compact-sm" variant="subtle" color="pink" disabled={busy} onClick={async () => {
            setBusy(true); setSuggestion('')
            try {
              const value = await getLinkedPlanCoordinates(scope, active)
              if (value) { pick(value); setSuggestion('Coordenadas de um plano concluído vinculado a este evento. Confirme em Salvar local.') }
              else setSuggestion('Não há coordenadas de plano concluído vinculado a este evento.')
            } catch (problem) { setSuggestion(problem instanceof Error ? problem.message : 'Não foi possível localizar o plano.') }
            finally { setBusy(false) }
          }}>Usar coordenadas do plano vinculado</Button>
          {suggestion && <Text c="dimmed" size="xs" role="status">{suggestion}</Text>}
          <Group><Button disabled={!coords || busy || points === null} color="pink" onClick={() => coords && void run(() => saveMemoryLocation(scope,active,coords),'Local salvo')}>Salvar local</Button>
            {points?.has(active.id) && <Button color="red" variant="subtle" disabled={busy} onClick={() => void run(async () => { await deleteMemoryLocation(scope,active); setLatitude(''); setLongitude('') },'Marcação removida')}>Remover marcação</Button>}</Group>
        </Stack>}
        {markers.length > 0 && <Stack gap="xs"><Text fw={600} size="sm">Marcações do ano</Text>{markers.map(marker => <Group key={marker.id} justify="space-between" wrap="nowrap"><Text size="sm" lineClamp={2}>{marker.title} · {marker.location}</Text><Button color="pink" size="compact-sm" variant="subtle" disabled={busy} onClick={() => selectEvent(marker.id)}>Editar</Button></Group>)}</Stack>}
      </Stack>}
  </Stack></Card>
}
