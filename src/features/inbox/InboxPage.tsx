import { useEffect, useState } from 'react'
import { Plus, Inbox as InboxIcon, AlertCircle } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ItemCard } from '@/components/business/ItemCard'
import { InboxFilterBar, type InboxTab } from '@/components/business/InboxFilterBar'
import { useItems } from '@/lib/query/items'
import { useUiStore } from '@/stores/uiStore'
import { groupByDay } from '@/lib/utils/date'
import type { ItemQuery } from '@/types'

const TAB_QUERY: Record<InboxTab, Pick<ItemQuery, 'kind' | 'done' | 'archived'>> = {
  all: { kind: 'all', done: 'all', archived: false },
  note: { kind: 'note', done: 'all', archived: false },
  todo: { kind: 'todo', done: 'all', archived: false },
  done: { kind: 'all', done: 'done', archived: false },
  archived: { kind: 'all', done: 'all', archived: true }
}

export function InboxPage() {
  const [tab, setTab] = useState<InboxTab>('all')
  const [keyword, setKeyword] = useState('')
  const [debounced, setDebounced] = useState('')
  const [tagId, setTagId] = useState('all')
  const [categoryId, setCategoryId] = useState('all')

  const openCapture = useUiStore((s) => s.openCapture)

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(keyword), 220)
    return () => clearTimeout(handle)
  }, [keyword])

  const query: ItemQuery = {
    quadrant: 'all',
    ...TAB_QUERY[tab],
    keyword: debounced,
    tagId,
    categoryId
  }
  const { data: items = [], isLoading, isError, refetch } = useItems(query)
  const groups = groupByDay(items)

  return (
    <PageContainer className="mx-auto max-w-3xl">
      <PageHeader
        title="收件箱"
        description="随手记录的想法与待办，按时间倒序排列。"
        actions={
          <Button onClick={openCapture}>
            <Plus className="h-4 w-4" /> 快速记录
          </Button>
        }
      />

      <InboxFilterBar
        tab={tab}
        onTabChange={setTab}
        keyword={keyword}
        onKeywordChange={setKeyword}
        tagId={tagId}
        onTagIdChange={setTagId}
        categoryId={categoryId}
        onCategoryIdChange={setCategoryId}
      />

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Empty
          icon={<AlertCircle className="h-6 w-6" />}
          title="加载失败"
          description="无法读取事项列表，请重试。"
          action={
            <Button variant="outline" onClick={() => refetch()}>
              重试
            </Button>
          }
        />
      ) : groups.length === 0 ? (
        <Empty
          icon={<InboxIcon className="h-6 w-6" />}
          title="没有匹配的事项"
          description="试试换个筛选条件，或随手记一条。"
          action={
            <Button onClick={openCapture}>
              <Plus className="h-4 w-4" /> 快速记录
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.label} className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.label}
              </h2>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <ItemCard key={item.id} item={item} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  )
}
