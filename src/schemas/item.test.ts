import { describe, it, expect } from 'vitest'
import { createItemSchema, captureItemSchema, updateItemSchema } from './item'

describe('createdAt 格式校验', () => {
  it('createItemSchema 拒绝非 ISO 的 createdAt', () => {
    expect(createItemSchema.safeParse({ content: 'x', createdAt: '不是时间' }).success).toBe(false)
  })

  it('createItemSchema 接受合法 ISO、null 与缺省', () => {
    expect(createItemSchema.safeParse({ content: 'x', createdAt: '2020-01-01T00:00:00.000Z' }).success).toBe(true)
    expect(createItemSchema.safeParse({ content: 'x', createdAt: null }).success).toBe(true)
    expect(createItemSchema.safeParse({ content: 'x' }).success).toBe(true)
  })

  it('captureItemSchema 默认空串、接受合法 ISO、拒绝非法', () => {
    const def = captureItemSchema.safeParse({ content: 'x' })
    expect(def.success).toBe(true)
    if (def.success) expect(def.data.createdAt).toBe('')
    expect(captureItemSchema.safeParse({ content: 'x', createdAt: '2020-01-01T00:00:00.000Z' }).success).toBe(true)
    expect(captureItemSchema.safeParse({ content: 'x', createdAt: 'bad' }).success).toBe(false)
  })

  it('updateItemSchema 接受可选与合法值、拒绝非法', () => {
    expect(updateItemSchema.safeParse({ createdAt: '2020-01-01T00:00:00.000Z' }).success).toBe(true)
    expect(updateItemSchema.safeParse({}).success).toBe(true)
    expect(updateItemSchema.safeParse({ createdAt: 'bad' }).success).toBe(false)
  })
})
