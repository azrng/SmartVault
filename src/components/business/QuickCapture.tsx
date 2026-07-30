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
import { REMIND_LEADS, computeRemindAt, datetimeLocalToIso } from '@/lib/utils/date'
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
import { Sparkles, Square, Undo2 } from 'lucide-react'
import { useAppConfig } from '@/lib/query/config'
import { useBeautify } from '@/hooks/useBeautify'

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
    getValues,
    formState: { errors, isSubmitting }
  } = useForm<CaptureItemInput>({
    resolver: zodResolver(captureItemSchema),
    defaultValues: DEFAULT_VALUES
  })

  const kind = watch('kind')
  const dueAtVal = watch('dueAt') ?? ''
  const selectedTags = watch('tagIds') ?? []
  const contentVal = watch('content') ?? ''
  const { data: appConfig } = useAppConfig()
  const aiConfigured = Boolean(
    appConfig?.ai?.baseUrl && appConfig?.ai?.model && appConfig?.ai?.hasApiKey
  )
  const beautify = useBeautify({
    applyText: (v) => setValue('content', v, { shouldDirty: true }),
    readText: () => getValues('content') ?? ''
  })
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

  const handleBeautify = () => {
    if (!aiConfigured) {
      toast.error('请先到设置页配置 AI')
      return
    }
    beautify.start()
  }

  const onSubmit = handleSubmit((values) => {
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
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) return
        // 流式期间关闭弹窗：中止请求并回退原文（需求「不替换内容」）
        if (beautify.isStreaming) beautify.stop(true)
        closeCapture()
      }}
    >
      <DialogContent
        title="快速记录"
        description="先写下念头，需要时再补待办选项。Ctrl+Enter 提交。"
        className="max-w-lg"
      >
        <form onSubmit={onSubmit} className="space-y-5">
          {/* 1. 内容：主焦点 */}
          <div className="space-y-1.5">
            <Textarea
              {...register('content', {
                onChange: () => {
                  // 流式期间用户手动编辑：保留用户输入并中止（需求「以最新手动输入为准」）
                  if (beautify.isStreaming) beautify.stop(false)
                }
              })}
              autoFocus
              placeholder="记点什么…"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  void onSubmit()
                }
              }}
              className="min-h-[120px] resize-none text-base leading-relaxed"
            />
            <div className="flex flex-wrap items-center gap-2">
              {beautify.isStreaming ? (
                <Button type="button" variant="outline" size="sm" onClick={() => beautify.stop(true)}>
                  <Square className="h-3.5 w-3.5" />
                  停止
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!aiConfigured || contentVal.trim() === '' || isSubmitting}
                  onClick={handleBeautify}
                  title={aiConfigured ? 'AI 美化' : '请先到设置页配置 AI'}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  美化
                </Button>
              )}
              {beautify.canUndo ? (
                <Button type="button" variant="ghost" size="sm" onClick={beautify.undo}>
                  <Undo2 className="h-3.5 w-3.5" />
                  撤销美化
                </Button>
              ) : null}
              {!aiConfigured ? (
                <span className="text-xs text-muted-foreground">未配置 AI，可到设置页配置后使用</span>
              ) : null}
            </div>
            {errors.content ? (
              <p className="text-xs text-danger">{errors.content.message}</p>
            ) : null}
          </div>

          {/* 2. 类型切换：单独一行 */}
          <Controller
            control={control}
            name="kind"
            render={({ field }) => (
              <div className="inline-flex w-full rounded-md bg-muted p-1 sm:w-auto">
                {(['note', 'todo'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => field.onChange(k)}
                    className={cn(
                      'flex-1 rounded px-4 py-1.5 text-sm font-medium transition-colors sm:flex-none',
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

          {/* 3. 待办选项：网格对齐，仅 kind=todo 时出现 */}
          {kind === 'todo' ? (
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs font-medium text-muted-foreground">待办选项</p>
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

              {dueAtVal ? (
                <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-3">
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
            </div>
          ) : null}

          {/* 4. 归类：分类 + 标签同一区块 */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">分类（可选）</Label>
              <Controller
                control={control}
                name="categoryId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(v) => field.onChange(v === 'none' ? '' : v)}
                  >
                    <SelectTrigger className="w-full">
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
                <Label className="text-xs text-muted-foreground">标签（可选）</Label>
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
                            : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
                        )}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: t.color }}
                        />
                        {t.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {/* 5. 底栏：偏好 + 操作 */}
          <DialogFooter className="mt-0 flex-col items-stretch gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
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
              <Button type="submit" disabled={isSubmitting || createItem.isPending}>
                {createItem.isPending ? '创建中…' : '创建'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
