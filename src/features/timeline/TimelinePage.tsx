import { useMemo, useState } from 'react'
import { AlertCircle, GitCommitHorizontal } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ActivityEventCard } from '@/components/business/ActivityEventCard'
import { ItemCard } from '@/components/business/ItemCard'
import { useInfiniteActivity, useInfiniteItems } from '@/lib/query/items'
import { formatDateTime, groupByDayOf } from '@/lib/utils/date'

type Mode = 'activity' | 'created' | 'due' | 'done'

/** 日期视角使用事项字段；活动视角使用追加式历史事件。 */
const MODE_FIELD: Record<Exclude<Mode, 'activity'>, { key: 'createdAt' | 'dueAt' | 'doneAt'; label: string }> = {
  created: { key: 'createdAt', label: '创建' },
  due: { key: 'dueAt', label: '截止' },
  done: { key: 'doneAt', label: '完成' }
}

export function TimelinePage() {
  const [mode, setMode] = useState<Mode>('activity')
  const isActivityMode = mode === 'activity'
  const itemQuery = useInfiniteItems(
    {
      kind: 'all',
      done: 'all',
      archiveScope: 'active',
      sortBy: isActivityMode ? 'created' : mode
    },
    !isActivityMode
  )
  const activityQuery = useInfiniteActivity({}, isActivityMode)

  const items = itemQuery.data?.pages.flatMap((p) => p.items) ?? []
  const activities = activityQuery.data?.pages.flatMap((p) => p.activities) ?? []
  const total = isActivityMode
    ? activityQuery.data?.pages[0]?.total ?? 0
    : itemQuery.data?.pages[0]?.total ?? 0
  const isLoading = isActivityMode ? activityQuery.isLoading : itemQuery.isLoading
  const isError = isActivityMode ? activityQuery.isError : itemQuery.isError
  const refetch = isActivityMode ? activityQuery.refetch : itemQuery.refetch
  const hasNextPage = isActivityMode ? activityQuery.hasNextPage : itemQuery.hasNextPage
  const isFetchingNextPage = isActivityMode
    ? activityQuery.isFetchingNextPage
    : itemQuery.isFetchingNextPage

  const currentGroups = useMemo(() => {
    if (isActivityMode) return []
    const { key } = MODE_FIELD[mode]
    return groupByDayOf(
      items.flatMap((item) => {
        const at = item[key]
        return at ? [{ at, item }] : []
      }),
      (event) => event.at
    )
  }, [isActivityMode, items, mode])

  const activityGroups = useMemo(
    () => groupByDayOf(activities, (activity) => activity.occurredAt),
    [activities]
  )

  const loadMore = () => {
    if (isActivityMode) {
      void activityQuery.fetchNextPage()
    } else {
      void itemQuery.fetchNextPage()
    }
  }

  return (
    <PageContainer className="mx-auto max-w-5xl">
      <PageHeader
        title="时间轴"
        description="记录事项在不同日期的创建、推进与完成轨迹。"
      />

      <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)}>
        <TabsList>
          <TabsTrigger value="activity">活动</TabsTrigger>
          <TabsTrigger value="created">按创建</TabsTrigger>
          <TabsTrigger value="due">按截止</TabsTrigger>
          <TabsTrigger value="done">按完成</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Empty
          icon={<AlertCircle className="h-6 w-6" />}
          title="时间轴加载失败"
          description="无法读取活动记录，请重试。"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      ) : isActivityMode ? (
        activityGroups.length === 0 ? (
          <Empty
            icon={<GitCommitHorizontal className="h-6 w-6" />}
            title="还没有活动记录"
            description="创建事项或更新待办进度后，活动会显示在这里。"
          />
        ) : (
          <div className="space-y-6">
            {activityGroups.map((group) => {
              const uniqueItems = new Set(group.items.map((activity) => activity.itemId)).size
              return (
                <section key={group.label} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {uniqueItems} 项任务 · {group.items.length} 次活动
                    </span>
                  </div>
                  <ol className="relative space-y-3 border-l border-border pl-4">
                    {group.items.map((activity) => (
                      <li key={activity.id} className="relative">
                        <span className="absolute -left-[21px] top-5 h-2.5 w-2.5 rounded-full border-2 border-primary bg-background" />
                        <ActivityEventCard activity={activity} />
                      </li>
                    ))}
                  </ol>
                </section>
              )
            })}
            {hasNextPage ? (
              <LoadMore
                loaded={activities.length}
                total={total}
                isFetching={isFetchingNextPage}
                onClick={loadMore}
              />
            ) : null}
          </div>
        )
      ) : currentGroups.length === 0 ? (
        <Empty
          icon={<GitCommitHorizontal className="h-6 w-6" />}
          title="时间轴为空"
          description="还没有符合当前视角的事项。"
        />
      ) : (
        <div className="space-y-6">
          {currentGroups.map((group) => (
            <section key={group.label} className="space-y-2">
              <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
              <ol className="relative space-y-4 border-l border-border pl-4">
                {group.items.map((event) => (
                  <li key={`${event.item.id}-${event.at}`} className="relative">
                    <span className="absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full border-2 border-primary bg-background" />
                    <div className="mb-1 text-xs text-muted-foreground">
                      {MODE_FIELD[mode].label} · {formatDateTime(event.at)}
                    </div>
                    <ItemCard item={event.item} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {hasNextPage ? (
            <LoadMore
              loaded={items.length}
              total={total}
              isFetching={isFetchingNextPage}
              onClick={loadMore}
            />
          ) : null}
        </div>
      )}
    </PageContainer>
  )
}

function LoadMore({
  loaded,
  total,
  isFetching,
  onClick
}: {
  loaded: number
  total: number
  isFetching: boolean
  onClick: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-1 pt-2">
      <Button variant="outline" size="sm" onClick={onClick} disabled={isFetching}>
        {isFetching ? '加载中…' : '加载更多'}
      </Button>
      <span className="text-xs tabular-nums text-muted-foreground">
        已加载 {loaded} / 共 {total} 项
      </span>
    </div>
  )
}
