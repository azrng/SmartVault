import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download, Calendar as CalIcon } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ItemCard } from '@/components/business/ItemCard'
import { useItems } from '@/lib/query/items'
import { buildTodosIcs } from '@/lib/utils/ics'
import { toast } from '@/stores/toastStore'
import { cn } from '@/lib/utils/cn'
import type { Item } from '@/types'

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function parseDueLocal(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export function CalendarPage() {
  const navigate = useNavigate()
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState(() => new Date())
  const { items = [], isLoading } = useItems({
    kind: 'todo',
    done: 'all',
    archived: false
  })

  const byDay = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const item of items) {
      const d = parseDueLocal(item.dueAt)
      if (!d) continue
      const key = dayKey(d)
      const list = map.get(key) ?? []
      list.push(item)
      map.set(key, list)
    }
    return map
  }, [items])

  const cells = useMemo(() => {
    const first = startOfMonth(cursor)
    // 周一为一周起点：JS getDay 0=周日
    const monOffset = (first.getDay() + 6) % 7
    const gridStart = new Date(first)
    gridStart.setDate(first.getDate() - monOffset)
    const days: Date[] = []
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart)
      d.setDate(gridStart.getDate() + i)
      days.push(d)
    }
    return days
  }, [cursor])

  const selectedItems = byDay.get(dayKey(selected)) ?? []
  const monthLabel = `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`
  const today = new Date()

  const exportIcs = async () => {
    const ics = buildTodosIcs(items)
    const path = await window.ipc.saveTextFile({
      defaultPath: `智匣待办-${cursor.getFullYear()}${String(cursor.getMonth() + 1).padStart(2, '0')}.ics`,
      content: ics,
      filters: [{ name: 'iCalendar', extensions: ['ics'] }]
    })
    if (path) toast.success('已导出日历文件', path)
  }

  return (
    <PageContainer className="mx-auto max-w-6xl">
      <PageHeader
        title="日历"
        description="按截止日查看待办；可导出 .ics 导入系统日历 / Outlook。"
        actions={
          <Button variant="outline" onClick={() => void exportIcs()}>
            <Download className="h-4 w-4" /> 导出 .ics
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-lg border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">{monthLabel}</h2>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" onClick={() => setCursor((c) => addMonths(c, -1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const now = new Date()
                  setCursor(startOfMonth(now))
                  setSelected(now)
                }}
              >
                今天
              </Button>
              <Button variant="ghost" size="icon-sm" onClick={() => setCursor((c) => addMonths(c, 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((d) => {
              const key = dayKey(d)
              const count = byDay.get(key)?.length ?? 0
              const inMonth = d.getMonth() === cursor.getMonth()
              const isSel = sameDay(d, selected)
              const isToday = sameDay(d, today)
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(d)}
                  className={cn(
                    'flex min-h-[64px] flex-col rounded-md border p-1.5 text-left transition-colors',
                    inMonth ? 'border-border/60 bg-background' : 'border-transparent bg-muted/30 text-muted-foreground',
                    isSel && 'border-primary ring-1 ring-primary/30',
                    isToday && !isSel && 'border-primary/40'
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                      isToday && 'bg-primary text-primary-foreground'
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {count > 0 ? (
                    <span className="mt-auto text-[10px] font-medium text-primary">{count} 项</span>
                  ) : null}
                </button>
              )
            })}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">
            {selected.getMonth() + 1} 月 {selected.getDate()} 日
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">当日有截止的待办</p>

          <div className="mt-3 space-y-2">
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
            ) : selectedItems.length === 0 ? (
              <Empty
                icon={<CalIcon className="h-6 w-6" />}
                title="这一天没有截止待办"
                description="给待办设置截止日后会出现在这里。"
                action={
                  <Button variant="outline" size="sm" onClick={() => navigate('/inbox')}>
                    去收件箱设置
                  </Button>
                }
              />
            ) : (
              selectedItems.map((item) => <ItemCard key={item.id} item={item} />)
            )}
          </div>
        </section>
      </div>
    </PageContainer>
  )
}
