import { useState } from 'react'
import { MoreHorizontal, Pencil, ArrowRightLeft, Check, RotateCcw, Archive, StickyNote } from 'lucide-react'
import type { Item, Tag, Category } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTags, useCategories } from '@/lib/query/taxonomy'
import { useConvertItem, useToggleDone, useArchiveItem } from '@/lib/query/items'
import { toast } from '@/stores/toastStore'
import { QUADRANTS } from '@/lib/quadrant'
import { TagBadge } from './TagBadge'
import { ItemEditDialog } from './ItemEditDialog'
import { formatDateTime } from '@/lib/utils/date'
import { cn } from '@/lib/utils/cn'

export function ItemCard({ item }: { item: Item }) {
  const { data: tags = [] } = useTags()
  const { data: categories = [] } = useCategories()
  const convert = useConvertItem()
  const toggleDone = useToggleDone()
  const archive = useArchiveItem()
  const [editing, setEditing] = useState(false)

  const tagMap = new Map<string, Tag>(tags.map((t) => [t.id, t]))
  const catMap = new Map<string, Category>(categories.map((c) => [c.id, c]))
  const itemTags = item.tagIds
    .map((id) => tagMap.get(id))
    .filter((t): t is Tag => Boolean(t))
  const itemCats = item.categoryIds
    .map((id) => catMap.get(id))
    .filter((c): c is Category => Boolean(c))

  const isTodo = item.kind === 'todo'
  // 后端省略 null 字段，故用真值判断（兼容 undefined）
  const done = Boolean(item.doneAt)
  const archived = Boolean(item.archivedAt)
  const q = item.quadrant ? QUADRANTS[item.quadrant] : null

  return (
    <div
      className={cn(
        'group flex gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/30',
        archived && 'opacity-60',
        done && 'bg-muted/40'
      )}
    >
      <div className="pt-0.5">
        {isTodo ? (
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
          {item.content}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {q ? (
            <Badge variant="neutral" className={cn('border-transparent', q.badgeClass)}>
              {q.label}
            </Badge>
          ) : null}
          {item.dueAt ? (
            <span className="text-xs text-muted-foreground">截止 {formatDateTime(item.dueAt)}</span>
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
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ItemEditDialog item={item} open={editing} onOpenChange={setEditing} />
    </div>
  )
}
