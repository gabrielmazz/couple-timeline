import { daysFrom, localDate, type UpcomingEntry } from './month'
export function dueReminders(entries: UpcomingEntry[], today = new Date()) {
  return entries.filter(entry => entry.reminder_days_before>0 && entry.occurrence >= localDate(today) && entry.occurrence <= daysFrom(today,entry.reminder_days_before))
}
export const reminderKey = (uid: string) => `couple:reminders:enabled:${uid}`
export function reminderEnabled(uid: string) {
  try { return localStorage.getItem(reminderKey(uid)) === '1' } catch { return false }
}
export function setReminderEnabled(uid: string, enabled: boolean) {
  localStorage.setItem(reminderKey(uid), enabled ? '1':'0')
  window.dispatchEvent(new Event('couple-reminders-change'))
}
export function reminderWasSent(uid: string, entry: UpcomingEntry) {
  const key = `couple:reminder:sent:${uid}:${entry.id}:${entry.occurrence}`
  try {
    if(localStorage.getItem(key)) return true
    localStorage.setItem(key,'1')
    return false
  } catch { return true }
}
