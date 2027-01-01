import { PageHero, PageState, PageError, SummaryCard, SummaryGrid } from '../components/planning/PlanningUI'
import { ActionIcon, Alert, Badge, Button, Card, Container, Group, Image, Loader, Modal, NumberInput, Paper, Select, SimpleGrid, Stack, Switch, Tabs, Text, TextInput, ThemeIcon, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { CalendarDays, Camera, ChevronLeft, ChevronRight, GalleryHorizontalEnd, Heart, MapPin } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../components/auth/auth-context'
import { filterMemoryPhotos, memoryPlaces, recap, type MemoryEvent, type MemoryPhoto } from '../lib/memories/model'
import { getMemoryEvents, getMemoryPhotos, getMemoryScope, setFavoritePhoto, watchFavoritePhotos, type MemoryScope } from '../lib/memories/queries'
import { createSignedUrlMap } from '../lib/timeline/storage'
import { formatDate, getErrorMessage } from '../lib/utils'
import { MemoryMap } from '../components/memories/MemoryMap'
import './memories.css'

const months = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const pageSize = 24
type ScopeState = { scope: MemoryScope | null; error?: string }

function MemoriesYear({ scope, year }: { scope: MemoryScope; year: number }) {
  const [events, setEvents] = useState<MemoryEvent[] | null>(null)
  const [photos, setPhotos] = useState<MemoryPhoto[] | null>(null)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [favorites, setFavorites] = useState<Set<string> | null>(null)
  const [favoriteError, setFavoriteError] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState('recap')
  const [search, setSearch] = useState('')
  const [month, setMonth] = useState<string | null>(null)
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [preview, setPreview] = useState<MemoryPhoto | null>(null)

  useEffect(() => {
    let active = true
    getMemoryEvents(scope, year).then(async list => {
      if (!active) return
      setEvents(list)
      try {
        const result = await getMemoryPhotos(scope, list)
        if (active) setPhotos(result)
      } catch (e) {
        if (active) setPhotoError(getErrorMessage(e, 'Não foi possível carregar o álbum.'))
      }
    }).catch(e => { if (active) setError(getErrorMessage(e, 'Não foi possível carregar as memórias.')) })
    return () => { active = false }
  }, [scope, year])

  useEffect(() => {
    let active = true
    const unsubscribe = watchFavoritePhotos(scope, ids => {
      if (active) { setFavorites(ids); setFavoriteError(false) }
    }, () => { if (active) setFavoriteError(true) })
    return () => { active = false; unsubscribe() }
  }, [scope])

  const summary = useMemo(() => recap(events ?? [], photos?.length ?? null), [events, photos])
  const locations = useMemo(() => memoryPlaces(events ?? []), [events])
  const visible = useMemo(() => filterMemoryPhotos(photos ?? [], search, favorites ?? new Set(), favoritesOnly, month), [photos, search, favorites, favoritesOnly, month])
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / pageSize)))
  const shown = useMemo(() => visible.slice((currentPage - 1) * pageSize, currentPage * pageSize), [visible, currentPage])
  const signedPaths = useMemo(() => tab === 'album' ? [...new Set(shown.map(item => item.storage_path))].sort() : [], [tab, shown])
  // The signed map is local to this year/session, and never persisted.
  const signedPathKey = JSON.stringify(signedPaths)
  const [signed, setSigned] = useState<{ key: string; urls: Map<string, string | null>; error?: string }>({ key: '', urls: new Map() })
  const [signRetry, setSignRetry] = useState(0)
  const signKey = `${signedPathKey}:${signRetry}`
  useEffect(() => {
    let active = true
    const paths = JSON.parse(signedPathKey) as string[]
    if (paths.length) void createSignedUrlMap(paths).then(urls => {
      if (active) setSigned({ key: signKey, urls })
    }).catch(() => { if (active) setSigned({ key: signKey, urls: new Map(), error: 'Não foi possível abrir as imagens. Tente novamente.' }) })
    return () => { active = false }
  }, [signedPathKey, signKey])
  const urls = signed.key === signKey ? signed.urls : new Map<string, string | null>()

  async function toggle(photo: MemoryPhoto) {
    if (busy || !favorites || favoriteError) return
    setBusy(photo.id)
    try { await setFavoritePhoto(scope, photo, !favorites.has(photo.id)) }
    catch (e) { notifications.show({ color: 'red', title: 'Não foi possível alterar o favorito', message: getErrorMessage(e) }) }
    finally { setBusy(null) }
  }

  if (error) return <PageError title="Memórias indisponíveis" message={error}/>
  if (!events) return <Group justify="center" py={80}><Loader color="pink" aria-label="Carregando memórias" /></Group>
  return <Stack gap="lg">
    <SummaryGrid>
      <SummaryCard label="Momentos" value={summary.events} icon={<CalendarDays size={21}/>} />
      <SummaryCard label="Fotos" value={summary.photos ?? (photoError ? '—' : '…')} icon={<Camera size={21}/>} />
      <SummaryCard label="Lugares" value={summary.locations} icon={<MapPin size={21}/>} />
    </SummaryGrid>
    <Tabs value={tab} onChange={value => { setTab(value ?? 'recap'); setPreview(null) }} color="pink" variant="outline" keepMounted={false}>
      <Tabs.List className="memories-tabs"><Tabs.Tab value="recap">Retrospectiva</Tabs.Tab><Tabs.Tab value="places">Lugares</Tabs.Tab><Tabs.Tab value="album">Álbum</Tabs.Tab></Tabs.List>
      <Tabs.Panel value="recap" pt="lg">
        {events.length === 0 ? <PageState icon={<CalendarDays size={28}/>} title="Ainda não há momentos neste ano" message="Cada registro na timeline se torna parte da história de vocês." action={<Button component={Link} to={`/timeline/${scope.rootId}`} color="pink">Ver nossa timeline</Button>}/> :
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
            <Card className="glass-panel" withBorder p="lg"><Title order={2} size="h4" mb="md">Momentos por mês</Title><div className="memories-chart" role="group" aria-label="Quantidade de momentos por mês">
              {summary.months.map((value, i) => <div className="memories-chart-column" key={months[i]} aria-label={`${months[i]}: ${value} momentos`}><Text size="xs" fw={700}>{value}</Text><div className="memories-chart-track"><span style={{ height: `${value / Math.max(1, ...summary.months) * 100}%` }} /></div><Text size="xs" c="dimmed">{months[i].slice(0,3)}</Text></div>)}
            </div></Card>
            <Card className="glass-panel" withBorder p="lg"><Title order={2} size="h4" mb="md">Tipos de momento</Title><Stack gap="xs">{summary.categories.map(([category, count]) => <div key={category}><Group justify="space-between" wrap="nowrap"><Text size="sm">{category}</Text><Text size="sm" fw={700}>{count}</Text></Group><div className="memories-category-track"><span style={{ width: `${count / summary.events * 100}%` }} /></div></div>)}</Stack></Card>
          </SimpleGrid>}
      </Tabs.Panel>
      <Tabs.Panel value="places" pt="lg">
        {tab === "places" && <MemoryMap scope={scope} events={events}/>}
        <Alert color="pink" variant="light" mb="md" title="Mapa de memórias">{'Os lugares vêm dos textos que vocês registraram. Não pesquisamos endereços ou coordenadas automaticamente. Ao tocar em Abrir no Maps, o nome do local será enviado ao Google Maps para pesquisa.'}</Alert>
        {locations.length === 0 ? <PageState icon={<MapPin size={25}/>} title="Não há locais registrados neste ano."/> :
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">{locations.map(location => <Card key={location.name} className="glass-panel" withBorder p="lg"><Group wrap="nowrap" align="flex-start"><ThemeIcon color="pink" variant="light" size="lg"><MapPin size={20} /></ThemeIcon><Stack gap="xs" className="memories-place-info"><Title order={3} size="h4">{location.name}</Title><Badge variant="light" color="pink">{location.events.length} {location.events.length === 1 ? 'momento' : 'momentos'}</Badge>{location.events.slice(0,3).map(event => <Text key={event.id} c="dimmed" size="sm">{formatDate(event.event_date)} · {event.title}</Text>)}{location.events.length > 3 && <Text c="dimmed" size="xs">+ {location.events.length - 3} momentos</Text>}<Button component="a" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.name)}`} target="_blank" rel="noopener noreferrer" variant="light" color="pink" size="sm">Abrir no Maps</Button></Stack></Group></Card>)}</SimpleGrid>}
      </Tabs.Panel>
      <Tabs.Panel value="album" pt="lg">
        <Stack gap="md">
          <Group align="flex-end" wrap="wrap"><TextInput label="Buscar fotos" placeholder="Evento, legenda, local…" value={search} onChange={event => { setSearch(event.currentTarget.value); setPage(1); setPreview(null) }} /><Select label="Mês" placeholder="Todos os meses" clearable value={month} data={months.map((label,i) => ({ label, value: String(i+1).padStart(2,'0') }))} onChange={value => { setMonth(value); setPage(1); setPreview(null) }} /><Switch label="Só favoritas" checked={favoritesOnly} disabled={!favorites || favoriteError} onChange={event => { setFavoritesOnly(event.currentTarget.checked); setPage(1); setPreview(null) }} /></Group>
          {favoriteError && <Alert color="yellow">Os favoritos estão indisponíveis. As fotos continuam acessíveis.</Alert>}
          {photoError ? <PageError title="Álbum indisponível" message={photoError}/> : !photos ? <Loader aria-label="Carregando fotos" color="pink" /> : !visible.length ? <PageState icon={<GalleryHorizontalEnd size={26}/>} title="Nenhuma foto encontrada neste filtro."/> :
            <><Text c="dimmed" size="sm">{visible.length} fotos · {currentPage} de {Math.ceil(visible.length / pageSize)} páginas</Text>
            {signed.key === signKey && signed.error && <Alert color="red">{signed.error}<Button variant="light" size="compact-sm" ml="sm" onClick={() => setSignRetry(value => value+1)}>Tentar novamente</Button></Alert>}
            <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="md">{shown.map(photo => {
              const src = urls.get(photo.storage_path)
              return <Card key={photo.id} className="glass-panel memories-photo-card" withBorder p={0}><button className="memories-photo-preview" type="button" disabled={!src} onClick={() => setPreview(photo)} aria-label={`Ampliar foto de ${photo.event.title}`}>
                {src ? <Image src={src} alt={photo.caption || photo.event.title} fit="cover" loading="lazy" /> : <div className="memories-photo-placeholder"><Camera size={26} /><Text size="xs" c="dimmed">{signed.key === signKey ? 'Imagem indisponível' : 'Carregando imagem…'}</Text></div>}
              </button><Group p="sm" justify="space-between" wrap="nowrap"><Stack gap={3} className="memories-place-info"><Text fw={700} lineClamp={2}>{photo.caption || photo.event.title}</Text><Text size="xs" c="dimmed">{formatDate(photo.event.event_date)}</Text></Stack><ActionIcon size="lg" color="pink" variant="light" disabled={favorites === null || busy !== null || favoriteError} aria-label={favorites?.has(photo.id) ? 'Remover dos favoritos compartilhados' : 'Adicionar aos favoritos compartilhados'} aria-pressed={favorites?.has(photo.id) ?? false} onClick={() => void toggle(photo)}><Heart size={19} fill={favorites?.has(photo.id) ? 'currentColor' : 'none'} /></ActionIcon></Group></Card>
            })}</SimpleGrid>
            <Group justify="center"><Button variant="light" disabled={currentPage <= 1} onClick={() => { setPage(currentPage - 1); setPreview(null) }}>Anterior</Button><Button variant="light" disabled={currentPage * pageSize >= visible.length} onClick={() => { setPage(currentPage+1); setPreview(null) }}>Próxima</Button></Group>
            </>
          }
        </Stack>
      </Tabs.Panel>
    </Tabs>
    <Modal opened={preview !== null} title={preview?.caption || preview?.event.title} size="lg" centered onClose={() => setPreview(null)}>{preview && urls.get(preview.storage_path) && <Image fit="contain" mah="65vh" src={urls.get(preview.storage_path)!} alt={preview.caption || preview.event.title} />}</Modal>
  </Stack>
}

function MemoriesContent() {
  const [scopeState, setScopeState] = useState<ScopeState | null>(null)
  const [attempt, retry] = useState(0)
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  useEffect(() => {
    let active = true
    getMemoryScope().then(scope => { if (active) setScopeState({ scope }) })
      .catch(error => { if (active) setScopeState({ scope: null, error: getErrorMessage(error) }) })
    return () => { active = false }
  }, [attempt])
  const scope = scopeState?.scope
  const reload = () => { setScopeState(null); retry(value => value + 1) }
  return <Container size="xl" py={{ base:'lg', sm:'xl' }} className="memories-page"><Stack gap="lg">
    <PageHero eyebrow="Nossa história, ano a ano" title="Memórias de vocês" description="Relembrem cada ano, revisitem os lugares e guardem as fotos favoritas a dois." actions={scope ? <Button component={Link} to={`/timeline/${scope.rootId}`} color="pink" variant="light">Abrir timeline</Button> : undefined} />
    <Paper className="glass-panel" p="md" withBorder><Group justify="center" wrap="nowrap"><ActionIcon aria-label="Ano anterior" color="pink" size="lg" variant="light" onClick={() => setYear(value => Math.max(1900,value-1))} disabled={year <= 1900}><ChevronLeft /></ActionIcon><NumberInput aria-label="Ano das memórias" allowDecimal={false} hideControls min={1900} max={2200} clampBehavior="strict" w={100} value={year} onChange={value => { if (typeof value === 'number' && value >= 1900 && value <= 2200) setYear(value) }} /><ActionIcon aria-label="Próximo ano" color="pink" variant="light" size="lg" disabled={year >= 2200} onClick={() => setYear(value => Math.min(2200,value+1))}><ChevronRight /></ActionIcon><Button variant="subtle" color="pink" onClick={reload} size="sm">Atualizar</Button></Group></Paper>
    {!scopeState ? <Group justify="center" py={60}><Loader color="pink" /></Group> : scopeState.error ? <PageError title="Memórias indisponíveis" message={scopeState.error} retry={reload}/> : scope ? <MemoriesYear key={`${scope.rootId}:${year}:${attempt}`} scope={scope} year={year} /> : <PageState icon={<Heart size={24}/>} title="Comecem a criar memórias" message="Crie uma timeline ou vincule seu par." action={<Button component={Link} to="/dashboard" variant="light" color="pink">Ir para o início</Button>}/>}
  </Stack></Container>
}

export function MemoriesPage() {
  const { user } = useAuth()
  return user ? <MemoriesContent key={user.id} /> : null
}
