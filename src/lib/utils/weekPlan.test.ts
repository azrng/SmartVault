import { describe, expect, it } from 'vitest'
import { addWeeks, formatWeekRange, getWeekStart, isInWeek } from './weekPlan'

describe('weekPlan 日期计算', () => {
  it('把周日归入此前的周一', () => {
    expect(getWeekStart(new Date(2026, 7, 2))).toBe('2026-07-27')
  })

  it('可移动到下一自然周并格式化范围', () => {
    const next = addWeeks('2026-07-27', 1)
    expect(next).toBe('2026-08-03')
    expect(formatWeekRange(next)).toBe('8/3 - 8/9')
  })

  it('按本地自然周判断时间归属', () => {
    expect(isInWeek('2026-08-08T12:00:00.000Z', '2026-08-03')).toBe(true)
    expect(isInWeek('2026-08-10T00:00:00.000Z', '2026-08-03')).toBe(false)
  })
})
