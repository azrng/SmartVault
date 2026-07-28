import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTags, useCategories } from '@/lib/query/taxonomy'
import { cn } from '@/lib/utils/cn'

export type InboxTab = 'all' | 'note' | 'todo' | 'done' | 'archived'

interface Props {
  tab: InboxTab
  onTabChange: (tab: InboxTab) => void
  keyword: string
  onKeywordChange: (v: string) => void
  tagId: string
  onTagIdChange: (id: string) => void
  categoryId: string
  onCategoryIdChange: (id: string) => void
}

export function InboxFilterBar({
  tab,
  onTabChange,
  keyword,
  onKeywordChange,
  tagId,
  onTagIdChange,
  categoryId,
  onCategoryIdChange
}: Props) {
  const { data: tags = [] } = useTags()
  const { data: categories = [] } = useCategories()
  const hasExtra = tagId !== 'all' || categoryId !== 'all' || keyword.trim().length > 0

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card/60 p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={tab} onValueChange={(v) => onTabChange(v as InboxTab)}>
          <TabsList>
            <TabsTrigger value="all">全部</TabsTrigger>
            <TabsTrigger value="note">记录</TabsTrigger>
            <TabsTrigger value="todo">待办</TabsTrigger>
            <TabsTrigger value="done">已完成</TabsTrigger>
            <TabsTrigger value="archived">已归档</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
            placeholder="搜索内容…"
            className="pl-8 pr-8"
          />
          {keyword ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              onClick={() => onKeywordChange('')}
              title="清除搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            标签
          </span>
          <FilterChip active={tagId === 'all'} onClick={() => onTagIdChange('all')}>
            全部
          </FilterChip>
          {tags.map((t) => (
            <FilterChip key={t.id} active={tagId === t.id} onClick={() => onTagIdChange(t.id)}>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
              {t.name}
            </FilterChip>
          ))}
          {tags.length === 0 ? (
            <span className="text-xs text-muted-foreground">暂无标签</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            分类
          </span>
          <FilterChip active={categoryId === 'all'} onClick={() => onCategoryIdChange('all')}>
            全部
          </FilterChip>
          {categories.map((c) => (
            <FilterChip
              key={c.id}
              active={categoryId === c.id}
              onClick={() => onCategoryIdChange(c.id)}
            >
              <span className="mr-1">{c.icon}</span>
              {c.name}
            </FilterChip>
          ))}
          {categories.length === 0 ? (
            <span className="text-xs text-muted-foreground">暂无分类</span>
          ) : null}
        </div>
      </div>

      {hasExtra ? (
        <div className="flex justify-end">
          <button
            type="button"
            className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => {
              onKeywordChange('')
              onTagIdChange('all')
              onCategoryIdChange('all')
            }}
          >
            清除筛选
          </button>
        </div>
      ) : null}
    </div>
  )
}

function FilterChip({
  active,
  onClick,
  children
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        active
          ? 'border-primary/40 bg-primary/10 text-foreground'
          : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}
