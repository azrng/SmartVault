import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useCategories, useTags } from '@/lib/query/taxonomy'
import { indexById } from '@/lib/utils/collection'
import type { Category, Tag } from '@/types'

interface ItemTaxonomy {
  tags: ReadonlyMap<string, Tag>
  categories: ReadonlyMap<string, Category>
}

const ItemTaxonomyContext = createContext<ItemTaxonomy | null>(null)

export function ItemTaxonomyProvider({ children }: { children: ReactNode }) {
  const { data: tags } = useTags()
  const { data: categories } = useCategories()
  const index = useMemo(() => ({
    tags: indexById(tags ?? []),
    categories: indexById(categories ?? [])
  }), [tags, categories])

  return <ItemTaxonomyContext.Provider value={index}>{children}</ItemTaxonomyContext.Provider>
}

export function useItemTaxonomy() {
  const index = useContext(ItemTaxonomyContext)
  if (!index) throw new Error('事项列表缺少标签和分类上下文')
  return index
}
