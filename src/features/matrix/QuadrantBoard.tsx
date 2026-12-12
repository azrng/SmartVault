import { useMemo, useState } from 'react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Pencil, Pin } from 'lucide-react'
import type { Item, Quadrant, Tag } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { TagBadge } from '@/components/business/TagBadge'
import { ItemEditDialog } from '@/components/business/ItemEditDialog'
import { useItems, useMoveQuadrant, useToggleDone } from '@/lib/query/items'
import { useItemTaxonomy } from '@/components/business/ItemTaxonomyProvider'
import { QUADRANT_ORDER, QUADRANTS } from '@/lib/quadrant'
import { cn } from '@/lib/utils/cn'
import { formatDateTime, isOverdue } from '@/lib/utils/date'

function SortableTodo({ item }: { item: Item }) {
  const { tags } = useItemTaxonomy()
  const toggleDone = useToggleDone()
  const [editing, setEditing] = useState(false)
  const itemTags = item.tagIds.map((id) => tags.get(id)).filter((t): t is Tag => Boolean(t))

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: { quadrant: item.quadrant }
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition
  }
  const done = Boolean(item.doneAt)
  const pinned = Boolean(item.pinnedAt)
  const overdue = !done && isOverdue(item.dueAt)

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        'flex cursor-grab gap-2 rounded-md border border-border bg-card p-2.5 text-sm shadow-sm transition-shadow active:cursor-grabbing',
        isDragging && 'z-10 opacity-60 shadow-md',
        pinned && 'border-primary/40'
      )}
    >
      <div className="pt-0.5" onPointerDown={(e) => e.stopPropagation()}>
        <Checkbox
          aria-label={`标记完成：${item.content}`}
          checked={done}
          onCheckedChange={(v) => toggleDone.mutate({ id: item.id, done: Boolean(v) })}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn('break-words', done && 'text-muted-foreground line-through')}>
          {pinned ? <Pin className="mr-1 inline h-3 w-3 text-primary" /> : null}
          {item.content}
        </p>
        {item.dueAt || itemTags.length > 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {item.dueAt ? (
              <span className={cn('text-xs', overdue ? 'text-danger' : 'text-muted-foreground')}>
                截止 {formatDateTime(item.dueAt)}
              </span>
            ) : null}
            {itemTags.map((t) => (
              <TagBadge key={t.id} tag={t} />
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={`编辑事项：${item.content}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setEditing(true)}
        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      <ItemEditDialog item={item} open={editing} onOpenChange={setEditing} />
    </div>
  )
}

function QuadrantColumn({ quadrant, items }: { quadrant: Quadrant; items: Item[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: quadrant })
  const meta = QUADRANTS[quadrant]
  const ids = items.map((i) => i.id)
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[200px] flex-col rounded-lg border border-border bg-muted/30 p-3 transition-colors',
        isOver && 'border-primary bg-primary/5'
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className={cn('h-2.5 w-2.5 rounded-full', meta.dotClass)} />
            <span className="text-sm font-semibold text-foreground">{meta.label}</span>
          </div>
          <span className="text-xs text-muted-foreground">{meta.sublabel}</span>
        </div>
        <span className="rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground">
          {items.length}
        </span>
      </div>
      <SortableContext items={ids} strategy={verticalListSortingStrategy} id={quadrant}>
        <div className="flex-1 space-y-2">
          {items.map((item) => (
            <SortableTodo key={item.id} item={item} />
          ))}
          {items.length === 0 ? (
            <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
              拖入待办
            </div>
          ) : null}
        </div>
      </SortableContext>
    </div>
  )
}

export function QuadrantBoard() {
  const { items = [], isLoading } = useItems({
    kind: 'todo',
    done: 'open',
    archived: false
  })
  const move = useMoveQuadrant()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const grouped = useMemo(() => {
    const map: Record<Quadrant, Item[]> = { q1: [], q2: [], q3: [], q4: [] }
    for (const item of items) {
      if (item.quadrant && map[item.quadrant]) map[item.quadrant].push(item)
    }
    // 每个象限按截止时间正序；无截止时间的排末尾（稳定排序，保留原相对顺序）
    for (const q of QUADRANT_ORDER) {
      map[q].sort((a, b) => {
        const ta = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY
        const tb = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY
        return ta - tb
      })
    }
    return map
  }, [items])

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over) return
    const activeId = String(active.id)
    const overId = String(over.id)
    const fromQ = active.data.current?.quadrant as Quadrant | undefined

    // 拖到象限容器
    if (QUADRANT_ORDER.includes(overId as Quadrant)) {
      const target = overId as Quadrant
      if (fromQ !== target) {
        move.mutate({ id: activeId, quadrant: target })
      }
      return
    }

    // 拖到另一事项上：仅处理跨象限移动；同象限内顺序固定按截止时间
    const overItem = items.find((i) => i.id === overId)
    if (!overItem?.quadrant || !fromQ) return
    if (fromQ !== overItem.quadrant) {
      move.mutate({ id: activeId, quadrant: overItem.quadrant })
    }
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {QUADRANT_ORDER.map((q) => (
          <Skeleton key={q} className="h-56 w-full" />
        ))}
      </div>
    )
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {QUADRANT_ORDER.map((q) => (
          <QuadrantColumn key={q} quadrant={q} items={grouped[q]} />
        ))}
      </div>
    </DndContext>
  )
}
