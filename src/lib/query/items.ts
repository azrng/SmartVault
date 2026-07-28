import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ipc, type IpcError } from '@/lib/ipc'
import { queryKeys } from './keys'
import type { Item, ItemQuery, Quadrant } from '@/types'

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
  return useQuery({
    queryKey: queryKeys.items({ ...DEFAULT_QUERY, ...query }),
    queryFn: () => ipc.item.list({ ...DEFAULT_QUERY, ...query })
  })
}

function useInvalidateItems() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.itemsAll() })
    qc.invalidateQueries({ queryKey: ['category'] })
    qc.invalidateQueries({ queryKey: queryKeys.stats() })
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
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof ipc.item.update>[1] }) =>
      ipc.item.update(id, patch),
    onSuccess: invalidate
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

export function useArchiveItem() {
  const invalidate = useInvalidateItems()
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      ipc.item.archive(id, archived),
    onSuccess: invalidate
  })
}

export function isIpcError(e: unknown): e is IpcError {
  return typeof e === 'object' && e !== null && 'code' in e && 'message' in e
}

export type { Item }
