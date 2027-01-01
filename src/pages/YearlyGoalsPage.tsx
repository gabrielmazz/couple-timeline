import { ActionIcon, Badge, Button, Card, Checkbox, Container, Group, Loader, Modal, Paper, Progress, Select, SimpleGrid, Stack, Text, Textarea, TextInput, ThemeIcon, Title } from '@mantine/core'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { Check, ChevronLeft, ChevronRight, Flag, Pencil, Plus, RotateCcw, Search, Target, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../components/auth/auth-context'
import { deleteYearlyGoal, getGoalsRootId, listGoalCalendarEntries, saveYearlyGoal, setYearlyGoalCompleted, setYearlyGoalStep, watchYearlyGoals } from '../lib/goals/actions'
import { filterGoals, goalCategories, goalMonths, goalProgress, goalStepProgress, responsibleLabel, goalSchema, maxGoalYear, minGoalYear, newGoalValues, type GoalFilter, type GoalValues, type YearlyGoal } from '../lib/goals/model'
import { getErrorMessage } from '../lib/utils'
import { PageHero, PageState, PageError, FilterBar, ConfirmDialog } from '../components/planning/PlanningUI'
import './monthly-plans.css'
import './yearly-goals.css'

export function YearlyGoalsPage() {
  const { user } = useAuth()
  return user ? <YearlyGoalsContent key={user.id} userId={user.id} /> : null
}

function YearlyGoalsContent({ userId }: { userId: string }) {
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [retry, setRetry] = useState(0)
  const [scope, setScope] = useState<{ rootId: string | null; error: string | null } | null>(null)
  const [result, setResult] = useState<{ year: number; rootId: string; goals: YearlyGoal[]; error: string | null } | null>(null)
  const [filter, setFilter] = useState<GoalFilter>('all')
  const [search, setSearch] = useState('')
  const [opened, setOpened] = useState(false)
  const [editing, setEditing] = useState<YearlyGoal | null>(null)
  const [deleting, setDeleting] = useState<YearlyGoal | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const lock = useRef(false)
  const form = useForm<GoalValues>({
    initialValues: newGoalValues(),
    validate: {
      title: value => value.trim().length < 2 ? 'Informe um título com pelo menos 2 caracteres.' : value.trim().length > 120 ? 'Use até 120 caracteres.' : null,
      description: value => value.trim().length > 2000 ? 'Use até 2000 caracteres.' : null,
    },
  })

  useEffect(() => {
    let active = true
    getGoalsRootId().then(rootId => { if (active) setScope({ rootId, error: null }) }).catch(error => {
      if (active) setScope({ rootId: null, error: getErrorMessage(error, 'Não foi possível acessar o casal.') })
    })
    return () => { active = false }
  }, [retry])

  const rootId = scope?.rootId
  const [calendar, setCalendar] = useState<{key:string; data:Awaited<ReturnType<typeof listGoalCalendarEntries>>|null}|null>(null)
  const calendarKey=`${rootId}:${year}:${retry}`
  const calendarItems=calendar?.key===calendarKey?calendar.data:null
  useEffect(()=>{
    if(!rootId)return
    let active=true
    void listGoalCalendarEntries(rootId,year).then(data=>{if(active)setCalendar({key:calendarKey,data})}).catch(()=>{if(active)setCalendar({key:calendarKey,data:null})})
    return ()=>{active=false}
  },[rootId,year,calendarKey])
  useEffect(() => {
    if (!rootId) return
    let active = true
    const unsubscribe = watchYearlyGoals(rootId, year, goals => {
      if (active) setResult({ year, rootId, goals, error: null })
    }, () => {
      if (active) setResult({ year, rootId, goals: [], error: 'Não foi possível carregar as metas. Verifique a conexão e tente novamente.' })
    })
    return () => { active = false; unsubscribe() }
  }, [rootId, year, retry])

  const visibleResult = result?.year === year && result.rootId === rootId ? result : null
  const goals = visibleResult?.goals ?? []
  const progress = goalProgress(goals)
  const filtered = filterGoals(goals, filter, search)
  const ready = !!rootId && !!visibleResult && !visibleResult.error
  const saving = busy !== null

  function changeYear(next: number) {
    if (saving || next < minGoalYear || next > maxGoalYear) return
    setYear(next)
    setFilter('all')
    setSearch('')
  }
  function reload() {
    setScope(null)
    setResult(null)
    setRetry(n => n + 1)
  }
  function openForm(goal?: YearlyGoal) {
    if (!ready || saving) return
    setEditing(goal ?? null)
    form.setValues(goal ? { title: goal.title, description: goal.description, category: goal.category, target_month: goal.target_month, responsible:goal.responsible, steps:goal.steps.map(step=>({...step})), calendar_entry_id:goal.calendar_entry_id } : newGoalValues())
    form.clearErrors()
    setOpened(true)
  }
  async function submit(key: string, work: () => Promise<void>, success: string) {
    if (lock.current) return
    lock.current = true
    setBusy(key)
    try {
      await work()
      notifications.show({ color: 'green', message: success })
    } catch (error) {
      notifications.show({ color: 'red', title: 'Não foi possível concluir', message: getErrorMessage(error, 'Tente novamente.') })
    } finally { lock.current = false; setBusy(null) }
  }
  function save(values: GoalValues) {
    if (!rootId || !ready) return
    const parsed = goalSchema.safeParse(values)
    if (!parsed.success) { notifications.show({ color: 'red', message: 'Confira os campos da meta.' }); return }
    void submit('form', async () => {
      await saveYearlyGoal(rootId, year, parsed.data, editing ?? undefined)
      setOpened(false)
    }, editing ? 'Meta atualizada.' : 'Meta adicionada.')
  }

  return <Container size="xl" py={{ base: 'lg', sm: 'xl' }} className="monthly-plans-page yearly-goals-page">
    <Stack gap="xl">
      <PageHero eyebrow="Um ano, muitos sonhos" title={`Nossas metas de ${year}.`} description="Planejem o ano juntos, conquistem cada objetivo e celebrem o caminho que estão construindo a dois." actions={<Button color="pink" leftSection={<Plus size={18}/>} onClick={()=>openForm()} disabled={!ready||saving}>Nova meta</Button>}/>
      <Paper className="monthly-plans-month-nav" withBorder>
        <Group justify="space-between" wrap="nowrap">
          <ActionIcon variant="subtle" color="pink" size="lg" aria-label="Ano anterior" disabled={year <= minGoalYear || saving} onClick={() => changeYear(year - 1)}><ChevronLeft /></ActionIcon>
          <Stack gap={0} align="center">
            <Title order={2} size="h3">{year}</Title>
            {year !== currentYear && <Button variant="subtle" size="compact-xs" color="pink" disabled={saving} onClick={() => changeYear(currentYear)}>Voltar ao ano atual</Button>}
          </Stack>
          <ActionIcon variant="subtle" color="pink" size="lg" aria-label="Próximo ano" disabled={year >= maxGoalYear || saving} onClick={() => changeYear(year + 1)}><ChevronRight /></ActionIcon>
        </Group>
      </Paper>

      {!scope || (rootId && !visibleResult) ? <Group justify="center" py={52}><Loader color="pink" aria-label="Carregando metas" /></Group> :
        scope.error || visibleResult?.error ? <PageError title="Metas indisponíveis" message={scope.error ?? visibleResult?.error ?? ""} retry={reload}/> :
        !rootId ? <Card className="monthly-plans-empty glass-panel" p="xl" withBorder><Stack align="center" ta="center"><ThemeIcon color="pink" variant="light" size={56} radius="xl"><Target /></ThemeIcon><Title order={2} size="h3">Comecem por uma timeline</Title><Text c="dimmed">Crie sua timeline ou aceite o convite do seu par para compartilhar metas.</Text><Button color="pink" component={Link} to="/dashboard">Ir para o início</Button></Stack></Card> :
        <>
          <Paper className="yearly-goals-progress glass-panel" p={{ base: 'lg', sm: 'xl' }} radius="md" withBorder>
            <Group justify="space-between" align="center">
              <Stack gap={4}><Text className="monthly-plans-section-label" fw={800} tt="uppercase" size="xs">O progresso de vocês</Text><Title order={2} size="h3">{progress.completed} de {progress.total} metas concluídas</Title></Stack>
              <Text fw={800} size="xl" className="yearly-goals-percent">{progress.percent}%</Text>
            </Group>
            <Progress value={progress.percent} color="pink" mt="md" size="lg" radius="xl" aria-label="Progresso anual" aria-valuetext={`${progress.percent}%`} />
            <SimpleGrid cols={3} mt="lg" spacing="sm">
              {[['Total', progress.total], ['Pendentes', progress.pending], ['Concluídas', progress.completed]].map(([label, value]) => <div key={label} className="yearly-goals-metric"><Text fw={800} size="xl">{value}</Text><Text c="dimmed" size="xs">{label}</Text></div>)}
            </SimpleGrid>
          </Paper>
          {goals.length > 0 && <FilterBar label="Filtrar metas" value={filter} onChange={setFilter} options={[{label:"Todas",value:"all"},{label:"Pendentes",value:"pending"},{label:"Concluídas",value:"completed"}]}><TextInput aria-label="Buscar metas" placeholder="Buscar metas" leftSection={<Search size={16} />} value={search} onChange={event => setSearch(event.currentTarget.value)} /></FilterBar>}
          {goals.length === 0 ? <PageState icon={<Flag size={25}/>} title={`O que vocês querem conquistar em ${year}?`} message="Uma viagem, um novo hábito ou um sonho em comum. Registrem a primeira meta do ano." action={<Button color="pink" leftSection={<Plus size={16}/>} onClick={()=>openForm()}>Adicionar primeira meta</Button>}/> :
            filtered.length === 0 ? <Paper className="monthly-filter-empty" p="xl"><Text fw={700}>Nenhuma meta neste filtro.</Text><Button variant="subtle" color="pink" onClick={() => { setSearch(''); setFilter('all') }}>Ver todas</Button></Paper> :
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
              {filtered.map(goal => <Card key={goal.id} className="monthly-plan-card glass-panel yearly-goal-card" p="lg" withBorder data-completed={goal.completed}>
                <Stack gap="md" h="100%">
                  <Group justify="space-between" align="flex-start"><ThemeIcon color={goal.completed ? 'teal' : 'pink'} variant="light" size={42} radius="xl">{goal.completed ? <Check size={22} /> : <Target size={20} />}</ThemeIcon><Badge color={goal.completed ? 'teal' : 'pink'} variant="light">{goal.completed ? 'Concluída' : 'Pendente'}</Badge></Group>
                  <div><Text size="xs" c="dimmed" fw={700}>{goal.category}{goal.target_month ? ` · ${goalMonths[goal.target_month - 1]}` : ''}</Text><Title order={3} size="h3" mt={5}>{goal.title}</Title>{goal.description && <Text className="yearly-goal-description" c="dimmed" size="sm" mt={8}>{goal.description}</Text>}</div>
                  <Text size="xs" c="dimmed">{goal.completed ? `Concluída ${goal.completed_by === userId ? 'por você' : 'pelo seu par'}${goal.completed_at ? ` em ${goal.completed_at.toDate().toLocaleDateString('pt-BR')}` : ''}` : goal.created_by === userId ? 'Adicionada por você' : 'Adicionada pelo seu par'}</Text>
                  <Badge variant="light" color="grape">Responsável: {responsibleLabel(goal.responsible,goal.created_by,userId)}</Badge>
                  {goal.calendar_entry_id&&<Button variant="subtle" size="compact-sm" component={Link} to="/calendario">{calendarItems?.entries.find(e=>e.id===goal.calendar_entry_id)?.title ?? 'Compromisso vinculado'} · Ver agenda</Button>}
                  {goal.steps.length>0&&<Stack gap="xs"><Text size="xs" fw={700}>{goalStepProgress(goal).done} de {goal.steps.length} etapas</Text><Progress color="pink" value={goalStepProgress(goal).percent} aria-label="Progresso da meta"/>{goal.steps.map((step,index)=><Checkbox key={index} label={step.title} checked={step.completed} disabled={saving||goal.completed} onChange={event=>void submit(goal.id,()=>setYearlyGoalStep(goal,index,event.currentTarget.checked),'Etapa atualizada.')}/>)}</Stack>}
                  <Stack gap="xs" mt="auto">
                    <Button fullWidth color={goal.completed ? 'gray' : 'pink'} variant={goal.completed ? 'light' : 'filled'} leftSection={goal.completed ? <RotateCcw size={16} /> : <Check size={16} />} disabled={(saving && busy !== goal.id)||(!goal.completed&&goal.steps.some(step=>!step.completed))} loading={busy === goal.id} onClick={() => void submit(goal.id, () => setYearlyGoalCompleted(goal, !goal.completed), goal.completed ? 'Meta reaberta.' : 'Meta concluída!')}>{goal.completed ? 'Reabrir meta' : 'Marcar como concluída'}</Button>
                    <Group gap="xs" grow><Button variant="subtle" color="gray" leftSection={<Pencil size={14} />} disabled={saving} onClick={() => openForm(goal)}>Editar</Button><Button variant="subtle" color="red" leftSection={<Trash2 size={14} />} disabled={saving} onClick={() => setDeleting(goal)}>Excluir</Button></Group>
                  </Stack>
                </Stack>
              </Card>)}
            </SimpleGrid>}
        </>}
    </Stack>

    <Modal opened={opened} onClose={() => { if (!saving) setOpened(false) }} title={editing ? 'Editar meta' : `Nova meta para ${year}`} centered closeOnClickOutside={!saving} closeOnEscape={!saving}>
      <form onSubmit={event => { form.onSubmit(save)(event) }}><Stack>
        <TextInput label="Título da meta" required maxLength={120} placeholder="Ex.: Fazer uma viagem a dois" {...form.getInputProps('title')} />
        <Select label="Categoria" data={[...goalCategories]} allowDeselect={false} {...form.getInputProps('category')} />
        <Select label="Mês previsto (opcional)" placeholder="Sem mês definido" clearable data={goalMonths.map((label, index) => ({ label, value: String(index + 1) }))} value={form.values.target_month === null ? null : String(form.values.target_month)} onChange={value => form.setFieldValue('target_month', value ? Number(value) : null)} />
        <Textarea label="Detalhes" placeholder="Como vocês querem atingir essa meta?" autosize minRows={3} maxLength={2000} {...form.getInputProps('description')} />
        <Select label="Responsável" allowDeselect={false} data={(['both','creator','other'] as const).map(value=>({value,label:responsibleLabel(value,editing?.created_by??userId,userId)}))} {...form.getInputProps('responsible')}/>
        <Select label="Vincular compromisso (opcional)" placeholder="Sem vínculo" clearable searchable value={form.values.calendar_entry_id} onChange={value=>form.setFieldValue('calendar_entry_id',value)} data={[...(calendarItems?.entries??[]).map(e=>({value:e.id,label:`${e.event_date.split('-').reverse().join('/')} · ${e.title}`})),...(form.values.calendar_entry_id&&!calendarItems?.entries.some(e=>e.id===form.values.calendar_entry_id)?[{value:form.values.calendar_entry_id,label:'Compromisso indisponível'}]:[])] } description={calendarItems?.truncated?'Mostrando os primeiros 100 compromissos do ano.':calendar?.key!==calendarKey?'Carregando agenda…':!calendarItems?'Agenda indisponível; você ainda pode salvar a meta.':undefined}/>
        <Stack gap="xs"><Text fw={700} size="sm">Etapas (opcional)</Text>{form.values.steps.map((step,index)=><Group key={index} wrap="nowrap" align="center"><Checkbox aria-label={`Etapa ${index+1} concluída`} checked={step.completed} disabled={editing?.completed||saving} onChange={e=>form.setFieldValue(`steps.${index}.completed`,e.currentTarget.checked)}/><TextInput flex={1} required maxLength={160} aria-label={`Descrição da etapa ${index+1}`} placeholder="Descreva a etapa" {...form.getInputProps(`steps.${index}.title`)}/><ActionIcon color="red" variant="subtle" aria-label={`Remover etapa ${index+1}`} disabled={saving} onClick={()=>form.removeListItem('steps',index)}><Trash2 size={16}/></ActionIcon></Group>)}<Button variant="light" color="pink" leftSection={<Plus size={16}/>} disabled={saving||!!editing?.completed||form.values.steps.length>=8} onClick={()=>form.insertListItem('steps',{title:'',completed:false})}>Adicionar etapa</Button></Stack>
        <Group justify="flex-end"><Button variant="subtle" color="gray" disabled={saving} onClick={() => setOpened(false)}>Cancelar</Button><Button type="submit" color="pink" loading={busy === 'form'}>Salvar meta</Button></Group>
      </Stack></form>
    </Modal>
    <ConfirmDialog opened={!!deleting} title="Excluir meta?" busy={saving} onClose={()=>setDeleting(null)} confirmLabel="Excluir meta" onConfirm={()=>deleting&&void submit('delete',async()=>{await deleteYearlyGoal(deleting);setDeleting(null)},'Meta excluída.')}><Text>“{deleting?.title}” será removida das metas de vocês dois.</Text></ConfirmDialog>
  </Container>
}
