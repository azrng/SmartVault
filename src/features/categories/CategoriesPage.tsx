import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, MoreHorizontal, Pencil, Trash2, FolderKanban, GripVertical } from 'lucide-react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, rectSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/business/ConfirmDialog'
import { CategoryFormDialog } from './CategoryFormDialog'
import { useCategories, useDeleteCategory, useReorderCategories } from '@/lib/query/taxonomy'
import { cn } from '@/lib/utils/cn'
import type { Category } from '@/types'

function SortableCategory({
  category,
  onEdit,
  onRequestDelete
}: {
  category: Category
  onEdit: (c: Category) => void
  onRequestDelete: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id
  })
  const style = { transform: CSS.Transform.toString(transform), transition }
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group relative rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/30',
        isDragging && 'z-10 opacity-60 shadow-md'
      )}
    >
      {/* 仅手柄绑定拖拽，避免与卡片内链接、菜单冲突 */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        title="拖动排序"
        className="absolute left-1.5 top-1.5 cursor-grab rounded p-0.5 text-muted-foreground/50 opacity-0 pointer-events-none transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Link to={`/categories/${category.id}`} className="block">
        <div className="flex items-center gap-2">
          <span className="text-2xl leading-none">{category.icon}</span>
          <span className="font-semibold text-foreground">{category.name}</span>
        </div>
        {category.description ? (
          <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{category.description}</p>
        ) : null}
        <span className="mt-3 inline-block text-xs font-medium text-primary">查看事项 →</span>
      </Link>
      <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(category)}>
              <Pencil className="h-4 w-4" /> 编辑
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={() => onRequestDelete(category.id)}
            >
              <Trash2 className="h-4 w-4" /> 删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}

export function CategoriesPage() {
  const { data: categories = [], isLoading } = useCategories()
  const remove = useDeleteCategory()
  const reorder = useReorderCategories()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Category | undefined>(undefined)
  const [confirmId, setConfirmId] = useState<string | undefined>(undefined)

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }
  const openEdit = (category: Category) => {
    setEditing(category)
    setFormOpen(true)
  }

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = categories.findIndex((c) => c.id === active.id)
    const newIndex = categories.findIndex((c) => c.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(categories, oldIndex, newIndex).map((c) => c.id)
    reorder.mutate(next)
  }

  return (
    <PageContainer className="mx-auto max-w-5xl">
      <PageHeader
        title="分类"
        description="把事项按主题串起来。点击分类查看其下事项；拖动卡片左上角手柄可排序。"
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> 新建分类
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <Empty
          icon={<FolderKanban className="h-6 w-6" />}
          title="还没有分类"
          description="创建一个分类，例如「AI 做的事情」，把相关事项串起来。"
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> 新建分类
            </Button>
          }
        />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={categories.map((c) => c.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c) => (
                <SortableCategory
                  key={c.id}
                  category={c}
                  onEdit={openEdit}
                  onRequestDelete={setConfirmId}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <CategoryFormDialog open={formOpen} onOpenChange={setFormOpen} category={editing} />
      <ConfirmDialog
        open={Boolean(confirmId)}
        onOpenChange={(o) => !o && setConfirmId(undefined)}
        title="删除分类"
        description="仅解除归属关系，分类下的的事项会保留。确认删除？"
        confirmText="删除"
        danger
        onConfirm={() => {
          if (confirmId) remove.mutate(confirmId)
        }}
      />
    </PageContainer>
  )
}
