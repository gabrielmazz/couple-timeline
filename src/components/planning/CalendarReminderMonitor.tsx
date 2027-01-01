import { useEffect } from 'react'
import { notifications } from '@mantine/notifications'
import { useAuth } from '../auth/auth-context'
import { getGoalsRootId } from '../../lib/goals/actions'
import { fetchUpcomingEntries } from '../../lib/planning/month'
import { dueReminders, reminderEnabled, reminderWasSent } from '../../lib/planning/reminders'
export function CalendarReminderMonitor() {
  const {user} = useAuth()
  const uid = user?.id
  useEffect(() => {
    if (!uid) return
    const currentUid=uid
    let active = true, running = false, lastChecked = 0
    async function check() {
      if (!active || running || !reminderEnabled(currentUid) || Date.now()-lastChecked < 60_000) return
      running = true; lastChecked=Date.now()
      try {
        const root = await getGoalsRootId()
        if(!active || !root || !reminderEnabled(currentUid)) return
        const {entries} = await fetchUpcomingEntries(root)
        if(!active || !reminderEnabled(currentUid)) return
        for (const entry of dueReminders(entries)) {
          if(reminderWasSent(currentUid,entry)) continue
          const message = `${entry.title} — ${entry.occurrence.split('-').reverse().join('/')}`
          notifications.show({title:'Lembrete do casal', message, color:'pink'})
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            // Mobile browsers may require a service worker. The in-app alert above is always available.
            try { new Notification('Lembrete do Couple Timeline', { body: message, tag:'couple-'+entry.id+'-'+entry.occurrence }) } catch { /* in-app alert already shown */ }
          }
        }
      } catch { /* transient read failures retry while page is open */ }
      finally {running=false}
    }
    void check()
    const interval = window.setInterval(()=>void check(),900_000)
    const onWake=()=>void check()
    const onPreference=()=>{lastChecked=0;void check()}
    window.addEventListener('focus',onWake); window.addEventListener('couple-reminders-change',onPreference)
    return ()=>{active=false;clearInterval(interval);window.removeEventListener('focus',onWake);window.removeEventListener('couple-reminders-change',onPreference)}
  },[uid])
  return null
}
