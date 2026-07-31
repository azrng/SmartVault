import type { Item } from '@/types'
import { formatDateTime } from '@/lib/utils/date'

/** 生成近 7 天周报 Markdown 文本 */
export function buildWeeklyReport(items: Item[]): string {
  const now = new Date()
  const weekAgo = new Date(now)
  weekAgo.setDate(weekAgo.getDate() - 7)

  const completed = items.filter((i) => {
    if (!i.doneAt || i.kind !== 'todo') return false
    const d = new Date(i.doneAt)
    return d >= weekAgo && d <= now
  })
  const open = items.filter((i) => i.kind === 'todo' && !i.doneAt && !i.archivedAt)

  const lines = [
    `# 智匣周报`,
    ``,
    `生成时间：${formatDateTime(now.toISOString())}`,
    `统计区间：近 7 天`
  ]

  lines.push(``, `## 本周完成`, ``)
  if (completed.length === 0) {
    lines.push(`（暂无）`)
  } else {
    for (const c of completed.slice(0, 30)) {
      lines.push(`- [x] ${c.content.replace(/\n/g, ' ')}`)
    }
  }

  lines.push(``, `## 仍待推进（未完成待办 Top 15）`, ``)
  const topOpen = open.slice(0, 15)
  if (topOpen.length === 0) {
    lines.push(`（暂无）`)
  } else {
    for (const o of topOpen) {
      lines.push(`- [ ] ${o.content.replace(/\n/g, ' ')}`)
    }
  }

  lines.push(``, `---`, `由智匣（SmartVault）自动生成`, ``)
  return lines.join('\n')
}
