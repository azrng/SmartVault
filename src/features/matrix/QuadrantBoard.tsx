import { useState } from 'react'
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragEndEvent
} from '@dnd-kit/core'
import { Pencil } from 'lucide-react'
import type { Item, Quadrant, Tag } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { TagBadge } from '@/components/business/TagBadge'
import { ItemEditDialog } from '@/components/business/ItemEditDialog'
import { useItems, useMoveQuadrant, useToggleDone } from '@/lib/query/items'
import { useTags } from '@/lib/query/taxonomy'
import { QUADRANT_ORDER, QUADRANTS } from '@/lib/quadrant'
import { cn } from '@/lib/utils/cn'

function DraggableTodo({ item }: { item: Item }) {
  const { data: tags = [] } = useTags()
  const toggleDone = useToggleDone()
  const [editing, setEditing] = useState(false)
  const tagMap = new Map<string, Tag>(tags.map((t) => [t.id, t]))
  const itemTags = item.tagIds
    .map((id) => tagMap.get(id))
    .filter((t): t is Tag => Boolean(t))

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    data: { quadrant: item.quadrant }
  })
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined
  const done = item.doneAt !== null

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        'flex cursor-grab gap-2 rounded-md border border-border bg-card p-2.5 text-sm shadow-sm transition-shadow active:cursor-grabbing',
        isDragging && 'z-10 opacity-60 shadow-md'
      )}
    >
      <div className="pt-0.5" onPointerDown={(e) => e.stopPropagation()}>
        <Checkbox
          checked={done}
          onCheckedChange={(v) => toggleDone.mutate({ id: item.id, done: Boolean(v) })}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn('break-words', done && 'text-muted-foreground line-through')}>
          {item.content}
        </p>
        {itemTags.length > 0 ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {itemTags.map((t) => (
              <TagBadge key={t.id} tag={t} />
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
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
      <div className="flex-1 space-y-2">
        {items.map((item) => (
          <DraggableTodo key={item.id} item={item} />
        ))}
        {items.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
            拖入待办
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function QuadrantBoard() {
  const { data: items = [], isLoading } = useItems({
    kind: 'todo',
    done: 'open',
    archived: false
  })
  const move = useMoveQuadrant()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const byQuadrant = (q: Quadrant): Item[] => items.filter((i) => i.quadrant === q)

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over) return
    if (!QUADRANT_ORDER.includes(over.id as Quadrant)) return
    const target = over.id as Quadrant
    const current = active.data.current?.quadrant as Quadrant | undefined
    if (current !== target) {
      move.mutate({ id: String(active.id), quadrant: target })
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
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {QUADRANT_ORDER.map((q) => (
          <QuadrantColumn key={q} quadrant={q} items={byQuadrant(q)} />
        ))}
      </div>
    </DndContext>
  )
}
