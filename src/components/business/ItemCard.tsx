import { useEffect, useState } from 'react'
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
import { useTags, useCategories } from '@/lib/query/taxonomy'
import {
  useConvertItem,
  useToggleDone,
  useArchiveItem,
  useSetPinned,
  useDeleteItem,
  useUpdateItem
} from '@/lib/query/items'
import { toast } from '@/stores/toastStore'
import { useUiStore } from '@/stores/uiStore'
import { QUADRANTS } from '@/lib/quadrant'
import { TagBadge } from './TagBadge'
import { ItemEditDialog } from './ItemEditDialog'
import { ConfirmDialog } from './ConfirmDialog'
import { formatDateTime, formatTime } from '@/lib/utils/date'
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

export function ItemCard({ item, timeOnly }: { item: Item; timeOnly?: boolean }) {
  const { data: tags = [] } = useTags()
  const { data: categories = [] } = useCategories()
  const convert = useConvertItem()
  const toggleDone = useToggleDone()
  const archive = useArchiveItem()
  const setPinned = useSetPinned()
  const deleteItem = useDeleteItem()
  const updateItem = useUpdateItem()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const focusItemId = useUiStore((s) => s.focusItemId)
  const focusItem = useUiStore((s) => s.focusItem)
  const selectionMode = useUiStore((s) => s.selectionMode)
  const selectedIds = useUiStore((s) => s.selectedIds)
  const toggleSelected = useUiStore((s) => s.toggleSelected)

  useEffect(() => {
    if (focusItemId === item.id) {
      setEditing(true)
      focusItem(null)
    }
  }, [focusItemId, item.id, focusItem])

  const tagMap = new Map<string, Tag>(tags.map((t) => [t.id, t]))
  const catMap = new Map<string, Category>(categories.map((c) => [c.id, c]))
  const itemTags = item.tagIds.map((id) => tagMap.get(id)).filter((t): t is Tag => Boolean(t))
  const itemCats = item.categoryIds
    .map((id) => catMap.get(id))
    .filter((c): c is Category => Boolean(c))

  const isTodo = item.kind === 'todo'
  const done = Boolean(item.doneAt)
  const archived = Boolean(item.archivedAt)
  const pinned = Boolean(item.pinnedAt)
  const selected = selectedIds.includes(item.id)
  const q = item.quadrant ? QUADRANTS[item.quadrant] : null
  const recurrence = item.recurrence && item.recurrence !== 'none' ? item.recurrence : null
  const progress = done ? 100 : item.progress ?? 0

  return (
    <div
      id={`item-${item.id}`}
      className={cn(
        'group flex gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/30',
        archived && 'opacity-60',
        done && 'bg-muted/40',
        pinned && 'border-primary/40',
        selected && 'ring-2 ring-primary/40'
      )}
    >
      <div className="pt-0.5">
        {selectionMode ? (
          <Checkbox checked={selected} onCheckedChange={() => toggleSelected(item.id)} />
        ) : isTodo ? (
          <Checkbox
            checked={done}
            onCheckedChange={(v) => toggleDone.mutate({ id: item.id, done: Boolean(v) })}
          />
        ) : (
          <StickyNote className="h-4 w-4 text-muted-foreground" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className={cn('break-words text-sm', done && 'text-muted-foreground line-through')}>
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
            <span className="text-xs text-muted-foreground">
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
          <div className="mt-2 flex items-center gap-2" aria-label={`进度 ${progress}%`}>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className={cn('h-full rounded-full bg-primary transition-[width]', PROGRESS_WIDTH_CLASS[progress] ?? 'w-0')} />
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{progress}%</span>
          </div>
        ) : null}
      </div>

      <div className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm">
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
                      updateItem.mutate(
                        {
                          id: item.id,
                          patch: {
                            progress: nextProgress,
                            dueAt: item.dueAt,
                            remindAt: item.remindAt ?? null,
                            recurrence: item.recurrence ?? 'none'
                          }
                        },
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
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="删除事项"
        description="删除后无法恢复，确定删除该事项？"
        confirmText="删除"
        danger
        onConfirm={() =>
          deleteItem.mutate(
            { id: item.id },
            { onSuccess: () => toast.success('已删除') }
          )
        }
      />
    </div>
  )
}
