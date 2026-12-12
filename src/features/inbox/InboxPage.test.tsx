import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { ItemTaxonomyProvider } from '@/components/business/ItemTaxonomyProvider'
import { IPC_METHODS } from '@/lib/ipc/generated-contract'
import { InboxPage } from './InboxPage'

afterEach(() => vi.unstubAllGlobals())

it('标签链接加载失败可重试，并可从空筛选结果回到空收件箱', async () => {
  let fail!: (error: Error) => void
  const pending = new Promise<never>((_, reject) => { fail = reject })
  const list = vi.fn()
    .mockReturnValueOnce(pending)
    .mockResolvedValue({ items: [], offset: 0, limit: 50, total: 0, hasMore: false })
  vi.stubGlobal('ipc', {
    invoke: (method: string, query: unknown) =>
      method === IPC_METHODS.item.list ? list(query) : Promise.resolve([])
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/inbox?tagId=review']}>
        <ItemTaxonomyProvider><InboxPage /></ItemTaxonomyProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
  expect(screen.getByRole('status', { name: '正在加载事项' })).toBeInTheDocument()
  await act(async () => { fail(new Error('读取失败')) })
  fireEvent.click(await screen.findByRole('button', { name: '重试' }))
  expect(await screen.findByText('没有匹配的事项')).toBeInTheDocument()
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ tagId: 'review' }))
  fireEvent.click(screen.getByRole('button', { name: '查看全部事项' }))
  expect(await screen.findByText('收件箱还是空的')).toBeInTheDocument()
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ tagId: 'all' }))
})
