import { memo, useEffect, useState } from 'react'
import {
  MoreHorizontal,
  Pencil,
  ArrowRightLeft,
  Check,
  RotateCcw,
  Archive,
  StickyNote,
  Pin,
  PinOff,
  Repeat,
  Trash2
} from 'lucide-react'
import type { Item, Tag, Category } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useItemTaxonomy } from './ItemTaxonomyProvider'
import {
  useConvertItem,
  useToggleDone,
  useArchiveItem,
  useSetPinned,
  useDeleteItem,
  useSetProgress
} from '@/lib/query/items'
import { toast } from '@/stores/toastStore'
import { useUiStore } from '@/stores/uiStore'
import { QUADRANTS } from '@/lib/quadrant'
import { TagBadge } from './TagBadge'
import { ItemEditDialog } from './ItemEditDialog'
import { ConfirmDialog } from './ConfirmDialog'
import { formatDateTime, formatTime, isOverdue } from '@/lib/utils/date'
import { cn } from '@/lib/utils/cn'

const RECURRENCE_LABEL: Record<string, string> = {
  daily: '每天',
  weekly: '每周',
  monthly: '每月'
}

const PROGRESS_WIDTH_CLASS: Record<number, string> = {
  0: 'w-0',
  25: 'w-1/4',
  50: 'w-1/2',
  75: 'w-3/4',
  100: 'w-full'
}

const QUICK_PROGRESS_VALUES = [0, 25, 50, 75] as const

interface ItemCardProps {
  item: Item
  timeOnly?: boolean
}

export function ItemCard({ item, timeOnly }: ItemCardProps) {
  // 截止状态随时间变化，即便事项引用相同也要在页面刷新时重新判断。
  const overdue = !item.doneAt && isOverdue(item.dueAt)
  return <ItemCardBody item={item} timeOnly={timeOnly} overdue={overdue} />
}

const ItemCardBody = memo(function ItemCardBody({ item, timeOnly, overdue }: ItemCardProps & { overdue: boolean }) {
  const { tags, categories } = useItemTaxonomy()
  const convert = useConvertItem()
  const toggleDone = useToggleDone()
  const archive = useArchiveItem()
  const setPinned = useSetPinned()
  const deleteItem = useDeleteItem()
  const setProgress = useSetProgress()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const shouldFocus = useUiStore((s) => s.focusItemId === item.id)
  const focusItem = useUiStore((s) => s.focusItem)
  const selectionMode = useUiStore((s) => s.selectionMode)
  const selected = useUiStore((s) => s.selectedIds.includes(item.id))
  const toggleSelected = useUiStore((s) => s.toggleSelected)

  useEffect(() => {
    if (shouldFocus) {
      setEditing(true)
      focusItem(null)
    }
  }, [shouldFocus, focusItem])

  const itemTags = item.tagIds.map((id) => tags.get(id)).filter((t): t is Tag => Boolean(t))
  const itemCats = item.categoryIds
    .map((id) => categories.get(id))
    .filter((c): c is Category => Boolean(c))

  const isTodo = item.kind === 'todo'
  const done = Boolean(item.doneAt)
  const archived = Boolean(item.archivedAt)
  const pinned = Boolean(item.pinnedAt)
  const q = item.quadrant ? QUADRANTS[item.quadrant] : null
  const recurrence = item.recurrence && item.recurrence !== 'none' ? item.recurrence : null
  const progress = done ? 100 : item.progress ?? 0
  const progressColor = done ? 'bg-success' : 'bg-primary'

  return (
    <div
      id={`item-${item.id}`}
      className={cn(
        'flex gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/30 focus-within:border-primary/40',
        archived && 'opacity-60',
        done && 'bg-muted/40',
        pinned && 'border-primary/40',
        selected && 'ring-2 ring-primary/40'
      )}
    >
      <div className="pt-0.5">
        {selectionMode ? (
          <Checkbox aria-label={`选择事项：${item.content}`} checked={selected} onCheckedChange={() => toggleSelected(item.id)} />
        ) : isTodo ? (
          <Checkbox
            aria-label={`${done ? '取消完成' : '标记完成'}：${item.content}`}
            checked={done}
            onCheckedChange={(v) => toggleDone.mutate({ id: item.id, done: Boolean(v) })}
          />
        ) : (
          <StickyNote className="h-4 w-4 text-muted-foreground" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className={cn('break-words text-sm font-medium leading-5', done && 'text-muted-foreground line-through')}>
          {pinned ? <Pin className="mr-1 inline h-3 w-3 text-primary" /> : null}
          {item.content}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {q ? (
            <Badge variant="neutral" className={cn('border-transparent', q.badgeClass)}>
              {q.label}
            </Badge>
          ) : null}
          {item.dueAt ? (
            <span className={cn('text-xs', overdue ? 'text-danger' : 'text-muted-foreground')}>
              截止 {timeOnly ? formatTime(item.dueAt) : formatDateTime(item.dueAt)}
            </span>
          ) : null}
          {recurrence ? (
            <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
              <Repeat className="h-3 w-3" />
              {RECURRENCE_LABEL[recurrence] ?? recurrence}
            </span>
          ) : null}
          {itemTags.map((t) => (
            <TagBadge key={t.id} tag={t} />
          ))}
          {itemCats.map((c) => (
            <span key={c.id} className="text-xs text-muted-foreground">
              · {c.icon} {c.name}
            </span>
          ))}
        </div>
        {isTodo ? (
          <div
            className="mt-2 flex max-w-48 items-center gap-2"
            role="progressbar" aria-label="待办进度"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
          >
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted dark:bg-border">
              <div className={cn('h-full rounded-full transition-[width]', progressColor, PROGRESS_WIDTH_CLASS[progress] ?? 'w-0')} />
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{progress}%</span>
          </div>
        ) : null}
      </div>

      <div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="更多操作" className="text-muted-foreground hover:text-foreground">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" /> 编辑
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                setPinned.mutate(
                  { id: item.id, pinned: !pinned },
                  {
                    onSuccess: () => toast.success(pinned ? '已取消置顶' : '已置顶')
                  }
                )
              }
            >
              {pinned ? (
                <>
                  <PinOff className="h-4 w-4" /> 取消置顶
                </>
              ) : (
                <>
                  <Pin className="h-4 w-4" /> 置顶
                </>
              )}
            </DropdownMenuItem>
            {isTodo ? (
              <DropdownMenuItem
                onClick={() =>
                  convert.mutate(
                    { id: item.id, targetKind: 'note' },
                    { onSuccess: () => toast.success('已转为记录') }
                  )
                }
              >
                <ArrowRightLeft className="h-4 w-4" /> 转为记录
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() =>
                  convert.mutate(
                    { id: item.id, targetKind: 'todo', quadrant: 'q2' },
                    { onSuccess: () => toast.success('已转为待办，可拖拽调整象限') }
                  )
                }
              >
                <ArrowRightLeft className="h-4 w-4" /> 转为待办
              </DropdownMenuItem>
            )}
            {isTodo ? (
              <DropdownMenuItem onClick={() => toggleDone.mutate({ id: item.id, done: !done })}>
                {done ? (
                  <>
                    <RotateCcw className="h-4 w-4" /> 取消完成
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" /> 标记完成
                  </>
                )}
              </DropdownMenuItem>
            ) : null}
            {isTodo && !done ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>设置进度</DropdownMenuLabel>
                {QUICK_PROGRESS_VALUES.map((nextProgress) => (
                  <DropdownMenuItem
                    key={nextProgress}
                    disabled={progress === nextProgress}
                    onClick={() =>
                      setProgress.mutate(
                        { id: item.id, progress: nextProgress },
                        { onSuccess: () => toast.success(`进度已更新为 ${nextProgress}%`) }
                      )
                    }
                  >
                    {nextProgress}%
                  </DropdownMenuItem>
                ))}
              </>
            ) : null}
            <DropdownMenuSeparator />
            {archived ? (
              <DropdownMenuItem
                onClick={() =>
                  archive.mutate(
                    { id: item.id, archived: false },
                    { onSuccess: () => toast.success('已恢复') }
                  )
                }
              >
                <RotateCcw className="h-4 w-4" /> 恢复
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                className="text-danger focus:text-danger"
                onClick={() =>
                  archive.mutate(
                    { id: item.id, archived: true },
                    {
                      onSuccess: () =>
                        toast.success('已归档', undefined, {
                          label: '撤销',
                          onClick: () => {
                            archive.mutate({ id: item.id, archived: false })
                          }
                        })
                    }
                  )
                }
              >
                <Archive className="h-4 w-4" /> 归档
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-4 w-4" /> 删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ItemEditDialog item={item} open={editing} onOpenChange={setEditing} />
      {confirmDelete && (
        <ConfirmDialog
          open
          onOpenChange={setConfirmDelete}
          title="删除事项"
          description="删除后无法恢复，确定删除该事项？"
          confirmText="删除"
          danger
          onConfirm={() => deleteItem.mutate(
            { id: item.id },
            { onSuccess: () => toast.success('已删除') }
          )}
        />
      )}
    </div>
  )
})
