import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ipc } from '@/lib/ipc'
import type { Category, Tag } from '@/types'
import { queryKeys } from './keys'

export function useTags() {
  return useQuery({ queryKey: queryKeys.tags(), queryFn: () => ipc.tag.list() })
}

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories(), queryFn: () => ipc.category.list() })
}

export function useCategoryDetail(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.categoryDetail(id ?? 'none'),
    queryFn: () => ipc.category.detail(id as string),
    enabled: Boolean(id)
  })
}

function useInvalidateTaxonomy() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.tags() })
    qc.invalidateQueries({ queryKey: queryKeys.categories() })
    qc.invalidateQueries({ queryKey: queryKeys.itemsAll() })
    qc.invalidateQueries({ queryKey: ['category'] })
  }
}

export function useCreateTag() {
  const invalidate = useInvalidateTaxonomy()
  return useMutation({
    mutationFn: ({ name, color }: { name: string; color: string }) =>
      ipc.tag.create(name, color),
    onSuccess: invalidate
  })
}

export function useUpdateTag() {
  const invalidate = useInvalidateTaxonomy()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { name?: string; color?: string } }) =>
      ipc.tag.update(id, patch),
    onSuccess: invalidate
  })
}

export function useDeleteTag() {
  const invalidate = useInvalidateTaxonomy()
  return useMutation({
    mutationFn: (id: string) => ipc.tag.remove(id),
    onSuccess: invalidate
  })
}

export function useCreateCategory() {
  const invalidate = useInvalidateTaxonomy()
  return useMutation({
    mutationFn: (input: Parameters<typeof ipc.category.create>[0]) => ipc.category.create(input),
    onSuccess: invalidate
  })
}

export function useUpdateCategory() {
  const invalidate = useInvalidateTaxonomy()
  return useMutation({
    mutationFn: ({
      id,
      patch
    }: {
      id: string
      patch: { name?: string; color?: string; icon?: string; description?: string }
    }) => ipc.category.update(id, patch),
    onSuccess: invalidate
  })
}

export function useDeleteCategory() {
  const invalidate = useInvalidateTaxonomy()
  return useMutation({
    mutationFn: (id: string) => ipc.category.remove(id),
    onSuccess: invalidate
  })
}

export function useReorderCategories() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (orderedIds: string[]) => ipc.category.reorder(orderedIds),
    onMutate: async (orderedIds: string[]) => {
      await qc.cancelQueries({ queryKey: queryKeys.categories() })
      const prev = qc.getQueryData<Category[]>(queryKeys.categories())
      if (prev) {
        const map = new Map(prev.map((c) => [c.id, c]))
        qc.setQueryData<Category[]>(
          queryKeys.categories(),
          orderedIds.map((id, i) => ({ ...(map.get(id) as Category), sortOrder: i }))
        )
      }
      return { prev }
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKeys.categories(), ctx.prev)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.categories() })
  })
}

export function useReorderTags() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (orderedIds: string[]) => ipc.tag.reorder(orderedIds),
    onMutate: async (orderedIds: string[]) => {
      await qc.cancelQueries({ queryKey: queryKeys.tags() })
      const prev = qc.getQueryData<Tag[]>(queryKeys.tags())
      if (prev) {
        const map = new Map(prev.map((t) => [t.id, t]))
        qc.setQueryData<Tag[]>(
          queryKeys.tags(),
          orderedIds.map((id, i) => ({ ...(map.get(id) as Tag), sortOrder: i }))
        )
      }
      return { prev }
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKeys.tags(), ctx.prev)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tags() })
  })
}
