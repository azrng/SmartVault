import { describe, expect, it } from 'vitest'
import { activityQuerySchema } from './activity'

describe('活动时间轴查询契约', () => {
  it('默认读取全部活动', () => {
    expect(activityQuerySchema.parse({})).toMatchObject({
      archiveScope: 'all',
      eventType: 'all'
    })
  })

  it('拒绝超过后端上限的分页大小', () => {
    expect(activityQuerySchema.safeParse({ limit: 201 }).success).toBe(false)
  })
})
