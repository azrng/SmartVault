import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CategoryBadge } from './CategoryBadge'

const category = {
  id: 'c1',
  name: '工作',
  color: '#2563eb',
  icon: '💼',
  description: '',
  sortOrder: 0
}

describe('CategoryBadge', () => {
  it('渲染分类名', () => {
    render(<CategoryBadge category={category} />)
    expect(screen.getByText('工作')).toBeInTheDocument()
  })

  it('点击触发回调', () => {
    const onClick = vi.fn()
    render(<CategoryBadge category={category} onClick={onClick} />)
    fireEvent.click(screen.getByText('工作'))
    expect(onClick).toHaveBeenCalledOnce()
  })
})
