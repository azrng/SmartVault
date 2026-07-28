import type { Item } from '@/types'

/** 将带截止日的待办导出为简易 iCalendar（.ics），可导入 Outlook / 系统日历 */
export function buildTodosIcs(items: Item[], calendarName = '智匣待办'): string {
  const stamp = formatIcsUtc(new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SmartVault//智匣//CN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcs(calendarName)}`
  ]

  for (const item of items) {
    if (item.kind !== 'todo' || !item.dueAt || item.archivedAt) continue
    const due = new Date(item.dueAt)
    if (Number.isNaN(due.getTime())) continue
    const day = formatIcsDate(due)
    const uid = `${item.id}@smartvault.local`
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${day}`,
      `SUMMARY:${escapeIcs(item.content.slice(0, 120))}`,
      item.doneAt ? 'STATUS:COMPLETED' : 'STATUS:CONFIRMED',
      'END:VEVENT'
    )
  }

  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

function formatIcsUtc(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`
}

function formatIcsDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}
