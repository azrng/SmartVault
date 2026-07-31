import type { Item } from '@/types'
import { formatDateTime } from '@/lib/utils/date'
import { formatWeekRange, getWeekStart, isInWeek } from '@/lib/utils/weekPlan'

/** 转义事项正文，避免用户输入被当作周报 Markdown 语法。 */
function escapeMarkdownText(content: string): string {
  return content.replace(/\r?\n/g, ' ').replace(/([\\`*_[\]{}()#+\-.!|>])/g, '\\$1')
}

/** 生成当前本地自然周（周一至周日）的周报 Markdown 文本。 */
export function buildWeeklyReport(items: Item[], now = new Date()): string {
  const weekStart = getWeekStart(now)
  const completed = items
    .filter((i) => i.kind === 'todo' && isInWeek(i.doneAt, weekStart))
    .sort((a, b) => new Date(b.doneAt!).getTime() - new Date(a.doneAt!).getTime())
  const open = items.filter((i) => i.kind === 'todo' && !i.doneAt && !i.archivedAt)

  const lines = [
    `# 智匣周报`,
    ``,
    `生成时间：${formatDateTime(now.toISOString())}`,
    `统计区间：本周（${formatWeekRange(weekStart)}）`
  ]

  lines.push(``, `## 本周完成`, ``)
  if (completed.length === 0) {
    lines.push(`（暂无）`)
  } else {
    for (const c of completed.slice(0, 30)) {
      lines.push(`- [x] ${escapeMarkdownText(c.content)}`)
    }
  }

  lines.push(``, `## 仍待推进（未完成待办 Top 15）`, ``)
  const topOpen = open.slice(0, 15)
  if (topOpen.length === 0) {
    lines.push(`（暂无）`)
  } else {
    for (const o of topOpen) {
      lines.push(`- [ ] ${escapeMarkdownText(o.content)}`)
    }
  }

  lines.push(``, `---`, `由智匣（SmartVault）自动生成`, ``)
  return lines.join('\n')
}
