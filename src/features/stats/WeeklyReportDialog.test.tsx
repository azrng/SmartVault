import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { WeeklyReportDialog } from './WeeklyReportDialog'

describe('WeeklyReportDialog', () => {
  it('按 Markdown 渲染标题和任务清单，不为任务清单显示圆点', () => {
    render(
      <WeeklyReportDialog
        open
        report={'# 智匣周报\n\n## 本周完成\n\n- [x] 完成周报\n- [ ] 整理计划'}
        onOpenChange={vi.fn()}
        onCopy={vi.fn()}
        onDownload={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '智匣周报' })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.getByRole('checkbox', { checked: true })).toBeChecked()
    expect(screen.getByText('完成周报').closest('ul')).toHaveClass('list-none')
  })
})
