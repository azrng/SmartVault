import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTags, useCategories } from '@/lib/query/taxonomy'
import { REMIND_LEADS, computeRemindAt, datetimeLocalToIso, deriveLeadMinutes, isoToDatetimeLocal, isReminderUpcoming } from '@/lib/utils/date'
import { useUpdateItem, useMoveQuadrant, useSetProgress, isIpcError } from '@/lib/query/items'
import { toast } from '@/stores/toastStore'
import { TagBadge } from './TagBadge'
import { CategoryBadge } from './CategoryBadge'
import { QUADRANT_ORDER, QUADRANTS } from '@/lib/quadrant'
import { cn } from '@/lib/utils/cn'
import type { Item, Quadrant } from '@/types'
import { TodoProgressPicker } from './TodoProgressPicker'

const RECURRENCE_LABELS: Record<string, string> = {
  daily: '每天',
  weekly: '每周',
  monthly: '每月'
}

interface Props {
  item: Item
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ItemEditDialog({ item, open, onOpenChange }: Props) {
  const { data: tags = [] } = useTags()
  const { data: categories = [] } = useCategories()
  const update = useUpdateItem()
  const moveQuadrant = useMoveQuadrant()
  const setProgressMutation = useSetProgress()

  const [content, setContent] = useState(item.content)
  const [tagIds, setTagIds] = useState<string[]>(item.tagIds)
  const [categoryIds, setCategoryIds] = useState<string[]>(item.categoryIds)
  const [dueAt, setDueAt] = useState('')
  const [quadrant, setQuadrant] = useState<Quadrant>(item.quadrant ?? 'q2')
  const [reminderEnabled, setReminderEnabled] = useState(false)
  const [lead, setLead] = useState(0)
  const [recurrence, setRecurrence] = useState('none')
  const [progress, setProgress] = useState(item.progress ?? 0)
  const [createdAt, setCreatedAt] = useState('')
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false)

  // 仅在「打开」或「切换到不同事项」时以最新 item 播种；编辑期间后台重取（同 id 新引用）不覆盖未保存编辑
  const seedSessionRef = useRef<{ open: boolean; id: string } | null>(null)
  useEffect(() => {
    const shouldSeed =
      seedSessionRef.current?.open !== true || seedSessionRef.current?.id !== item.id
    if (open && shouldSeed) {
      setContent(item.content)
      setTagIds(item.tagIds)
      setCategoryIds(item.categoryIds)
      setDueAt(isoToDatetimeLocal(item.dueAt))
      setQuadrant(item.quadrant ?? 'q2')
      setReminderEnabled(Boolean(item.remindAt))
      setLead(deriveLeadMinutes(item.dueAt, item.remindAt))
      setRecurrence(item.recurrence && item.recurrence !== 'none' ? item.recurrence : 'none')
      setProgress(item.progress ?? 0)
      setCreatedAt(isoToDatetimeLocal(item.createdAt))
      setAdvancedOptionsOpen(Boolean(item.remindAt || (item.recurrence && item.recurrence !== 'none')))
    }
    seedSessionRef.current = { open, id: item.id }
  }, [open, item])

  const toggle = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

  const advancedOptionsSummary = [
    reminderEnabled
      ? `提醒：${REMIND_LEADS.find((option) => option.value === lead)?.label ?? '已开启'}`
      : null,
    recurrence !== 'none' ? `重复：${RECURRENCE_LABELS[recurrence] ?? recurrence}` : null
  ]
    .filter(Boolean)
    .join(' · ')

  const handleSave = () => {
    const trimmed = content.trim()
    if (!trimmed) {
      toast.error('内容不能为空')
      return
    }
    if (item.kind === 'todo' && reminderEnabled && dueAt && !isReminderUpcoming(dueAt, lead)) {
      toast.error('提醒时间已过', '请调晚截止时间或减小提前量')
      return
    }
    update.mutate(
      {
        id: item.id,
        patch: {
          content: trimmed,
          dueAt: datetimeLocalToIso(dueAt),
          remindAt:
            item.kind === 'todo' && reminderEnabled && dueAt
              ? computeRemindAt(dueAt, lead)
              : null,
          recurrence: item.kind === 'todo' ? recurrence : 'none',
          tagIds,
          categoryIds,
          createdAt: datetimeLocalToIso(createdAt)
        }
      },
      {
        onSuccess: () => {
          const finishSave = () => {
            if (item.kind === 'todo' && quadrant !== item.quadrant) {
              moveQuadrant.mutate({ id: item.id, quadrant })
            }
            toast.success('已保存')
            onOpenChange(false)
          }
          if (item.kind === 'todo' && !item.doneAt && progress !== (item.progress ?? 0)) {
            setProgressMutation.mutate(
              { id: item.id, progress },
              {
                onSuccess: finishSave,
                onError: (error: unknown) => {
                  toast.error('进度保存失败', isIpcError(error) ? error.message : undefined)
                }
              }
            )
            return
          }
          finishSave()
        },
        onError: (error: unknown) => {
          toast.error('保存失败', isIpcError(error) ? error.message : undefined)
        }
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="编辑事项"
        className="max-w-lg"
        footer={
          <DialogFooter className="mt-0">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button onClick={handleSave} disabled={update.isPending || setProgressMutation.isPending}>
              保存
            </Button>
          </DialogFooter>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>内容</Label>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="min-h-[96px] focus-visible:ring-0 focus-visible:border-ring"
            />
          </div>

          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
            <Label className="whitespace-nowrap text-xs text-muted-foreground">创建时间</Label>
            <Input
              type="datetime-local"
              value={createdAt}
              onChange={(e) => setCreatedAt(e.target.value)}
              className="min-w-0 w-full bg-card"
            />
          </div>

          {item.kind === 'todo' ? (
            <div className="space-y-3 border-y border-border/60 py-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">象限</Label>
                  <Select value={quadrant} onValueChange={(v) => setQuadrant(v as Quadrant)}>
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
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">截止时间</Label>
                  <Input
                    type="datetime-local"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="w-full bg-card"
                  />
                </div>
              </div>

              {!item.doneAt ? (
                <div className="space-y-1.5 border-t border-border/60 pt-3">
                  <Label className="text-xs text-muted-foreground">进度</Label>
                  <TodoProgressPicker value={progress} onChange={setProgress} />
                </div>
              ) : null}

              <button
                type="button"
                aria-expanded={advancedOptionsOpen}
                aria-controls="item-edit-advanced-options"
                onClick={() => setAdvancedOptionsOpen((open) => !open)}
                className="flex w-full items-center justify-between border-t border-border/60 pt-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>更多设置{advancedOptionsSummary ? ` · ${advancedOptionsSummary}` : ''}</span>
                <ChevronDown
                  className={cn('h-4 w-4 shrink-0 transition-transform', advancedOptionsOpen && 'rotate-180')}
                />
              </button>

              {advancedOptionsOpen ? (
                <div id="item-edit-advanced-options" className="space-y-3 border-t border-border/60 pt-3">
                  {dueAt ? (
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
                    <p className="text-xs text-muted-foreground">设置截止时间后可开启提醒</p>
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

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">标签（可选）</Label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <TagBadge
                  key={tag.id}
                  tag={tag}
                  active={tagIds.includes(tag.id)}
                  onClick={() => setTagIds((prev) => toggle(prev, tag.id))}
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
                  active={categoryIds.includes(c.id)}
                  onClick={() => setCategoryIds((prev) => toggle(prev, c.id))}
                />
              ))}
              {categories.length === 0 ? <span className="text-xs text-muted-foreground">暂无分类</span> : null}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
