import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IPC_METHODS } from '@/lib/ipc/generated-contract'
import type { Item } from '@/types'
import { ItemEditDialog } from './ItemEditDialog'

const item: Item = {
  id: 'review', content: '复核迭代清单', kind: 'todo', quadrant: 'q2', progress: 25,
  createdAt: '2026-09-02T01:00:00Z', updatedAt: '2026-09-02T01:00:00Z',
  dueAt: null, doneAt: null, archivedAt: null, tagIds: [], categoryIds: []
}

afterEach(() => vi.unstubAllGlobals())

describe('事项编辑会话', () => {
  it('关闭时不订阅标签分类，同一事项重新获取后保留草稿直到下次打开', async () => {
    const invoke = vi.fn().mockResolvedValue([])
    vi.stubGlobal('ipc', { invoke })
    const client = new QueryClient()
    const form = (open: boolean, data: Item) => (
      <QueryClientProvider client={client}>
        <ItemEditDialog open={open} item={data} onOpenChange={vi.fn()} />
      </QueryClientProvider>
    )
    const { rerender } = render(form(false, item))
    expect(invoke).not.toHaveBeenCalled()
    rerender(form(true, item))
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '正在编辑' } })
    const updated = { ...item, content: '其他窗口已更新' }
    rerender(form(true, updated))
    expect(screen.getByRole('textbox')).toHaveValue('正在编辑')
    rerender(form(false, updated))
    expect(client.getQueryCache().getAll().every(query => query.getObserversCount() === 0)).toBe(true)
    rerender(form(true, updated))
    expect(screen.getByRole('textbox')).toHaveValue(updated.content)
  })

  it('保存中关闭并重新打开表单，已提交的进度仍会写入，新的编辑会话保持打开', async () => {
    let finishUpdate!: (result: Item) => void
    const pending = new Promise<Item>(resolve => { finishUpdate = resolve })
    const invoke = vi.fn(async (method: string) => {
      if (method === IPC_METHODS.item.update) return pending
      if (method === IPC_METHODS.item.setProgress) return { ...item, progress: 75 }
      return []
    })
    vi.stubGlobal('ipc', { invoke })
    const client = new QueryClient()
    const onOpenChange = vi.fn()
    const form = (open: boolean) => (
      <QueryClientProvider client={client}>
        <ItemEditDialog open={open} item={item} onOpenChange={onOpenChange} />
      </QueryClientProvider>
    )
    const { rerender } = render(form(true))
    fireEvent.click(screen.getByRole('button', { name: '75%' }))
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(invoke).toHaveBeenCalledWith(IPC_METHODS.item.update, expect.objectContaining({ id: item.id })))
    rerender(form(false))
    rerender(form(true))
    await act(async () => { finishUpdate(item) })
    await waitFor(() => expect(invoke).toHaveBeenCalledWith(IPC_METHODS.item.setProgress, { id: item.id, progress: 75 }))
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: '编辑事项' })).toBeInTheDocument()
  })
})
