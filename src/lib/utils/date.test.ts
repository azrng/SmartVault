import { describe, it, expect } from 'vitest'
import { isReminderUpcoming, REMIND_LEADS } from './date'

describe('isReminderUpcoming', () => {
  it('未来截止且准时提醒 → true', () => {
    const future = new Date(Date.now() + 2 * 86_400_000).toISOString() // +2 天
    expect(isReminderUpcoming(future, 0)).toBe(true)
  })

  it('提前量把提醒时间推到过去 → false', () => {
    const soon = new Date(Date.now() + 30 * 60_000).toISOString() // 30 分钟后截止
    expect(isReminderUpcoming(soon, 1440)).toBe(false) // 提前 1 天 → 已过
  })

  it('过去的截止时间 → false', () => {
    const past = new Date(Date.now() - 2 * 86_400_000).toISOString() // -2 天
    expect(isReminderUpcoming(past, 0)).toBe(false)
  })

  it('空截止 → false', () => {
    expect(isReminderUpcoming('', 0)).toBe(false)
  })
})

describe('REMIND_LEADS', () => {
  it('包含 2 / 3 / 5 天提前量', () => {
    const values = REMIND_LEADS.map((l) => l.value)
    expect(values).toContain(2880) // 2 天
    expect(values).toContain(4320) // 3 天
    expect(values).toContain(7200) // 5 天
  })
})
