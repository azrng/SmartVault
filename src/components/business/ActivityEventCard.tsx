import { CheckCircle2, Plus, RotateCcw, TrendingUp } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ActivityEntry } from '@/types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useUiStore } from '@/stores/uiStore'
import { formatDateTime } from '@/lib/utils/date'
import { cn } from '@/lib/utils/cn'

const EVENT_META = {
  created: { label: '创建事项', Icon: Plus, iconClass: 'bg-primary/10 text-primary' },
  progressChanged: { label: '更新进度', Icon: TrendingUp, iconClass: 'bg-primary/10 text-primary' },
  completed: { label: '完成待办', Icon: CheckCircle2, iconClass: 'bg-success/10 text-success' },
  reopened: { label: '恢复待办', Icon: RotateCcw, iconClass: 'bg-warning/10 text-warning' }
} as const

/** 活动专属卡片：展示发生时的快照，不把历史进度误显示成事项当前进度。 */
export function ActivityEventCard({ activity }: { activity: ActivityEntry }) {
  const navigate = useNavigate()
  const focusItem = useUiStore((s) => s.focusItem)
  const meta = EVENT_META[activity.eventType]
  const Icon = meta.Icon
  const currentDone = Boolean(activity.item.doneAt)
  const progressChange =
    typeof activity.fromProgress === 'number' && typeof activity.toProgress === 'number'
      ? `${activity.fromProgress}% → ${activity.toProgress}%`
      : null

  const openItem = () => {
    focusItem(activity.itemId)
    navigate('/inbox')
  }

  return (
    <article className="group flex items-start gap-3 rounded-lg border border-border/80 bg-card px-4 py-3 transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-primary/30 hover:shadow-sm">
      <div className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', meta.iconClass)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{meta.label}</span>
          <span>·</span>
          <time dateTime={activity.occurredAt}>{formatDateTime(activity.occurredAt)}</time>
        </div>
        <p className="mt-1 break-words text-sm text-foreground">{activity.contentSnapshot || activity.item.content}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {progressChange ? (
            <Badge variant={activity.eventType === 'completed' ? 'success' : 'primary'}>
              {progressChange}
            </Badge>
          ) : null}
          <span className={cn('text-xs', currentDone ? 'text-success' : 'text-muted-foreground')}>
            {activity.item.kind === 'todo' ? (currentDone ? '当前已完成' : '当前进行中') : '当前为记录'}
          </span>
        </div>
      </div>
      <Button
        variant="ghost"
        size="xs"
        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        onClick={openItem}
      >
        打开
      </Button>
    </article>
  )
}
