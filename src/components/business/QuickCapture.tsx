import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { captureItemSchema, type CaptureItemInput } from '@/schemas/item'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { REMIND_LEADS, computeRemindAt } from '@/lib/utils/date'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useCreateItem, isIpcError } from '@/lib/query/items'
import { useCategories, useTags } from '@/lib/query/taxonomy'
import { useUiStore } from '@/stores/uiStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { toast } from '@/stores/toastStore'
import { QUADRANT_ORDER, QUADRANTS } from '@/lib/quadrant'
import { cn } from '@/lib/utils/cn'

const DEFAULT_VALUES: CaptureItemInput = {
  content: '',
  kind: 'note',
  quadrant: 'q2',
  dueAt: '',
  categoryId: '',
  tagIds: []
}

export function QuickCapture() {
  const open = useUiStore((s) => s.captureOpen)
  const closeCapture = useUiStore((s) => s.closeCapture)
  const continueCapture = useSettingsStore((s) => s.continueCapture)
  const setContinueCapture = useSettingsStore((s) => s.setContinueCapture)
  const { data: categories = [] } = useCategories()
  const { data: tags = [] } = useTags()
  const createItem = useCreateItem()

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<CaptureItemInput>({
    resolver: zodResolver(captureItemSchema),
    defaultValues: DEFAULT_VALUES
  })

  const kind = watch('kind')
  const dueAtVal = watch('dueAt') ?? ''
  const selectedTags = watch('tagIds') ?? []
  const [reminderEnabled, setReminderEnabled] = useState(false)
  const [lead, setLead] = useState(0)

  useEffect(() => {
    if (open) {
      reset(DEFAULT_VALUES)
      setReminderEnabled(false)
      setLead(0)
    }
  }, [open, reset])

  const toggleTag = (id: string) => {
    const next = selectedTags.includes(id)
      ? selectedTags.filter((t) => t !== id)
      : [...selectedTags, id]
    setValue('tagIds', next, { shouldDirty: true })
  }

  const onSubmit = handleSubmit((values) => {
    createItem.mutate(
      {
        content: values.content,
        kind: values.kind,
        quadrant: values.kind === 'todo' ? (values.quadrant ?? 'q2') : null,
        dueAt:
          values.kind === 'todo' && values.dueAt
            ? new Date(`${values.dueAt}T09:00:00`).toISOString()
            : null,
        remindAt:
          values.kind === 'todo' && reminderEnabled && values.dueAt
            ? computeRemindAt(values.dueAt, lead)
            : null,
        categoryIds: values.categoryId ? [values.categoryId] : [],
        tagIds: values.tagIds ?? []
      },
      {
        onSuccess: () => {
          toast.success('已记录')
          if (continueCapture) {
            reset(DEFAULT_VALUES)
            setReminderEnabled(false)
            setLead(0)
          } else {
            closeCapture()
          }
        },
        onError: (error: unknown) => {
          toast.error('创建失败', isIpcError(error) ? error.message : '请稍后重试')
        }
      }
    )
  })

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : closeCapture())}>
      <DialogContent title="快速记录" description="随手记下想法，或直接创建待办。Ctrl+Enter 提交。">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Textarea
              {...register('content')}
              autoFocus
              placeholder="记点什么…（Ctrl+Enter 提交，Enter 换行）"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  void onSubmit()
                }
              }}
              className="min-h-[100px]"
            />
            {errors.content ? (
              <p className="text-xs text-danger">{errors.content.message}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Controller
              control={control}
              name="kind"
              render={({ field }) => (
                <div className="inline-flex rounded-md bg-muted p-1">
                  {(['note', 'todo'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => field.onChange(k)}
                      className={cn(
                        'rounded px-3 py-1 text-sm font-medium transition-colors',
                        field.value === k
                          ? 'bg-card text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {k === 'note' ? '记录' : '待办'}
                    </button>
                  ))}
                </div>
              )}
            />

            {kind === 'todo' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Label className="text-muted-foreground">象限</Label>
                <Controller
                  control={control}
                  name="quadrant"
                  render={({ field }) => (
                    <Select value={field.value ?? 'q2'} onValueChange={field.onChange}>
                      <SelectTrigger className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUADRANT_ORDER.map((q) => (
                          <SelectItem key={q} value={q}>
                            <span className="flex items-center gap-2">
                              <span className={cn('h-2 w-2 rounded-full', QUADRANTS[q].dotClass)} />
                              {QUADRANTS[q].label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <Label className="text-muted-foreground">截止</Label>
                <Input type="date" {...register('dueAt')} className="w-40" />
              </div>
            ) : null}
          </div>

          {kind === 'todo' && dueAtVal ? (
            <div className="flex items-center gap-2">
              <Label className="text-muted-foreground">提醒</Label>
              <Checkbox
                checked={reminderEnabled}
                onCheckedChange={(v) => setReminderEnabled(Boolean(v))}
              />
              <Select
                value={String(lead)}
                onValueChange={(v) => setLead(Number(v))}
                disabled={!reminderEnabled}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REMIND_LEADS.map((opt) => (
                    <SelectItem key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-muted-foreground">分类</Label>
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <Select
                  value={field.value ?? 'none'}
                  onValueChange={(v) => field.onChange(v === 'none' ? '' : v)}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="不归类" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">不归类</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="flex items-center gap-2">
                          <span>{c.icon}</span>
                          {c.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {tags.length > 0 ? (
            <div className="space-y-1.5">
              <Label className="text-muted-foreground">标签</Label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const on = selectedTags.includes(t.id)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTag(t.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                        on
                          ? 'border-primary/40 bg-primary/10 text-foreground'
                          : 'border-border text-muted-foreground hover:bg-muted'
                      )}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                      {t.name}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Checkbox
              checked={continueCapture}
              onCheckedChange={(v) => setContinueCapture(Boolean(v))}
            />
            创建后继续下一条
          </label>

          <DialogFooter>
            <p className="mr-auto hidden text-xs text-muted-foreground sm:block">Ctrl + Enter 提交</p>
            <Button type="button" variant="ghost" onClick={closeCapture}>
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting || createItem.isPending}>
              {createItem.isPending ? '创建中…' : '创建'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
