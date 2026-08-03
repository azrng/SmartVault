import { describe, it, expect, beforeEach } from 'vitest'
import type { ItemQuery } from '@/types'
import {
  listItems,
  createItem,
  setProgress,
  convertItem,
  moveQuadrant,
  toggleDone,
  setArchived,
  updateItem,
  _resetDb
} from './mockStore'

const query = (over: Partial<ItemQuery> = {}): ItemQuery => ({
  kind: 'all',
  quadrant: 'all',
  categoryId: 'all',
  tagId: 'all',
  keyword: '',
  done: 'all',
  archived: false,
  ...over
})

beforeEach(() => _resetDb())

describe('listItems 过滤', () => {
  it('默认返回未归档的全部事项', () => {
    const all = listItems(query())
    expect(all.length).toBeGreaterThan(0)
    expect(all.every((i) => i.archivedAt === null)).toBe(true)
  })

  it('kind=todo 只返回待办', () => {
    const todos = listItems(query({ kind: 'todo' }))
    expect(todos.length).toBeGreaterThan(0)
    expect(todos.every((i) => i.kind === 'todo')).toBe(true)
  })

  it('quadrant 精确过滤', () => {
    const q2 = listItems(query({ kind: 'todo', quadrant: 'q2' }))
    expect(q2.every((i) => i.quadrant === 'q2')).toBe(true)
  })

  it('keyword 做内容子串搜索', () => {
    const result = listItems(query({ keyword: 'AI' }))
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((i) => i.content.includes('AI'))).toBe(true)
  })

  it('done=done 只返回已完成', () => {
    const done = listItems(query({ done: 'done' }))
    expect(done.length).toBeGreaterThan(0)
    expect(done.every((i) => i.doneAt !== null)).toBe(true)
  })
})

describe('事项流转', () => {
  it('createItem 默认创建 note 并出现在列表', () => {
    const item = createItem({ content: '新想法', kind: 'note' })
    expect(item.kind).toBe('note')
    expect(item.quadrant).toBeNull()
    expect(listItems(query({ keyword: '新想法' })).some((i) => i.id === item.id)).toBe(true)
  })

  it('note → todo 互转并设置象限', () => {
    const item = createItem({ content: '互转', kind: 'note' })
    const converted = convertItem(item.id, 'todo', 'q2')
    expect(converted?.kind).toBe('todo')
    expect(converted?.quadrant).toBe('q2')
  })

  it('todo → note 清空象限、截止与完成时间', () => {
    const item = createItem({ content: '互转2', kind: 'todo', quadrant: 'q1' })
    const converted = convertItem(item.id, 'note')
    expect(converted?.kind).toBe('note')
    expect(converted?.quadrant).toBeNull()
    expect(converted?.doneAt).toBeNull()
  })

  it('moveQuadrant 修改象限', () => {
    const item = createItem({ content: '拖动', kind: 'todo', quadrant: 'q2' })
    const moved = moveQuadrant(item.id, 'q1')
    expect(moved?.quadrant).toBe('q1')
  })

  it('moveQuadrant 把普通记录拖入象限时自动转为待办（Q10）', () => {
    const item = createItem({ content: '拖note', kind: 'note' })
    const moved = moveQuadrant(item.id, 'q3')
    expect(moved?.kind).toBe('todo')
    expect(moved?.quadrant).toBe('q3')
  })

  it('toggleDone 记录完成时间', () => {
    const item = createItem({ content: '完成', kind: 'todo', quadrant: 'q2' })
    const done = toggleDone(item.id, true)
    expect(done?.doneAt).not.toBeNull()
  })

  it('待办进度可设置，完成后在取消完成时恢复原进度', () => {
    const item = createItem({ content: '进度', kind: 'todo', quadrant: 'q2', progress: 50 })
    expect(item.progress).toBe(50)

    const updated = setProgress(item.id, 75)
    expect(updated?.progress).toBe(75)

    const completed = toggleDone(item.id, true)
    expect(completed?.progress).toBe(100)

    const reopened = toggleDone(item.id, false)
    expect(reopened?.progress).toBe(75)
  })

  it('归档后默认列表不可见，归档列表可见', () => {
    const item = createItem({ content: '归档', kind: 'note' })
    setArchived(item.id, true)
    expect(listItems(query()).some((i) => i.id === item.id)).toBe(false)
    expect(listItems(query({ archived: true })).some((i) => i.id === item.id)).toBe(true)
  })
})

describe('创建时间 createdAt', () => {
  it('createItem 使用传入的 createdAt，但 updatedAt 仍为当前时间', () => {
    const before = new Date().toISOString()
    const item = createItem({ content: '补录', kind: 'note', createdAt: '2020-01-01T00:00:00.000Z' })
    const after = new Date().toISOString()
    expect(item.createdAt).toBe('2020-01-01T00:00:00.000Z')
    expect(item.updatedAt >= before).toBe(true)
    expect(item.updatedAt <= after).toBe(true)
  })

  it('createItem 不传 createdAt 时用当前时间', () => {
    const before = new Date().toISOString()
    const item = createItem({ content: '现在', kind: 'note' })
    const after = new Date().toISOString()
    expect(item.createdAt >= before).toBe(true)
    expect(item.createdAt <= after).toBe(true)
  })

  it('updateItem 传入 createdAt 时更新', () => {
    const created = createItem({ content: 'a', kind: 'note' })
    const updated = updateItem(created.id, { createdAt: '2019-01-01T00:00:00.000Z' })
    expect(updated?.createdAt).toBe('2019-01-01T00:00:00.000Z')
  })

  it('updateItem 不传 createdAt 时保持原值', () => {
    const created = createItem({ content: 'a', kind: 'note', createdAt: '2020-01-01T00:00:00.000Z' })
    const updated = updateItem(created.id, { content: 'b' })
    expect(updated?.createdAt).toBe('2020-01-01T00:00:00.000Z')
  })
})
