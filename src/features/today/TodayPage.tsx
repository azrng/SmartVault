import { CheckCircle2, Plus, CalendarClock } from 'lucide-react'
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

function Section({
  title,
  count,
  tone,
  items
}: {
  title: string
  count: number
  tone: 'danger' | 'primary'
  items: Item[]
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
          <ItemCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  )
}

export function TodayPage() {
  const { data: items = [], isLoading } = useItems({
    kind: 'todo',
    done: 'open',
    archived: false
  })
  const openCapture = useUiStore((s) => s.openCapture)

  const overdue = items.filter((i) => isOverdue(i.dueAt))
  const today = items.filter((i) => isToday(i.dueAt))

  return (
    <PageContainer className="mx-auto max-w-3xl">
      <PageHeader
        title="今日"
        description="今天到期与已逾期的待办，优先清掉它们。"
        actions={
          <Button onClick={openCapture}>
            <Plus className="h-4 w-4" /> 快速记录
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : overdue.length === 0 && today.length === 0 ? (
        <Empty
          icon={<CheckCircle2 className="h-6 w-6" />}
          title="今天没有待办"
          description="没有今天到期或逾期的待办。给待办设置截止时间后，会出现在这里。"
        />
      ) : (
        <div className="space-y-6">
          <Section title="逾期" count={overdue.length} tone="danger" items={overdue} />
          <Section title="今天到期" count={today.length} tone="primary" items={today} />
        </div>
      )}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarClock className="h-3.5 w-3.5" />
        仅统计未完成、未归档的待办。
      </div>
    </PageContainer>
  )
}
