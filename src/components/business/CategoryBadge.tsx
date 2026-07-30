import type { Category } from '@/types'
import { cn } from '@/lib/utils/cn'

/**
 * 分类徽标（可点击选中）。分类颜色是用户自定义数据（非设计 token），
 * 故选中态的动态底色通过 inline style 注入，是规则允许的例外（同 TagBadge）。
 */
export function CategoryBadge({
  category,
  active = false,
  onClick,
  className
}: {
  category: Category
  active?: boolean
  onClick?: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        active ? 'border-transparent text-white' : 'border-border text-muted-foreground hover:bg-muted',
        className
      )}
      style={active ? { backgroundColor: category.color } : undefined}
    >
      <span>{category.icon}</span>
      <span>{category.name}</span>
    </button>
  )
}
