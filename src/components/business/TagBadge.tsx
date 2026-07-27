import type { Tag } from '@/types'
import { cn } from '@/lib/utils/cn'

/**
 * 标签徽标。标签颜色是用户自定义数据（非设计 token），
 * 故动态颜色通过 inline style 注入，是规则允许的例外。
 */
export function TagBadge({
  tag,
  onClick,
  active = false,
  className
}: {
  tag: Tag
  onClick?: () => void
  active?: boolean
  className?: string
}) {
  return (
    <span
      onClick={onClick}
      title={tag.name}
      style={{ backgroundColor: `${tag.color}1f`, color: tag.color }}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        onClick && 'cursor-pointer transition-opacity hover:opacity-80',
        active && 'ring-2 ring-offset-1',
        className
      )}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
      <span className="truncate">{tag.name}</span>
    </span>
  )
}
