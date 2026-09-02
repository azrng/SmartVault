import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Tag as TagIcon, Trash2, ExternalLink, GripVertical } from 'lucide-react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ConfirmDialog } from '@/components/business/ConfirmDialog'
import { useTags, useCreateTag, useUpdateTag, useDeleteTag, useReorderTags } from '@/lib/query/taxonomy'
import { isIpcError } from '@/lib/query/items'
import { toast } from '@/stores/toastStore'
import { cn } from '@/lib/utils/cn'
import type { Tag } from '@/types'

function TagRow({ tag, onRequestDelete }: { tag: Tag; onRequestDelete: (id: string) => void }) {
  const update = useUpdateTag()
  const [name, setName] = useState(tag.name)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tag.id
  })
  const style = { transform: CSS.Transform.toString(transform), transition }

  useEffect(() => setName(tag.name), [tag.name])

  const commit = () => {
    const trimmed = name.trim()
    if (trimmed && trimmed !== tag.name) {
      update.mutate(
        { id: tag.id, patch: { name: trimmed } },
        {
          onError: (e: unknown) => toast.error('重命名失败', isIpcError(e) ? e.message : undefined)
        }
      )
    } else {
      setName(tag.name)
    }
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-center gap-2 rounded-md border border-border bg-card p-2',
        isDragging && 'z-10 opacity-60 shadow-md'
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        title="拖动排序"
        className="flex shrink-0 cursor-grab items-center text-muted-foreground/50 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="h-8 flex-1"
      />
      <input
        type="color"
        value={tag.color}
        onChange={(e) => update.mutate({ id: tag.id, patch: { color: e.target.value } })}
        className="h-8 w-9 cursor-pointer rounded border border-border bg-card p-0.5"
        title="标签颜色"
      />
      <Button variant="ghost" size="icon-sm" asChild title="查看该标签下事项">
        <Link to={`/inbox?tagId=${encodeURIComponent(tag.id)}`}>
          <ExternalLink className="h-4 w-4" />
        </Link>
      </Button>
      <Button variant="ghost" size="icon-sm" onClick={() => onRequestDelete(tag.id)} title="删除标签">
        <Trash2 className="h-4 w-4 text-danger" />
      </Button>
    </div>
  )
}

export function TagsPage() {
  const { data: tags = [], isLoading } = useTags()
  const create = useCreateTag()
  const remove = useDeleteTag()
  const reorder = useReorderTags()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const [name, setName] = useState('')
  const [color, setColor] = useState('#64748b')
  const [confirmId, setConfirmId] = useState<string | undefined>()

  const add = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    create.mutate(
      { name: trimmed, color },
      {
        onSuccess: () => {
          setName('')
          toast.success('已添加标签')
        },
        onError: (e: unknown) => toast.error('添加失败', isIpcError(e) ? e.message : undefined)
      }
    )
  }

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = tags.findIndex((t) => t.id === active.id)
    const newIndex = tags.findIndex((t) => t.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(tags, oldIndex, newIndex).map((t) => t.id)
    reorder.mutate(next)
  }

  return (
    <PageContainer className="mx-auto max-w-4xl">
      <PageHeader title="标签" description="给事项打标，便于跨分类、跨象限筛选同一主题。拖动左侧手柄可排序。" />

      <section className="space-y-3">
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label>新增标签</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
              placeholder="如：效率、运维、内部管理"
            />
          </div>
          <div className="space-y-1.5">
            <Label>颜色</Label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-12 cursor-pointer rounded border border-border bg-card p-1"
            />
          </div>
          <Button onClick={add}>
            <Plus className="h-4 w-4" /> 添加
          </Button>
        </div>

        <div className="space-y-2">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
          ) : tags.length === 0 ? (
            <Empty
              icon={<TagIcon className="h-6 w-6" />}
              title="还没有标签"
              description="添加标签后，可在编辑事项时为它打标。"
            />
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={tags.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                {tags.map((tag) => (
                  <TagRow key={tag.id} tag={tag} onRequestDelete={setConfirmId} />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(confirmId)}
        onOpenChange={(o) => !o && setConfirmId(undefined)}
        title="删除标签"
        description="将从所有事项上移除此标签，事项本身会保留。此操作不可撤销。"
        confirmText="删除"
        danger
        onConfirm={() => {
          if (!confirmId) return
          remove.mutate(confirmId, {
            onSuccess: () => toast.success('已删除标签'),
            onError: (e: unknown) => toast.error('删除失败', isIpcError(e) ? e.message : undefined)
          })
        }}
      />
    </PageContainer>
  )
}
