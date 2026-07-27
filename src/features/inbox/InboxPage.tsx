import { useEffect, useState } from 'react'
import { Plus, Inbox as InboxIcon, Search, AlertCircle } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ItemCard } from '@/components/business/ItemCard'
import { useItems } from '@/lib/query/items'
import { useUiStore } from '@/stores/uiStore'
import { groupByDay } from '@/lib/utils/date'
import type { ItemQuery } from '@/types'

type Tab = 'all' | 'note' | 'todo' | 'done' | 'archived'

const TAB_QUERY: Record<Tab, Pick<ItemQuery, 'kind' | 'done' | 'archived'>> = {
  all: { kind: 'all', done: 'all', archived: false },
  note: { kind: 'note', done: 'all', archived: false },
  todo: { kind: 'todo', done: 'all', archived: false },
  done: { kind: 'all', done: 'done', archived: false },
  archived: { kind: 'all', done: 'all', archived: true }
}

export function InboxPage() {
  const [tab, setTab] = useState<Tab>('all')
  const [keyword, setKeyword] = useState('')
  const [debounced, setDebounced] = useState('')

  const openCapture = useUiStore((s) => s.openCapture)

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(keyword), 220)
    return () => clearTimeout(handle)
  }, [keyword])

  const query: ItemQuery = {
    quadrant: 'all',
    categoryId: 'all',
    tagId: 'all',
    ...TAB_QUERY[tab],
    keyword: debounced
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList>
            <TabsTrigger value="all">全部</TabsTrigger>
            <TabsTrigger value="note">记录</TabsTrigger>
            <TabsTrigger value="todo">待办</TabsTrigger>
            <TabsTrigger value="done">已完成</TabsTrigger>
            <TabsTrigger value="archived">已归档</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索内容…"
            className="pl-8"
          />
        </div>
      </div>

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
          title="还没有记录"
          description="先随手记一条吧，普通记录也能随时转为待办。"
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
