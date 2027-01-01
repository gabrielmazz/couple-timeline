import type { UpcomingEntry } from './month'
export function escapeIcs(value: string) {
  return value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')
}
function fold(line:string) {
  const encoder=new TextEncoder(); let part='', text='', size=0
  for(const char of line) {const bytes=encoder.encode(char).length; if(size+bytes>75){text+=part+'\r\n';part=' ';size=1} part+=char;size+=bytes}
  return text+part
}
export function calendarIcs(entries: UpcomingEntry[], now = new Date()) {
  const dtstamp = now.toISOString().replace(/[-:]|\.\d{3}/g,'')
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Couple Timeline//Calendario//PT-BR','CALSCALE:GREGORIAN']
  for(const entry of entries) {
    const date = entry.occurrence.replace(/-/g,'')
    if(!/^\d{8}$/.test(date)) continue
    const time = entry.event_time?.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/)
    const start = time ? `DTSTART:${date}T${time[1]}${time[2]}00` : `DTSTART;VALUE=DATE:${date}`
    lines.push('BEGIN:VEVENT',`UID:${escapeIcs(entry.id)}-${date}@couple-timeline`,`DTSTAMP:${dtstamp}`,start,`SUMMARY:${escapeIcs(entry.title)}`)
    if(entry.description) lines.push(`DESCRIPTION:${escapeIcs(entry.description)}`)
    if(entry.location_name) lines.push(`LOCATION:${escapeIcs(entry.location_name)}`)
    if(entry.reminder_days_before>0) lines.push('BEGIN:VALARM',`TRIGGER:-P${Math.min(365,Math.floor(entry.reminder_days_before))}D`,'ACTION:DISPLAY',`DESCRIPTION:${escapeIcs(entry.title)}`,'END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n')+'\r\n'
}
export function downloadCalendar(entries: UpcomingEntry[]) {
  const url = URL.createObjectURL(new Blob([calendarIcs(entries)],{type:'text/calendar;charset=utf-8'}))
  const link = document.createElement('a'); link.href=url; link.download='couple-timeline.ics'; document.body.append(link); link.click(); link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
