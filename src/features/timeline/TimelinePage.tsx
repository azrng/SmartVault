import { useMemo, useState } from 'react'
import { GitCommitHorizontal } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ItemCard } from '@/components/business/ItemCard'
import { useItems } from '@/lib/query/items'
import { formatDateTime } from '@/lib/utils/date'
import type { Item } from '@/types'

type Mode = 'created' | 'due' | 'done'

interface EventRow {
  at: string
  label: string
  item: Item
}

export function TimelinePage() {
  const [mode, setMode] = useState<Mode>('created')
  const { data: active = [], isLoading: loadingA } = useItems({
    kind: 'all',
    done: 'all',
    archived: false
  })
  const { data: archived = [], isLoading: loadingB } = useItems({
    kind: 'all',
    done: 'all',
    archived: true
  })
  const isLoading = loadingA || loadingB
  const all = useMemo(() => [...active, ...archived], [active, archived])

  const events = useMemo(() => {
    const rows: EventRow[] = []
    for (const item of all) {
      if (mode === 'created') {
        rows.push({ at: item.createdAt, label: '创建', item })
      } else if (mode === 'due' && item.dueAt) {
        rows.push({ at: item.dueAt, label: '截止', item })
      } else if (mode === 'done' && item.doneAt) {
        rows.push({ at: item.doneAt, label: '完成', item })
      }
    }
    rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    return rows
  }, [all, mode])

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
      ) : events.length === 0 ? (
        <Empty
          icon={<GitCommitHorizontal className="h-6 w-6" />}
          title="时间轴为空"
          description="还没有符合当前视角的事件。"
        />
      ) : (
        <ol className="relative space-y-4 border-l border-border pl-4">
          {events.map((ev) => (
            <li key={`${ev.item.id}-${ev.label}-${ev.at}`} className="relative">
              <span className="absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full border-2 border-primary bg-background" />
              <div className="mb-1 text-xs text-muted-foreground">
                {ev.label} · {formatDateTime(ev.at)}
              </div>
              <ItemCard item={ev.item} />
            </li>
          ))}
        </ol>
      )}
    </PageContainer>
  )
}
