import { useMemo, useState } from 'react'
import { CalendarRange, CheckCircle2, CircleAlert, ListPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { QUADRANTS } from '@/lib/quadrant'
import { useSetWeekPlan, useWeekPlan } from '@/lib/query/items'
import { formatDateTime, isOverdue } from '@/lib/utils/date'
import { addWeeks, formatWeekRange, getWeekStart, isInWeek, sortWeekPlanCandidates } from '@/lib/utils/weekPlan'
import { toast } from '@/stores/toastStore'
import type { Item, StatsSummary } from '@/types'

interface Props {
  items: Item[]
  stats: StatsSummary
}

function itemMeta(item: Item): string {
  const quadrant = item.quadrant ? QUADRANTS[item.quadrant].label : '未分类'
  return item.dueAt ? `${quadrant} · ${formatDateTime(item.dueAt)}` : `${quadrant} · 无截止`
}

/** 统计页内的本周回顾与下周计划。 */
export function WeeklyReviewPanel({ items, stats }: Props) {
  const [currentWeek] = useState(() => getWeekStart())
  const nextWeek = useMemo(() => addWeeks(currentWeek, 1), [currentWeek])
  const { data: planned = [], isLoading, isError, refetch } = useWeekPlan(nextWeek)
  const setWeekPlan = useSetWeekPlan()
  const [pendingId, setPendingId] = useState<string | null>(null)

  const completedThisWeek = useMemo(
    () => items.filter((item) => item.kind === 'todo' && isInWeek(item.doneAt, currentWeek)),
    [currentWeek, items]
  )
  const createdThisWeek = useMemo(
    () => items.filter((item) => isInWeek(item.createdAt, currentWeek) && !item.archivedAt),
    [currentWeek, items]
  )
  const candidates = useMemo(
    () =>
      sortWeekPlanCandidates(
        items.filter(
          (item) =>
            item.kind === 'todo' &&
            !item.doneAt &&
            !item.archivedAt &&
            item.plannedForWeek !== nextWeek
        )
      ),
    [items, nextWeek]
  )

  const changePlan = async (id: string, weekStart: string | null) => {
    setPendingId(id)
    try {
      await setWeekPlan.mutateAsync({ id, weekStart })
    } catch {
      toast.error('计划更新失败', '请稍后重试')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarRange className="h-4 w-4 text-primary" /> 本周回顾与下周计划
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">本周 {formatWeekRange(currentWeek)} · 下周 {formatWeekRange(nextWeek)}</p>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>完成 <strong className="text-success">{completedThisWeek.length}</strong></span>
          <span>新建 <strong className="text-foreground">{createdThisWeek.length}</strong></span>
          <span>逾期 <strong className="text-danger">{stats.overdueCount}</strong></span>
        </div>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold text-foreground">本周完成</h3>
          {completedThisWeek.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">本周还没有完成待办</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {completedThisWeek.slice(0, 6).map((item) => (
                <li key={item.id} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  <span className="truncate">{item.content}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold text-foreground">下周计划</h3>
          {isLoading ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : isError ? (
            <div className="mt-2 flex items-center gap-2 text-sm text-danger">
              <CircleAlert className="h-4 w-4" />
              <span>计划加载失败</span>
              <Button variant="ghost" size="xs" onClick={() => void refetch()}>重试</Button>
            </div>
          ) : planned.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">还没有安排下周待办</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {planned.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground">{item.content}</span>
                    <span className="block truncate text-xs text-muted-foreground">{itemMeta(item)}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={pendingId === item.id}
                    onClick={() => void changePlan(item.id, null)}
                  >
                    <X className="h-3.5 w-3.5" /> 移除
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-border/60 pt-4">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <ListPlus className="h-4 w-4 text-primary" /> 推荐加入下周
        </h3>
        {candidates.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">没有可加入下周计划的待办</p>
        ) : (
          <ul className="mt-2 grid gap-1.5 md:grid-cols-2">
            {candidates.slice(0, 12).map((item) => (
              <li key={item.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/60">
                <Checkbox
                  checked={false}
                  disabled={pendingId === item.id}
                  aria-label={`加入下周计划：${item.content}`}
                  onCheckedChange={() => void changePlan(item.id, nextWeek)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">{item.content}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {isOverdue(item.dueAt) ? '已逾期 · ' : ''}{itemMeta(item)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
