import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { captureItemSchema, type CaptureItemInput } from '@/schemas/item'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { REMIND_LEADS, computeRemindAt, datetimeLocalToIso, isReminderUpcoming, isoToDatetimeLocal } from '@/lib/utils/date'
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
import { TagBadge } from './TagBadge'
import { CategoryBadge } from './CategoryBadge'

const DEFAULT_VALUES: CaptureItemInput = {
  content: '',
  kind: 'note',
  quadrant: 'q2',
  dueAt: '',
  progress: 0,
  categoryIds: [],
  tagIds: [],
  createdAt: ''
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
  const selectedCats = watch('categoryIds') ?? []
  const [reminderEnabled, setReminderEnabled] = useState(false)
  const [lead, setLead] = useState(0)
  const [recurrence, setRecurrence] = useState('none')
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false)

  useEffect(() => {
    if (open) {
      reset(DEFAULT_VALUES)
      setReminderEnabled(false)
      setLead(0)
      setRecurrence('none')
      setAdvancedOptionsOpen(false)
      setValue('createdAt', isoToDatetimeLocal(new Date().toISOString()))
    }
  }, [open, reset])

  const toggleTag = (id: string) => {
    const next = selectedTags.includes(id)
      ? selectedTags.filter((t) => t !== id)
      : [...selectedTags, id]
    setValue('tagIds', next, { shouldDirty: true })
  }

  const toggleCategory = (id: string) => {
    const next = selectedCats.includes(id)
      ? selectedCats.filter((c) => c !== id)
      : [...selectedCats, id]
    setValue('categoryIds', next, { shouldDirty: true })
  }

  const onSubmit = handleSubmit((values) => {
    if (
      values.kind === 'todo' &&
      reminderEnabled &&
      values.dueAt &&
      !isReminderUpcoming(values.dueAt, lead)
    ) {
      toast.error('提醒时间已过', '请调晚截止时间或减小提前量')
      return
    }
    createItem.mutate(
      {
        content: values.content,
        kind: values.kind,
        quadrant: values.kind === 'todo' ? (values.quadrant ?? 'q2') : null,
        dueAt:
          values.kind === 'todo' && values.dueAt
            ? datetimeLocalToIso(values.dueAt)
            : null,
        remindAt:
          values.kind === 'todo' && reminderEnabled && values.dueAt
            ? computeRemindAt(values.dueAt, lead)
            : null,
        recurrence: values.kind === 'todo' ? recurrence : 'none',
        progress: 0,
        categoryIds: values.categoryIds ?? [],
        tagIds: values.tagIds ?? [],
        createdAt: datetimeLocalToIso(values.createdAt) ?? undefined
      },
      {
        onSuccess: () => {
          toast.success('已记录')
          if (continueCapture) {
            // 继续创建下一条：清空表单，但把创建时间刷新为当前时刻（DEFAULT_VALUES.createdAt 为空串）
            reset({ ...DEFAULT_VALUES, createdAt: isoToDatetimeLocal(new Date().toISOString()) })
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
      <DialogContent
        title="快速记录"
        description="先写下念头，需要时再补待办选项。Ctrl+Enter 提交。"
        className="max-w-lg"
        footer={
          <DialogFooter className="mt-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground sm:mr-auto">
              <Checkbox
                checked={continueCapture}
                onCheckedChange={(v) => setContinueCapture(Boolean(v))}
              />
              创建后继续下一条
            </label>
            <div className="flex items-center justify-end gap-2">
              <span className="mr-1 hidden text-[11px] text-muted-foreground md:inline">
                Ctrl+Enter
              </span>
              <Button type="button" variant="ghost" onClick={closeCapture}>
                取消
              </Button>
              <Button
                type="submit"
                form="quick-capture-form"
                disabled={isSubmitting || createItem.isPending}
              >
                {createItem.isPending ? '创建中…' : '创建'}
              </Button>
            </div>
          </DialogFooter>
        }
      >
        <form id="quick-capture-form" onSubmit={onSubmit} className="space-y-4">
          {/* 1. 内容：主焦点 */}
          <div className="space-y-1.5">
            <Textarea
              {...register('content')}
              autoFocus
              placeholder="记点什么…"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  void onSubmit()
                }
              }}
              className="min-h-24 resize-none text-base leading-relaxed focus-visible:ring-0 focus-visible:border-ring"
            />
            {errors.content ? (
              <p className="text-xs text-danger">{errors.content.message}</p>
            ) : null}
          </div>

          {/* 类型切换 + 创建时间：同一行，节省纵向空间 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
            <Controller
              control={control}
              name="kind"
              render={({ field }) => (
                <div className="inline-flex w-fit shrink-0 rounded-md bg-muted p-1">
                  {(['note', 'todo'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => field.onChange(k)}
                      className={cn(
                        'rounded px-4 py-1.5 text-sm font-medium transition-colors',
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
            <div className="flex min-w-0 items-center gap-2 sm:justify-end">
              <Label className="whitespace-nowrap text-xs text-muted-foreground">创建时间</Label>
              <Input
                type="datetime-local"
                {...register('createdAt')}
                className="min-w-0 flex-1 bg-card"
              />
            </div>
          </div>

          {/* 3. 待办选项：网格对齐，仅 kind=todo 时出现 */}
          {kind === 'todo' ? (
            <div className="space-y-3 border-y border-border/60 py-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">象限</Label>
                  <Controller
                    control={control}
                    name="quadrant"
                    render={({ field }) => (
                      <Select value={field.value ?? 'q2'} onValueChange={field.onChange}>
                        <SelectTrigger className="w-full bg-card">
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
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">截止时间</Label>
                  <Input type="datetime-local" {...register('dueAt')} className="w-full bg-card" />
                </div>
              </div>

              <button
                type="button"
                aria-expanded={advancedOptionsOpen}
                aria-controls="quick-capture-advanced-options"
                onClick={() => setAdvancedOptionsOpen((open) => !open)}
                className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                更多设置
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform', advancedOptionsOpen && 'rotate-180')}
                />
              </button>

              {advancedOptionsOpen ? (
                <div id="quick-capture-advanced-options" className="space-y-3 border-t border-border/60 pt-3">
                  {dueAtVal ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                        <Checkbox
                          checked={reminderEnabled}
                          onCheckedChange={(v) => setReminderEnabled(Boolean(v))}
                        />
                        到点提醒
                      </label>
                      <Select
                        value={String(lead)}
                        onValueChange={(v) => setLead(Number(v))}
                        disabled={!reminderEnabled}
                      >
                        <SelectTrigger className="h-8 w-36 bg-card">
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
                  ) : (
                    <p className="text-xs text-muted-foreground">设置截止日后可开启提醒</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                    <Label className="text-xs text-muted-foreground">重复</Label>
                    <Select value={recurrence} onValueChange={setRecurrence}>
                      <SelectTrigger className="h-8 w-36 bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">不重复</SelectItem>
                        <SelectItem value="daily">每天</SelectItem>
                        <SelectItem value="weekly">每周</SelectItem>
                        <SelectItem value="monthly">每月</SelectItem>
                      </SelectContent>
                    </Select>
                    <span className="text-xs text-muted-foreground">完成后自动生成下一次</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 4. 归类：标签 + 分类（顺序与编辑表单一致） */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">标签（可选）</Label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <TagBadge
                    key={t.id}
                    tag={t}
                    active={selectedTags.includes(t.id)}
                    onClick={() => toggleTag(t.id)}
                  />
                ))}
                {tags.length === 0 ? (
                  <span className="text-xs text-muted-foreground">暂无标签，可在「标签」页添加</span>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">分类（可选）</Label>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((c) => (
                  <CategoryBadge
                    key={c.id}
                    category={c}
                    active={selectedCats.includes(c.id)}
                    onClick={() => toggleCategory(c.id)}
                  />
                ))}
                {categories.length === 0 ? (
                  <span className="text-xs text-muted-foreground">暂无分类</span>
                ) : null}
              </div>
            </div>
          </div>

        </form>
      </DialogContent>
    </Dialog>
  )
}
