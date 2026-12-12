import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TagBadge } from './TagBadge'

describe('TagBadge', () => {
  it('渲染标签名', () => {
    render(<TagBadge tag={{ id: 't1', name: '效率', color: '#2563eb', sortOrder: 0 }} />)
    expect(screen.getByText('效率')).toBeInTheDocument()
  })

  it('点击触发回调', () => {
    const onClick = vi.fn()
    render(<TagBadge tag={{ id: 't1', name: '运维', color: '#16a34a', sortOrder: 0 }} active onClick={onClick} />)
    const button = screen.getByRole('button', { name: '运维', pressed: true })
    expect(button).toHaveAttribute('type', 'button')
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })
})
