import { useMemo, useState, type ReactNode } from 'react'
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
import { cn } from '@/lib/utils/cn'
import type { Item } from '@/types'

type Mode = 'created' | 'due' | 'done'

interface EventRow {
  at: string
  label: string
  item: Item
}

/** 时间轴分段标题：色点 + 标题 + 计数；dim 用于弱化已完成段，与未完成拉开区分。 */
function TimelineSection({
  title,
  count,
  tone,
  dim,
  children
}: {
  title: string
  count: number
  tone: 'primary' | 'muted'
  dim?: boolean
  children: ReactNode
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <span className={cn('h-2.5 w-2.5 rounded-full', tone === 'primary' ? 'bg-primary' : 'bg-muted-foreground/50')} />
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{count}</span>
      </div>
      <div className={cn('space-y-6', dim && 'opacity-70')}>{children}</div>
    </section>
  )
}

export function TimelinePage() {
  const [mode, setMode] = useState<Mode>('created')
  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useInfiniteItems({
    kind: 'all',
    done: 'all',
    archiveScope: 'active',
    sortBy: mode
  })
  const items = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data])
  const total = data?.pages[0]?.total ?? 0

  // 未完成按事件时间正序（紧急优先）、已完成倒序（历史回顾），各自按天分组
  const { openGroups, doneGroups } = useMemo(() => {
    const open: EventRow[] = []
    const done: EventRow[] = []
    for (const item of items) {
      let row: EventRow | null = null
      if (mode === 'created') {
        row = { at: item.createdAt, label: '创建', item }
      } else if (mode === 'due' && item.dueAt) {
        row = { at: item.dueAt, label: '截止', item }
      } else if (mode === 'done' && item.doneAt) {
        row = { at: item.doneAt, label: '完成', item }
      }
      // 记录(note)无完成态、按已完成归组；仅未完成待办进未完成段
      if (row) (item.kind === 'todo' && !item.doneAt ? open : done).push(row)
    }
    const asc = (a: EventRow, b: EventRow) => new Date(a.at).getTime() - new Date(b.at).getTime()
    const desc = (a: EventRow, b: EventRow) => new Date(b.at).getTime() - new Date(a.at).getTime()
    return {
      openGroups: groupByDayOf(open.sort(asc), (e) => e.at),
      doneGroups: groupByDayOf(done.sort(desc), (e) => e.at)
    }
  }, [items, mode])

  const openCount = openGroups.reduce((n, g) => n + g.items.length, 0)
  const doneCount = doneGroups.reduce((n, g) => n + g.items.length, 0)
  const isEmpty = openCount === 0 && doneCount === 0

  const renderGroups = (groups: Array<{ label: string; items: EventRow[] }>, prefix: string) =>
    groups.map((group) => (
      <section key={`${prefix}-${group.label}`} className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {group.label}
        </h2>
        <ol className="relative space-y-4 border-l border-border pl-4">
          {group.items.map((ev) => (
            <li key={`${ev.item.id}-${ev.label}-${ev.at}`} className="relative">
              <span className="absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full border-2 border-primary bg-background" />
              <div className="mb-1 text-xs text-muted-foreground">
                {ev.label} · {formatDateTime(ev.at)}
              </div>
              <ItemCard item={ev.item} />
            </li>
          ))}
        </ol>
      </section>
    ))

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
      ) : isEmpty ? (
        <Empty
          icon={<GitCommitHorizontal className="h-6 w-6" />}
          title="时间轴为空"
          description="还没有符合当前视角的事件。"
        />
      ) : (
        <div className="space-y-6">
          {openCount > 0 ? (
            <TimelineSection title="未完成" count={openCount} tone="primary">
              {renderGroups(openGroups, 'open')}
            </TimelineSection>
          ) : null}
          {doneCount > 0 ? (
            <TimelineSection title="已完成" count={doneCount} tone="muted" dim>
              {renderGroups(doneGroups, 'done')}
            </TimelineSection>
          ) : null}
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
