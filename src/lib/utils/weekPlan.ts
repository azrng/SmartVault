import type { Item } from '@/types'

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function fromDateKey(value: string): Date {
  return new Date(`${value}T00:00:00`)
}

/** 返回指定日期所在本地自然周的周一。 */
export function getWeekStart(date = new Date()): string {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return toDateKey(start)
}

/** 以周一日期为基准前后移动自然周。 */
export function addWeeks(weekStart: string, count: number): string {
  const date = fromDateKey(weekStart)
  date.setDate(date.getDate() + count * 7)
  return toDateKey(date)
}

/** 本地自然周的紧凑展示范围。 */
export function formatWeekRange(weekStart: string): string {
  const start = fromDateKey(weekStart)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  return `${start.getMonth() + 1}/${start.getDate()} - ${end.getMonth() + 1}/${end.getDate()}`
}

/** 时间是否落在指定本地自然周内。 */
export function isInWeek(iso: string | null | undefined, weekStart: string): boolean {
  if (!iso) return false
  const date = new Date(iso)
  return !Number.isNaN(date.getTime()) && getWeekStart(date) === weekStart
}

/** 下周候选按逾期、象限和截止日排序。 */
export function sortWeekPlanCandidates(items: Item[]): Item[] {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const rank = (item: Item): [number, number, number] => {
    const due = item.dueAt ? new Date(item.dueAt) : null
    const overdue = due && due.getTime() < today ? 0 : 1
    const quadrant = item.quadrant === 'q1' ? 0 : item.quadrant === 'q2' ? 1 : 2
    return [overdue, quadrant, due?.getTime() ?? Number.MAX_SAFE_INTEGER]
  }
  return [...items].sort((a, b) => {
    const [aOverdue, aQuadrant, aDue] = rank(a)
    const [bOverdue, bQuadrant, bDue] = rank(b)
    return aOverdue - bOverdue || aQuadrant - bQuadrant || aDue - bDue || a.createdAt.localeCompare(b.createdAt)
  })
}
