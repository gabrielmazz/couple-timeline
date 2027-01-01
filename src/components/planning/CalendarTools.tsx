import { Button, Group, Switch } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth/auth-context'
import type { CoupleCalendarEntry } from '../../types/database'
import { upcomingOccurrences } from '../../lib/planning/month'
import { downloadCalendar } from '../../lib/planning/ics'
import { reminderEnabled, setReminderEnabled } from '../../lib/planning/reminders'

export function CalendarTools({ entries }: { entries: CoupleCalendarEntry[] }) {
  const { user } = useAuth()
  const uid = user?.id
  const [preference, setPreference] = useState<{ uid: string; enabled: boolean } | null>(null)
  const reminders = !!uid && (preference?.uid === uid ? preference.enabled : reminderEnabled(uid))
  const upcoming = upcomingOccurrences(entries)

  async function changeReminders(enabled: boolean) {
    if (!uid) return
    try {
      if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        try { await Notification.requestPermission() } catch { /* In-app reminders remain available. */ }
      }
      setReminderEnabled(uid, enabled)
      setPreference({ uid, enabled })
    } catch {
      notifications.show({ color: 'red', message: 'Não foi possível salvar a preferência neste navegador.' })
    }
  }

  return (
    <Group align="flex-start" justify="space-between" gap="md">
      <Switch checked={reminders} onChange={event => void changeReminders(event.currentTarget.checked)} color="pink"
        label="Lembretes neste aparelho" description="Alertas com o aplicativo aberto." />
      {upcoming.length > 0 && <Button variant="light" size="sm" onClick={() => downloadCalendar(upcoming)} leftSection={<Download size={16} />}>Exportar próximos 30 dias (.ics)</Button>}
    </Group>
  )
}
