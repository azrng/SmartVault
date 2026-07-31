import { describe, expect, it } from 'vitest'
import { buildWeeklyReport } from './weeklyReport'
import type { Item } from '@/types'

function todo(overrides: Partial<Item>): Item {
  return {
    id: 'todo_1',
    content: '整理项目计划',
    kind: 'todo',
    quadrant: 'q1',
    dueAt: null,
    doneAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    archivedAt: null,
    tagIds: [],
    categoryIds: [],
    ...overrides
  }
}

describe('buildWeeklyReport', () => {
  it('只保留本自然周完成和待推进事项，不输出概览或四象限', () => {
    const now = new Date(2026, 7, 5, 12)
    const report = buildWeeklyReport([
      todo({ id: 'done_older', content: '较早完成', doneAt: new Date(2026, 7, 3, 9).toISOString() }),
      todo({ id: 'done_newer', content: '最新完成', doneAt: new Date(2026, 7, 5, 10).toISOString() }),
      todo({ id: 'done_last_week', content: '上周完成', doneAt: new Date(2026, 7, 2, 23, 59).toISOString() }),
      todo({ id: 'open_1', content: '整理 [项目] 计划', quadrant: 'q2' })
    ], now)

    expect(report).toContain('## 本周完成')
    expect(report).toContain('## 仍待推进（未完成待办 Top 15）')
    expect(report).toContain('统计区间：本周（8/3 - 8/9）')
    expect(report).toContain('- [x] 最新完成')
    expect(report).toContain('- [ ] 整理 \\[项目\\] 计划')
    expect(report).not.toContain('上周完成')
    expect(report.indexOf('最新完成')).toBeLessThan(report.indexOf('较早完成'))
    expect(report).not.toContain('## 概览')
    expect(report).not.toContain('四象限')
    expect(report).not.toContain('重要不紧急')
  })
})
