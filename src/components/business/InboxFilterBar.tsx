import { useState, type ReactNode } from 'react'
import { Folder, RotateCcw, Search, Tag, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useItemTaxonomy } from './ItemTaxonomyProvider'
import type { Category, Tag as ItemTag } from '@/types'

const TABS = [
  ['all', '全部'], ['note', '记录'], ['todo', '待办'], ['done', '已完成'], ['archived', '已归档']
] as const

export type InboxTab = typeof TABS[number][0]

interface Props {
  tab: InboxTab
  onTabChange: (tab: InboxTab) => void
  keyword: string
  onKeywordChange: (v: string) => void
  tagId: string
  onTagIdChange: (id: string) => void
  categoryId: string
  onCategoryIdChange: (id: string) => void
  onClear: () => void
  total?: number
}

export function InboxFilterBar({
  tab, onTabChange, keyword, onKeywordChange, tagId, onTagIdChange,
  categoryId, onCategoryIdChange, onClear, total
}: Props) {
  const { tags, categories } = useItemTaxonomy()
  const hasFilters = tagId !== 'all' || categoryId !== 'all' || Boolean(keyword)

  return (
    <section aria-label="收件箱筛选" className="rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border px-3">
        <Tabs value={tab} onValueChange={(v) => onTabChange(v as InboxTab)}>
          <TabsList aria-label="事项状态" className="flex flex-wrap gap-1 rounded-none bg-transparent p-0">
            {TABS.map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="h-10 rounded-none border-b-2 border-transparent px-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <span aria-live="polite" className="text-xs tabular-nums text-muted-foreground">
          {total !== undefined && `共 ${total} 项`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-40 flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="搜索事项内容"
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
            placeholder="搜索事项内容…"
            className="pl-9 pr-9"
          />
          {keyword && (
            <Button
              type="button" variant="ghost" size="icon-sm"
              aria-label="清除搜索" title="清除搜索"
              className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
              onClick={() => onKeywordChange('')}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <TaxonomyFilter label="标签" options={tags} value={tagId} onChange={onTagIdChange} icon={<Tag className="h-4 w-4" />} />
        <TaxonomyFilter label="分类" options={categories} value={categoryId} onChange={onCategoryIdChange} icon={<Folder className="h-4 w-4" />} />
        <Button
          type="button" variant="ghost" size="icon" disabled={!hasFilters}
          onClick={onClear} aria-label="清除筛选" title="清除筛选"
          className="text-muted-foreground"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
      </div>
    </section>
  )
}

function TaxonomyFilter({ label, options, value, onChange, icon }: {
  label: string
  options: ReadonlyMap<string, ItemTag | Category>
  value: string
  onChange: (value: string) => void
  icon: ReactNode
}) {
  // Radix 会在关闭时挂载选项以支持键盘检索，首次聚焦时再准备长列表。
  const [used, setUsed] = useState(false)
  const allLabel = `全部${label}`
  return (
    <Select value={value} onValueChange={onChange} onOpenChange={(open) => { if (open) setUsed(true) }}>
      <SelectTrigger
        aria-label={`按${label}筛选`}
        onFocus={() => setUsed(true)}
        className="w-36 [&>span]:min-w-0 [&>span]:flex-1 [&>span]:text-left [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
      >
        {icon}
        <SelectValue>{value === 'all' ? allLabel : options.get(value)?.name ?? `选择${label}`}</SelectValue>
      </SelectTrigger>
      {used && (
        <SelectContent className="max-w-xs">
          <SelectItem value="all">{allLabel}</SelectItem>
          {Array.from(options.values(), (option) => (
            <SelectItem key={option.id} value={option.id} textValue={option.name}>
              {'icon' in option
                ? <span className="mr-1.5" aria-hidden>{option.icon}</span>
                : <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: option.color }} />}
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      )}
    </Select>
  )
}
