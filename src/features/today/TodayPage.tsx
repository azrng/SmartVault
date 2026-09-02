import { AlertTriangle, CalendarCheck2, CalendarClock, CheckCircle2, CirclePlus, Plus } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ItemCard } from '@/components/business/ItemCard'
import { useItems } from '@/lib/query/items'
import { useUiStore } from '@/stores/uiStore'
import { isOverdue, isToday } from '@/lib/utils/date'
import type { Item } from '@/types'
import { cn } from '@/lib/utils/cn'

/** 按 dueAt 升序（具体到时间）；无截止时间的排末尾，保持稳定。 */
function sortByDueAt(list: Item[]): Item[] {
  return [...list].sort((a, b) => {
    const ta = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER
    const tb = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER
    return ta - tb
  })
}

function Section({
  title,
  count,
  tone,
  items,
  timeOnly
}: {
  title: string
  count: number
  tone: 'danger' | 'primary'
  items: Item[]
  timeOnly?: boolean
}) {
  if (items.length === 0) return null
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'h-2 w-2 rounded-full',
            tone === 'danger' ? 'bg-danger' : 'bg-primary'
          )}
        />
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <span className="text-xs text-muted-foreground">{count}</span>
      </div>
      <div className="space-y-2">
        {items.map((item) => (
          <ItemCard key={item.id} item={item} timeOnly={timeOnly} />
        ))}
      </div>
    </section>
  )
}

export function TodayPage() {
  const { items = [], isLoading } = useItems({
    kind: 'todo',
    done: 'open',
    archived: false
  })
  // 今天创建的全部事项（note + todo），用于「今天创建」分区
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
  const { items: createdToday = [], isLoading: isLoadingCreated } = useItems({
    kind: 'all',
    done: 'all',
    archived: false,
    createdFrom: todayStr,
    createdTo: todayStr
  })
  // 今天完成的待办（doneAt 落在今日），按完成时间倒序，用于「今天完成」分区
  const { items: doneToday = [], isLoading: isLoadingDone } = useItems({
    kind: 'todo',
    done: 'done',
    archived: false,
    sortBy: 'done',
    doneFrom: todayStr,
    doneTo: todayStr
  })
  const openCapture = useUiStore((s) => s.openCapture)

  const overdue = items.filter((i) => isOverdue(i.dueAt))
  const today = sortByDueAt(items.filter((i) => isToday(i.dueAt) && !isOverdue(i.dueAt)))

  return (
    <PageContainer className="mx-auto max-w-5xl">
      <PageHeader
        title="今日"
        description="今天到期、已逾期、今天完成的待办，以及今天创建的事项。"
        actions={
          <Button onClick={openCapture}>
            <Plus className="h-4 w-4" /> 快速记录
          </Button>
        }
      />

      {isLoading || isLoadingCreated || isLoadingDone ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        </>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="今日概览">
            {[
              {
                label: '逾期',
                count: overdue.length,
                icon: <AlertTriangle className="h-4 w-4" />,
                tone: overdue.length > 0 ? 'danger' : 'muted'
              },
              {
                label: '今天到期',
                count: today.length,
                icon: <CalendarCheck2 className="h-4 w-4" />,
                tone: today.length > 0 ? 'primary' : 'muted'
              },
              {
                label: '今天完成',
                count: doneToday.length,
                icon: <CheckCircle2 className="h-4 w-4" />,
                tone: doneToday.length > 0 ? 'success' : 'muted'
              },
              {
                label: '今天新建',
                count: createdToday.length,
                icon: <CirclePlus className="h-4 w-4" />,
                tone: createdToday.length > 0 ? 'primary' : 'muted'
              }
            ].map((metric) => (
              <div key={metric.label} className="rounded-lg border border-border bg-card p-3">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{metric.label}</span>
                  <span
                    className={cn(
                      metric.tone === 'danger' && 'text-danger',
                      metric.tone === 'primary' && 'text-primary',
                      metric.tone === 'success' && 'text-success'
                    )}
                  >
                    {metric.icon}
                  </span>
                </div>
                <p className="mt-2 text-2xl font-semibold leading-none tabular-nums text-foreground">
                  {metric.count}
                </p>
              </div>
            ))}
          </section>

          {overdue.length === 0 && today.length === 0 && doneToday.length === 0 && createdToday.length === 0 ? (
            <Empty
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="今天还没有动态"
              description="新建事项、设置截止日期或推进待办后，这里会形成你的今日概览。"
            />
          ) : (
            <div className="space-y-6">
              <Section title="逾期" count={overdue.length} tone="danger" items={overdue} />
              <Section title="今天到期" count={today.length} tone="primary" items={today} timeOnly />
              <Section title="今天完成" count={doneToday.length} tone="primary" items={doneToday} />
              <Section title="今天创建" count={createdToday.length} tone="primary" items={createdToday} />
            </div>
          )}
        </>
      )}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarClock className="h-3.5 w-3.5" />
        逾期与今天到期仅统计未完成、未归档的待办；今天完成统计今日完成的待办；今天创建含记录与待办。
      </div>
    </PageContainer>
  )
}
