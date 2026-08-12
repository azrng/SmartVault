import { useMemo, useState } from 'react'
import { GitCommitHorizontal } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ItemCard } from '@/components/business/ItemCard'
import { useInfiniteItems } from '@/lib/query/items'
import { formatDateTime, groupByDayOf } from '@/lib/utils/date'

type Mode = 'created' | 'due' | 'done'

/** 视角 → 事件字段与文案。后端按该字段 DESC 返回，due/done 视角下无对应时间的记录(note)已被后端过滤。 */
const MODE_FIELD: Record<Mode, { key: 'createdAt' | 'dueAt' | 'doneAt'; label: string }> = {
  created: { key: 'createdAt', label: '创建' },
  due: { key: 'dueAt', label: '截止' },
  done: { key: 'doneAt', label: '完成' }
}

export function TimelinePage() {
  const [mode, setMode] = useState<Mode>('created')
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteItems({
    kind: 'all',
    done: 'all',
    archiveScope: 'active',
    sortBy: mode
  })
  const items = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data])
  const total = data?.pages[0]?.total ?? 0

  const { key, label } = MODE_FIELD[mode]
  // 后端已按 sortBy DESC 返回，分页拼接保持全局倒序，直接按天分组即可
  const groups = useMemo(
    () =>
      groupByDayOf(
        items.flatMap((item) => {
          const at = item[key]
          return at ? [{ at, item }] : []
        }),
        (e) => e.at
      ),
    [items, key]
  )

  return (
    <PageContainer className="mx-auto max-w-3xl">
      <PageHeader
        title="时间轴"
        description="按创建、截止或完成时间纵向浏览事项轨迹。"
      />

      <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
        <TabsList>
          <TabsTrigger value="created">按创建</TabsTrigger>
          <TabsTrigger value="due">按截止</TabsTrigger>
          <TabsTrigger value="done">按完成</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <Empty
          icon={<GitCommitHorizontal className="h-6 w-6" />}
          title="时间轴为空"
          description="还没有符合当前视角的事件。"
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.label} className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.label}
              </h2>
              <ol className="relative space-y-4 border-l border-border pl-4">
                {group.items.map((ev) => (
                  <li key={`${ev.item.id}-${ev.at}`} className="relative">
                    <span className="absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full border-2 border-primary bg-background" />
                    <div className="mb-1 text-xs text-muted-foreground">
                      {label} · {formatDateTime(ev.at)}
                    </div>
                    <ItemCard item={ev.item} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {hasNextPage ? (
            <div className="flex flex-col items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? '加载中…' : '加载更多'}
              </Button>
              <span className="text-xs text-muted-foreground">
                已加载 {items.length} / 共 {total} 项
              </span>
            </div>
          ) : null}
        </div>
      )}
    </PageContainer>
  )
}
