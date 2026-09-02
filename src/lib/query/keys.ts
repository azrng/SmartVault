import type { ItemQuery } from '@/types'

/** 集中管理 query key，禁止在组件内临时拼字符串做缓存键 */
export const queryKeys = {
  items: (query: ItemQuery) => ['items', query] as const,
  itemsAll: () => ['items'] as const,
  activities: (query: object = {}) => ['timeline', query] as const,
  activitiesAll: () => ['timeline'] as const,
  tags: () => ['tags'] as const,
  categories: () => ['categories'] as const,
  categoryDetail: (id: string) => ['category', id, 'detail'] as const,
  stats: () => ['stats', 'summary'] as const,
  weekPlan: (weekStart: string) => ['week-plan', weekStart] as const,
  weekPlanAll: () => ['week-plan'] as const,
  appConfig: () => ['app-config'] as const
}
