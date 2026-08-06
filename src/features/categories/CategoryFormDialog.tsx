import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { categoryFormSchema, type CategoryFormInput } from '@/schemas/taxonomy'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useCreateCategory, useUpdateCategory } from '@/lib/query/taxonomy'
import { toast } from '@/stores/toastStore'
import { isIpcError } from '@/lib/query/items'
import { CATEGORY_ICONS } from '@/lib/icons'
import { cn } from '@/lib/utils/cn'
import type { Category } from '@/types'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  category?: Category
}

export function CategoryFormDialog({ open, onOpenChange, category }: Props) {
  const create = useCreateCategory()
  const update = useUpdateCategory()
  const isEdit = Boolean(category)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<CategoryFormInput>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: '', color: '#2563eb', icon: '📂', description: '' }
  })
  const color = watch('color')
  const icon = watch('icon')

  // 仅在「打开」或「切换到不同分类」时播种；编辑期间后台重取（同 id 新引用）不覆盖未保存编辑
  const seedSessionRef = useRef<{ open: boolean; id: string | undefined } | null>(null)
  useEffect(() => {
    const id = category?.id
    const shouldSeed = seedSessionRef.current?.open !== true || seedSessionRef.current?.id !== id
    if (open && shouldSeed) {
      reset(
        category
          ? {
              name: category.name,
              color: category.color,
              icon: category.icon,
              description: category.description
            }
          : { name: '', color: '#2563eb', icon: '📂', description: '' }
      )
    }
    seedSessionRef.current = { open, id }
  }, [open, category, reset])

  const onSubmit = (values: CategoryFormInput) => {
    const action = isEdit
      ? update.mutateAsync({ id: category!.id, patch: values })
      : create.mutateAsync(values)
    action
      .then(() => {
        toast.success(isEdit ? '已更新' : '已创建')
        onOpenChange(false)
      })
      .catch((error: unknown) => {
        toast.error('保存失败', isIpcError(error) ? error.message : undefined)
      })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={isEdit ? '编辑分类' : '新建分类'}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label>图标</Label>
            <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto rounded-md border border-border bg-card p-1.5">
              {CATEGORY_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setValue('icon', emoji, { shouldValidate: true })}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded text-lg transition-colors hover:bg-muted',
                    icon === emoji && 'bg-primary/15 ring-1 ring-primary'
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label>名称</Label>
              <Input {...register('name')} placeholder="如：AI 做的事情" />
              {errors.name ? (
                <p className="text-xs text-danger">{errors.name.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>颜色</Label>
              <Input
                type="color"
                value={color}
                onChange={(e) => setValue('color', e.target.value, { shouldValidate: true })}
                className="h-9 w-12 cursor-pointer p-1"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>描述</Label>
            <Textarea
              {...register('description')}
              placeholder="这个分类用来串联什么？"
              className="min-h-[60px]"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEdit ? '保存' : '创建'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
