import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, MoreHorizontal, Pencil, Trash2, FolderKanban } from 'lucide-react'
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
import { useCategories, useDeleteCategory } from '@/lib/query/taxonomy'
import type { Category } from '@/types'

export function CategoriesPage() {
  const { data: categories = [], isLoading } = useCategories()
  const remove = useDeleteCategory()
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

  return (
    <PageContainer className="mx-auto max-w-4xl">
      <PageHeader
        title="分类"
        description="把事项按主题串起来。点击某个分类，可查看其下全部记录与待办。"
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <div
              key={c.id}
              className="group relative rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/30"
            >
              <Link to={`/categories/${c.id}`} className="block">
                <div className="flex items-center gap-2">
                  <span className="text-2xl leading-none">{c.icon}</span>
                  <span className="font-semibold text-foreground">{c.name}</span>
                </div>
                {c.description ? (
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>
                ) : null}
                <span className="mt-3 inline-block text-xs font-medium text-primary">
                  查看事项 →
                </span>
              </Link>
              <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openEdit(c)}>
                      <Pencil className="h-4 w-4" /> 编辑
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-danger focus:text-danger"
                      onClick={() => setConfirmId(c.id)}
                    >
                      <Trash2 className="h-4 w-4" /> 删除
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
        </div>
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
