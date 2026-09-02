import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Inbox as InboxIcon, AlertCircle, CheckSquare, X } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ItemCard } from '@/components/business/ItemCard'
import { InboxFilterBar, type InboxTab } from '@/components/business/InboxFilterBar'
import { useInfiniteItems, useBatchItems } from '@/lib/query/items'
import { useTags } from '@/lib/query/taxonomy'
import { useUiStore } from '@/stores/uiStore'
import { toast } from '@/stores/toastStore'
import { groupByDay } from '@/lib/utils/date'
import { QUADRANT_ORDER, QUADRANTS } from '@/lib/quadrant'
import type { ItemQuery, Quadrant } from '@/types'

const TAB_QUERY: Record<InboxTab, Pick<ItemQuery, 'kind' | 'done' | 'archived'>> = {
  all: { kind: 'all', done: 'all', archived: false },
  note: { kind: 'note', done: 'all', archived: false },
  todo: { kind: 'todo', done: 'all', archived: false },
  done: { kind: 'all', done: 'done', archived: false },
  archived: { kind: 'all', done: 'all', archived: true }
}

export function InboxPage() {
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<InboxTab>('all')
  const [keyword, setKeyword] = useState('')
  const [debounced, setDebounced] = useState('')
  const [tagId, setTagId] = useState(searchParams.get('tagId') || 'all')
  const [categoryId, setCategoryId] = useState('all')
  const [batchQuadrant, setBatchQuadrant] = useState<Quadrant>('q2')
  const [batchTagId, setBatchTagId] = useState('')

  const openCapture = useUiStore((s) => s.openCapture)
  const selectionMode = useUiStore((s) => s.selectionMode)
  const selectedIds = useUiStore((s) => s.selectedIds)
  const setSelectionMode = useUiStore((s) => s.setSelectionMode)
  const clearSelection = useUiStore((s) => s.clearSelection)
  const selectAll = useUiStore((s) => s.selectAll)
  const batch = useBatchItems()
  const { data: tags = [] } = useTags()

  useEffect(() => {
    const t = searchParams.get('tagId')
    if (t) setTagId(t)
  }, [searchParams])

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(keyword), 220)
    return () => clearTimeout(handle)
  }, [keyword])

  const query: ItemQuery = {
    quadrant: 'all',
    ...TAB_QUERY[tab],
    keyword: debounced,
    tagId,
    categoryId
  }
  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useInfiniteItems(query)
  const items = data?.pages.flatMap((p) => p.items) ?? []
  const total = data?.pages[0]?.total ?? 0
  const groups = groupByDay(items)

  const runBatch = (action: string, extra?: { quadrant?: string; tagIds?: string[] }) => {
    if (selectedIds.length === 0) {
      toast.error('请先选择事项')
      return
    }
    batch.mutate(
      { ids: selectedIds, action, ...extra },
      {
        onSuccess: () => {
          toast.success(`已处理 ${selectedIds.length} 项`)
          clearSelection()
        },
        onError: () => toast.error('批量操作失败')
      }
    )
  }

  return (
    <PageContainer className="mx-auto max-w-5xl">
      <PageHeader
        title="收件箱"
        description="随手记录的想法与待办，按时间倒序排列。"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                selectionMode ? clearSelection() : setSelectionMode(true)
              }
            >
              <CheckSquare className="h-4 w-4" />
              {selectionMode ? '取消多选' : '多选'}
            </Button>
            <Button onClick={openCapture}>
              <Plus className="h-4 w-4" /> 快速记录
            </Button>
          </div>
        }
      />

      <InboxFilterBar
        tab={tab}
        onTabChange={setTab}
        keyword={keyword}
        onKeywordChange={setKeyword}
        tagId={tagId}
        onTagIdChange={setTagId}
        categoryId={categoryId}
        onCategoryIdChange={setCategoryId}
      />

      {selectionMode ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2">
          <span className="text-sm text-muted-foreground">已选 {selectedIds.length}</span>
          <Button size="sm" variant="outline" onClick={() => selectAll(items.map((i) => i.id))}>
            全选当前
          </Button>
          <Button size="sm" variant="outline" onClick={() => runBatch('archive')}>
            归档
          </Button>
          <Button size="sm" variant="outline" onClick={() => runBatch('unarchive')}>
            恢复
          </Button>
          <div className="flex items-center gap-1">
            <Select value={batchQuadrant} onValueChange={(v) => setBatchQuadrant(v as Quadrant)}>
              <SelectTrigger className="h-8 w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QUADRANT_ORDER.map((q) => (
                  <SelectItem key={q} value={q}>
                    {QUADRANTS[q].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              onClick={() => runBatch('setQuadrant', { quadrant: batchQuadrant })}
            >
              改象限
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Select value={batchTagId || 'none'} onValueChange={(v) => setBatchTagId(v === 'none' ? '' : v)}>
              <SelectTrigger className="h-8 w-32">
                <SelectValue placeholder="标签" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">选择标签</SelectItem>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={!batchTagId}
              onClick={() => runBatch('addTags', { tagIds: [batchTagId] })}
            >
              打标
            </Button>
          </div>
          <Button size="sm" variant="ghost" onClick={clearSelection}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Empty
          icon={<AlertCircle className="h-6 w-6" />}
          title="加载失败"
          description="无法读取事项列表，请重试。"
          action={
            <Button variant="outline" onClick={() => refetch()}>
              重试
            </Button>
          }
        />
      ) : groups.length === 0 ? (
        <Empty
          icon={<InboxIcon className="h-6 w-6" />}
          title="没有匹配的事项"
          description="试试换个筛选条件，或随手记一条。"
          action={
            <Button onClick={openCapture}>
              <Plus className="h-4 w-4" /> 快速记录
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.label} className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {group.items.length} 项
                </span>
              </div>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <ItemCard key={item.id} item={item} />
                ))}
              </div>
            </section>
          ))}
          {hasNextPage ? (
            <div className="flex flex-col items-center gap-1 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? '加载中…' : '加载更多'}
              </Button>
              <span className="text-xs text-muted-foreground">
                已加载 {items.length} / 共 {total} 项
              </span>
            </div>
          ) : null}
        </div>
      )}
    </PageContainer>
  )
}
