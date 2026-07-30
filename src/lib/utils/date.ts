/** 日期格式化工具。输入输出均为 ISO8601 字符串 */

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/** YYYY-MM-DD HH:mm */
export function formatDateTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 用于时间轴分组的日期标签：今天 / 昨天 / YYYY-MM-DD */
export function dayLabel(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diffDays = Math.round((startOf(now) - startOf(d)) / 86_400_000)
  if (diffDays === 0) return '今天'
  if (diffDays === 1) return '昨天'
  if (diffDays === -1) return '明天'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 同一天 */
export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** 截止时间是否为今天 */
export function isToday(iso: string | null): boolean {
  if (!iso) return false
  const d = new Date(iso)
  return !Number.isNaN(d.getTime()) && isSameDay(d, new Date())
}

/** 截止时间是否已逾期（早于今天） */
export function isOverdue(iso: string | null): boolean {
  if (!iso) return false
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return false
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return d.getTime() < startOfToday.getTime()
}

/** 提醒提前量预设（分钟） */
export const REMIND_LEADS = [
  { label: '准时', value: 0 },
  { label: '提前 5 分钟', value: 5 },
  { label: '提前 15 分钟', value: 15 },
  { label: '提前 30 分钟', value: 30 },
  { label: '提前 1 小时', value: 60 },
  { label: '提前 1 天', value: 1440 },
  { label: '提前 2 天', value: 2880 },
  { label: '提前 3 天', value: 4320 },
  { label: '提前 5 天', value: 7200 }
] as const

/** HH:mm（仅时分），用于「今天到期」等今日场景，省去冗余日期 */
export function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** ISO → datetime-local 输入值（YYYY-MM-DDTHH:mm，本地时区），用于回填 datetime-local 输入框 */
export function isoToDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** datetime-local 值(YYYY-MM-DDTHH:mm, 本地) → ISO；空串返回 null */
export function datetimeLocalToIso(value: string): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** 由截止时间(datetime-local 值, 本地)与提前分钟数计算提醒时间(ISO) */
export function computeRemindAt(dueLocal: string, leadMinutes: number): string {
  const due = new Date(dueLocal)
  return new Date(due.getTime() - leadMinutes * 60_000).toISOString()
}

/** 计算的提醒时间是否还在未来（提交前校验，避免设置已过期的提醒） */
export function isReminderUpcoming(dueLocal: string, leadMinutes: number): boolean {
  if (!dueLocal) return false
  const remindAt = new Date(dueLocal).getTime() - leadMinutes * 60_000
  return Number.isFinite(remindAt) && remindAt > Date.now()
}

/** 由截止与提醒时间反推提前分钟数（用于回填编辑表单） */
export function deriveLeadMinutes(dueAt: string | null | undefined, remindAt: string | null | undefined): number {
  if (!dueAt || !remindAt) return 0
  const diff = new Date(dueAt).getTime() - new Date(remindAt).getTime()
  if (!Number.isFinite(diff) || diff < 0) return 0
  return Math.round(diff / 60_000)
}

/** 按自定义日期键分组，保留入参顺序 */
export function groupByDayOf<T>(
  items: T[],
  dateOf: (item: T) => string
): Array<{ label: string; items: T[] }> {
  const groups: Array<{ label: string; items: T[] }> = []
  for (const item of items) {
    const label = dayLabel(dateOf(item))
    const last = groups[groups.length - 1]
    if (last && last.label === label) {
      last.items.push(item)
    } else {
      groups.push({ label, items: [item] })
    }
  }
  return groups
}

/** 按天分组（基于 createdAt），保留入参顺序 */
export function groupByDay<T extends { createdAt: string }>(items: T[]): Array<{ label: string; items: T[] }> {
  return groupByDayOf(items, (i) => i.createdAt)
}
