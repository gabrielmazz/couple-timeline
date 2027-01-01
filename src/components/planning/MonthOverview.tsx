import { Alert, Badge, Button, Group, Loader, Paper, Stack, Switch, Text, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { CalendarDays, Heart, Target, MapPin, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/auth-context'
import type { TimelineTree } from '../../types/timeline'
import { fetchMonthOverview } from '../../lib/planning/month'
import { downloadCalendar } from '../../lib/planning/ics'
import { reminderEnabled, setReminderEnabled } from '../../lib/planning/reminders'
import { SummaryCard, SummaryGrid } from './PlanningUI'

type Overview = Awaited<ReturnType<typeof fetchMonthOverview>>
export function MonthOverview({tree}:{tree:TimelineTree}) {
  const {user}=useAuth()
  const uid=user?.id
  const rootId=tree.root.id
  const children=tree.children.map(t=>t.id).join(',')
  const [result,setResult]=useState<{key:string; data:Overview|null; error:boolean}|null>(null)
  const [retry,setRetry]=useState(0)
  const [preference,setPreference]=useState<{uid:string;enabled:boolean}|null>(null)
  const reminders=!!uid&&(preference?.uid===uid?preference.enabled:reminderEnabled(uid))
  const key=`${uid}:${rootId}:${children}:${retry}`
  useEffect(()=>{
    if(!uid)return
    let active=true
    void fetchMonthOverview(rootId,children.split(',').filter(Boolean)).then(data=>{if(active)setResult({key,data,error:false})}).catch(()=>{if(active)setResult({key,data:null,error:true})})
    return ()=>{active=false}
  },[key,uid,rootId,children])
  const now=new Date()
  const monthLabel=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(now)
  const data=result?.key===key?result.data:null
  async function changeReminders(enabled:boolean) {
    if(!uid)return
    try {
      if(enabled&&typeof Notification!=='undefined'&&Notification.permission==='default') {
        try {await Notification.requestPermission()} catch { /* alerts inside the app still work */ }
      }
      setReminderEnabled(uid,enabled);setPreference({uid,enabled})
    } catch {notifications.show({color:'red',message:'Não foi possível salvar a preferência neste navegador.'})}
  }
  return <Paper radius={8} p={{base:'md',sm:'xl'}} withBorder className="couple-summary-card">
    <Stack gap="lg">
      <Group justify="space-between">
        <div><Text c="var(--palette-blush)" tt="uppercase" size="xs" fw={800}>Planejamento a dois · {monthLabel}</Text><Title order={2} size="h3">Nosso mês</Title></div>
        <Button variant="light" size="sm" component={Link} to="/calendario" leftSection={<CalendarDays size={16}/>}>Calendário</Button>
      </Group>
      {result?.key!==key ? <Loader color="pink" aria-label="Carregando nosso mês"/> : result.error ? <Alert color="yellow">Não foi possível carregar o resumo. <Button size="compact-sm" variant="subtle" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</Button></Alert> : data &&
        <>
          <SummaryGrid>
            <SummaryCard label="Metas do ano" icon={<Target size={18}/>} value={`${data.goals.filter(g=>g.completed).length}/${data.goals.length}${data.goalsTruncated?'+':''}`} detail={<Link to="/metas-do-ano">Acompanhar metas</Link>}/>
            <SummaryCard label="Planos deste mês" icon={<MapPin size={18}/>} value={`${data.plans.length}${data.plansTruncated?'+':''}`} detail={<Link to="/planos-do-mes">Organizar o mês</Link>}/>
            <SummaryCard label="Próximos 30 dias" icon={<CalendarDays size={18}/>} value={`${data.upcoming.length}${data.upcomingTruncated?'+':''}`} detail={<Link to="/calendario">Ver próximos encontros</Link>}/>
          </SummaryGrid>
          <Stack gap="xs"><Title order={3} size="h5">Próximos compromissos</Title>
            {data.upcoming.length===0?<Text c="dimmed" size="sm">Ainda não há datas agendadas.</Text>:data.upcoming.slice(0,3).map(entry=><Group key={entry.id+entry.occurrence} wrap="nowrap" align="flex-start"><Badge color="pink" variant="light" size="lg">{entry.occurrence.slice(5).split('-').reverse().join('/')}</Badge><Text size="sm">{entry.title}{entry.event_time? ' · '+entry.event_time:''}</Text></Group>)}
            {data.upcoming.length>0&&<Button variant="light" size="sm" onClick={()=>downloadCalendar(data.upcoming)} leftSection={<Download size={16}/>}>Exportar próximos 30 dias (.ics)</Button>}
          </Stack>
          {data.memory&&<Paper p="md" withBorder radius={8} className="couple-summary-card"><Group align="flex-start" wrap="nowrap"><Heart size={23} color="var(--palette-blush)"/><Stack gap={4}><Text size="xs" fw={700}>Neste mês, no ano passado</Text><Title order={3} size="h5">{data.memory.title}</Title><Text size="sm" c="dimmed">{data.memory.event_date.split('-').reverse().join('/')}</Text><Button variant="subtle" size="compact-sm" component={Link} to={`/timeline/${data.memory.couple_id}`}>Rever lembranças</Button></Stack></Group></Paper>}
        </>}
      <Switch checked={reminders} onChange={event=>void changeReminders(event.currentTarget.checked)} color="pink" label="Lembretes neste aparelho" description="Alertas ao usar o aplicativo; notificações do sistema quando o navegador permitir. Não envia em segundo plano com o app fechado."/>
    </Stack>
  </Paper>
}
