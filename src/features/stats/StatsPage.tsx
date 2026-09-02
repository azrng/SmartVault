import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  StickyNote,
  AlertTriangle,
  CalendarDays,
  Archive,
  FileText
} from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ipc } from '@/lib/ipc'
import { queryKeys } from '@/lib/query/keys'
import { useItems } from '@/lib/query/items'
import { QUADRANT_ORDER, QUADRANTS } from '@/lib/quadrant'
import { buildWeeklyReport } from '@/lib/utils/weeklyReport'
import { WeeklyReviewPanel } from './WeeklyReviewPanel'
import { WeeklyReportDialog } from './WeeklyReportDialog'
import { toast } from '@/stores/toastStore'
import { cn } from '@/lib/utils/cn'

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default'
}: {
  label: string
  value: number | string
  hint?: string
  icon: typeof BarChart3
  tone?: 'default' | 'danger' | 'success' | 'primary'
}) {
  const toneClass =
    tone === 'danger'
      ? 'text-danger'
      : tone === 'success'
        ? 'text-success'
        : tone === 'primary'
          ? 'text-primary'
          : 'text-foreground'

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Icon className={cn('h-4 w-4', toneClass)} />
      </div>
      <div className={cn('mt-2 text-2xl font-semibold tabular-nums', toneClass)}>{value}</div>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function StatsPage() {
  const [weeklyReport, setWeeklyReport] = useState<string | null>(null)
  const { data, isLoading, isError } = useQuery({
    queryKey: queryKeys.stats(),
    queryFn: () => ipc.stats.summary()
  })
  const { items: active = [] } = useItems({ kind: 'all', done: 'all', archived: false })
  const { items: archived = [] } = useItems({ kind: 'all', done: 'all', archived: true })

  const maxQ = data
    ? Math.max(1, ...QUADRANT_ORDER.map((q) => data.byQuadrant[q] ?? 0))
    : 1

  const openWeeklyReport = () => {
    if (data) setWeeklyReport(buildWeeklyReport([...active, ...archived]))
  }

  const copyWeeklyReport = async () => {
    if (!weeklyReport) return
    try {
      await navigator.clipboard.writeText(weeklyReport)
      toast.success('周报已复制到剪贴板')
    } catch {
      toast.error('复制失败', '请检查系统剪贴板权限后重试。')
    }
  }

  const downloadWeeklyReport = async () => {
    if (!weeklyReport) return
    const path = await window.ipc.saveTextFile({
      defaultPath: `智匣周报-${new Date().toISOString().slice(0, 10)}.md`,
      content: weeklyReport,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (path) toast.success('周报已导出', path)
  }

  return (
    <PageContainer className="mx-auto max-w-6xl">
      <PageHeader
        title="统计"
        description="看看念头收了多少、事情推进得怎样。"
        actions={
          <Button variant="outline" size="sm" onClick={openWeeklyReport} disabled={!data}>
            <FileText className="h-4 w-4" /> 生成周报
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : isError || !data ? (
        <Empty icon={<BarChart3 className="h-6 w-6" />} title="无法加载统计" description="请稍后重试。" />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="活跃事项" value={data.totalItems} icon={ClipboardList} tone="primary" />
            <StatCard label="记录" value={data.noteCount} icon={StickyNote} />
            <StatCard label="待办" value={data.todoCount} icon={CheckCircle2} />
            <StatCard label="已归档" value={data.archivedCount} icon={Archive} />
            <StatCard
              label="未完成待办"
              value={data.openTodoCount}
              icon={ClipboardList}
              tone="primary"
            />
            <StatCard label="已完成待办" value={data.doneTodoCount} icon={CheckCircle2} tone="success" />
            <StatCard
              label="今日到期"
              value={data.dueTodayCount}
              icon={CalendarDays}
              tone={data.dueTodayCount > 0 ? 'primary' : 'default'}
            />
            <StatCard
              label="今日完成"
              value={data.completedTodayCount}
              icon={CheckCircle2}
              tone={data.completedTodayCount > 0 ? 'success' : 'default'}
            />
            <StatCard
              label="已逾期"
              value={data.overdueCount}
              icon={AlertTriangle}
              tone={data.overdueCount > 0 ? 'danger' : 'default'}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">近 7 天</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-md bg-muted/60 p-3">
                  <div className="text-xs text-muted-foreground">新创建</div>
                  <div className="mt-1 text-xl font-semibold tabular-nums">{data.createdLast7Days}</div>
                </div>
                <div className="rounded-md bg-muted/60 p-3">
                  <div className="text-xs text-muted-foreground">完成待办</div>
                  <div className="mt-1 text-xl font-semibold tabular-nums text-success">
                    {data.completedLast7Days}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">未完成 · 四象限分布</h2>
              <div className="mt-4 space-y-3">
                {QUADRANT_ORDER.map((q) => {
                  const count = data.byQuadrant[q] ?? 0
                  const pct = Math.round((count / maxQ) * 100)
                  return (
                    <div key={q}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <span className={cn('h-2 w-2 rounded-full', QUADRANTS[q].dotClass)} />
                          {QUADRANTS[q].label}
                        </span>
                        <span className="font-medium tabular-nums text-foreground">{count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn('h-full rounded-full transition-all', QUADRANTS[q].dotClass)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>

          <WeeklyReviewPanel items={[...active, ...archived]} stats={data} />

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">热门标签</h2>
              {data.topTags.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">暂无标签使用数据</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.topTags.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: t.color }}
                        />
                        <span className="truncate text-foreground">{t.name}</span>
                      </span>
                      <span className="tabular-nums text-muted-foreground">{t.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <FolderKanban className="h-4 w-4" /> 热门分类
              </h2>
              {data.topCategories.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">暂无分类使用数据</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.topCategories.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span>{c.icon}</span>
                        <span className="truncate text-foreground">{c.name}</span>
                      </span>
                      <span className="tabular-nums text-muted-foreground">{c.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
      <WeeklyReportDialog
        open={weeklyReport !== null}
        report={weeklyReport ?? ''}
        onOpenChange={(open) => {
          if (!open) setWeeklyReport(null)
        }}
        onCopy={() => void copyWeeklyReport()}
        onDownload={() => void downloadWeeklyReport()}
      />
    </PageContainer>
  )
}
