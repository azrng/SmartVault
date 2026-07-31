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
  it('只保留完成和待推进事项，不输出概览或四象限', () => {
    const report = buildWeeklyReport([
      todo({ id: 'done_1', content: '完成周报', doneAt: new Date().toISOString() }),
      todo({ id: 'open_1', content: '整理项目计划', quadrant: 'q2' })
    ])

    expect(report).toContain('## 本周完成')
    expect(report).toContain('## 仍待推进（未完成待办 Top 15）')
    expect(report).toContain('- [x] 完成周报')
    expect(report).toContain('- [ ] 整理项目计划')
    expect(report).not.toContain('## 概览')
    expect(report).not.toContain('四象限')
    expect(report).not.toContain('重要不紧急')
  })
})
