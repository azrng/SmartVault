import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, AlertCircle, Layers } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { ItemCard } from '@/components/business/ItemCard'
import { TagBadge } from '@/components/business/TagBadge'
import { useCategoryDetail } from '@/lib/query/taxonomy'
import { cn } from '@/lib/utils/cn'

export function CategoryDetailPage() {
  const { id = '' } = useParams()
  const { data, isLoading, isError, refetch } = useCategoryDetail(id)
  const [tagFilter, setTagFilter] = useState('all')

  // 切换分类时重置标签筛选
  useEffect(() => {
    setTagFilter('all')
  }, [id])

  if (isLoading) {
    return (
      <PageContainer className="mx-auto max-w-3xl">
        <Skeleton className="h-8 w-48" />
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </PageContainer>
    )
  }

  if (isError || !data) {
    return (
      <PageContainer className="mx-auto max-w-3xl">
        <Empty
          icon={<AlertCircle className="h-6 w-6" />}
          title="无法加载分类"
          description="该分类可能已被删除，或读取失败。"
          action={
            <Button variant="outline" onClick={() => refetch()}>
              重试
            </Button>
          }
        />
      </PageContainer>
    )
  }

  const { category, items, tags } = data
  const visible = tagFilter === 'all' ? items : items.filter((i) => i.tagIds.includes(tagFilter))

  return (
    <PageContainer className="mx-auto max-w-3xl">
      <nav className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/categories" className="hover:text-foreground">
          分类
        </Link>
        <ChevronRight className="h-4 w-4" />
        <span className="text-foreground">{category.name}</span>
      </nav>

      <PageHeader
        title={`${category.icon} ${category.name}`}
        description={category.description || '该分类下的全部记录与待办，跨象限聚合。'}
        actions={
          <Button variant="outline" asChild>
            <Link to="/categories">返回</Link>
          </Button>
        }
      />

      {tags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTagFilter('all')}
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
              tagFilter === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground'
            )}
          >
            全部 {items.length}
          </button>
          {tags.map((tag) => (
            <TagBadge
              key={tag.id}
              tag={tag}
              active={tagFilter === tag.id}
              onClick={() => setTagFilter(tagFilter === tag.id ? 'all' : tag.id)}
            />
          ))}
        </div>
      ) : null}

      {visible.length === 0 ? (
        <Empty
          icon={<Layers className="h-6 w-6" />}
          title="该分类下还没有事项"
          description="去收件箱给事项归类，或调整标签筛选。"
        />
      ) : (
        <div className="space-y-2">
          {visible.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </PageContainer>
  )
}
