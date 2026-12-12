import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ipc, type IpcError } from '@/lib/ipc'
import { queryKeys } from './keys'
import type { ActivityQuery, Item, ItemQuery, Quadrant } from '@/types'

const DEFAULT_QUERY: ItemQuery = {
  kind: 'all',
  quadrant: 'all',
  categoryId: 'all',
  tagId: 'all',
  keyword: '',
  done: 'all',
  archived: false
}

export function useItems(query: Partial<ItemQuery> = {}) {
  const r = useQuery({
    queryKey: queryKeys.items({ ...DEFAULT_QUERY, ...query }),
    queryFn: () => ipc.item.list({ ...DEFAULT_QUERY, ...query })
  })
  // 后端返回分页对象，此处解包为数组以兼容既有调用方
  return { ...r, items: r.data?.items ?? [] }
}

/** 默认分页大小；后端单页硬上限 200 兜底。 */
const PAGE_SIZE = 50

/**
 * 分页加载事项（收件箱 / 时间轴用）。
 * - 缓存键不含 offset：useInfiniteQuery 自身按 pageParam 管理多页；
 *   换筛选条件（queryKey 变）会自动回到第 1 页。
 * - 用法：const items = data?.pages.flatMap((p) => p.items) ?? []
 */
export function useInfiniteItems(query: Partial<ItemQuery> = {}, enabled = true) {
  const merged = { ...DEFAULT_QUERY, ...query, limit: PAGE_SIZE }
  return useInfiniteQuery({
    queryKey: queryKeys.items(merged),
    queryFn: ({ pageParam }) => ipc.item.list({ ...merged, offset: pageParam }),
    initialPageParam: 0,
    enabled,
    getNextPageParam: (last) => (last.hasMore ? last.offset + last.limit : undefined)
  })
}

/** 分页加载活动时间轴；活动按 occurredAt 倒序，默认包含已归档事项。 */
export function useInfiniteActivity(query: Partial<ActivityQuery> = {}, enabled = true) {
  const merged = { archiveScope: 'all' as const, eventType: 'all' as const, ...query, limit: PAGE_SIZE }
  return useInfiniteQuery({
    queryKey: queryKeys.activities(merged),
    queryFn: ({ pageParam }) => ipc.timeline.list({ ...merged, offset: pageParam }),
    initialPageParam: 0,
    enabled,
    getNextPageParam: (last) => (last.hasMore ? last.offset + last.limit : undefined)
  })
}

function useInvalidateItems() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.itemsAll() })
    qc.invalidateQueries({ queryKey: queryKeys.activitiesAll() })
    qc.invalidateQueries({ queryKey: ['category'] })
    qc.invalidateQueries({ queryKey: queryKeys.stats() })
    qc.invalidateQueries({ queryKey: queryKeys.weekPlanAll() })
  }
}

/** 导入覆盖后刷新全部缓存 */
export function useInvalidateAllData() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries()
  }
}

export function useCreateItem() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: (input: Parameters<typeof ipc.item.create>[0]) => ipc.item.create(input),
    onSuccess: invalidate
  })
}

export function useUpdateItem() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: async ({ id, patch, progress, quadrant }: {
      id: string
      patch: Parameters<typeof ipc.item.update>[1]
      progress?: number
      quadrant?: Quadrant
    }) => {
      let result = await ipc.item.update(id, patch)
      let field = '进度'
      try {
        if (progress !== undefined) result = await ipc.item.setProgress(id, progress)
        if (quadrant) {
          field = '象限'
          result = await ipc.item.moveQuadrant(id, quadrant)
        }
        return result
      } catch (error) {
        const reason = isIpcError(error) ? error.message : '请重试'
        throw { code: 'ipc_error', message: `内容已保存，${field}更新失败：${reason}` } satisfies IpcError
      }
    },
    // 一次编辑可能包含多次写入。部分成功时也要刷新列表，回显实际已保存的字段。
    onSettled: invalidate
  })
}

export function useConvertItem() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({
      id,
      targetKind,
      quadrant
    }: {
      id: string
      targetKind: 'note' | 'todo'
      quadrant?: Quadrant | null
    }) => ipc.item.convert(id, targetKind, quadrant),
    onSuccess: invalidate
  })
}

export function useMoveQuadrant() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, quadrant }: { id: string; quadrant: Quadrant }) =>
      ipc.item.moveQuadrant(id, quadrant),
    onSuccess: invalidate
  })
}

export function useToggleDone() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => ipc.item.toggleDone(id, done),
    onSuccess: invalidate
  })
}

/** 仅更新待办进度，不触碰截止、提醒、标签等其他字段。 */
export function useSetProgress() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, progress }: { id: string; progress: number }) => ipc.item.setProgress(id, progress),
    onSuccess: invalidate
  })
}

export function useArchiveItem() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      ipc.item.archive(id, archived),
    onSuccess: invalidate
  })
}

export function useDeleteItem() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id }: { id: string }) => ipc.item.delete(id),
    onSuccess: invalidate
  })
}

export function useSetPinned() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => ipc.item.setPinned(id, pinned),
    onSuccess: invalidate
  })
}

export function useBatchItems() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: (payload: {
      ids: string[]
      action: string
      quadrant?: string
      tagIds?: string[]
    }) => ipc.item.batch(payload),
    onSuccess: invalidate
  })
}

/** 读取指定本地自然周已计划的事项。 */
export function useWeekPlan(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.weekPlan(weekStart),
    queryFn: () => ipc.item.listWeekPlan(weekStart)
  })
}

/** 设置或清除一个事项的周计划归属。 */
export function useSetWeekPlan() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, weekStart }: { id: string; weekStart: string | null }) =>
      ipc.item.setWeekPlan(id, weekStart),
    onSuccess: invalidate
  })
}

export function isIpcError(e: unknown): e is IpcError {
  return typeof e === 'object' && e !== null && 'code' in e && 'message' in e
}

export type { Item }
