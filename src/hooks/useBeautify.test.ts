import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useBeautify } from './useBeautify'
import { toast } from '@/stores/toastStore'
import type { BeautifyResult } from '@/types/electron'

interface IpcMock {
  beautify: ReturnType<typeof vi.fn>
  beautifyCancel: ReturnType<typeof vi.fn>
  onBeautifyChunk: ReturnType<typeof vi.fn>
}

let chunkCb: ((e: { requestId: string; delta: string }) => void) | null = null
let resolveBeautify!: (r: BeautifyResult) => void
let rejectBeautify!: (e: unknown) => void

function mockIpc(): IpcMock {
  chunkCb = null
  const ipc: IpcMock = {
    beautify: vi.fn(
      () =>
        new Promise<BeautifyResult>((res, rej) => {
          resolveBeautify = res
          rejectBeautify = rej
        })
    ),
    beautifyCancel: vi.fn(),
    onBeautifyChunk: vi.fn((cb: (e: { requestId: string; delta: string }) => void) => {
      chunkCb = cb
      return () => {
        chunkCb = null
      }
    })
  }
  ;(window as unknown as { ipc: IpcMock }).ipc = ipc
  return ipc
}

function currentIpc(): IpcMock {
  return (window as unknown as { ipc: IpcMock }).ipc
}

beforeEach(() => {
  mockIpc()
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('useBeautify', () => {
  it('逐字累积并写回，完成后允许撤销', async () => {
    const applyText = vi.fn()
    const { result } = renderHook(() => useBeautify({ applyText, readText: () => '原文' }))

    await act(async () => {
      result.current.start()
    })
    expect(result.current.isStreaming).toBe(true)

    const requestId = currentIpc().beautify.mock.calls[0][0] as string
    await act(async () => {
      chunkCb?.({ requestId, delta: '清' })
    })
    await act(async () => {
      chunkCb?.({ requestId, delta: '晰' })
    })
    expect(applyText).toHaveBeenLastCalledWith('清晰')

    await act(async () => {
      resolveBeautify({ text: '清晰', cancelled: false })
    })
    expect(result.current.isStreaming).toBe(false)
    expect(result.current.canUndo).toBe(true)

    act(() => {
      result.current.undo()
    })
    expect(applyText).toHaveBeenLastCalledWith('原文')
  })

  it('失败时回退原文并 toast 具体原因', async () => {
    const applyText = vi.fn()
    const errorSpy = vi.spyOn(toast, 'error')
    const { result } = renderHook(() => useBeautify({ applyText, readText: () => '原文' }))

    await act(async () => {
      result.current.start()
    })
    await act(async () => {
      rejectBeautify(new Error('连接失败，请检查网络或 BaseUrl：timeout'))
    })
    expect(result.current.isStreaming).toBe(false)
    expect(applyText).toHaveBeenLastCalledWith('原文')
    expect(errorSpy).toHaveBeenCalledWith('美化失败', '连接失败，请检查网络或 BaseUrl：timeout')
  })

  it('停止时中止请求并回退原文，取消结果不再允许撤销', async () => {
    const applyText = vi.fn()
    const { result } = renderHook(() => useBeautify({ applyText, readText: () => '原文' }))

    await act(async () => {
      result.current.start()
    })
    const requestId = currentIpc().beautify.mock.calls[0][0] as string
    await act(async () => {
      chunkCb?.({ requestId, delta: '部分' })
    })

    act(() => {
      result.current.stop(true)
    })
    expect(currentIpc().beautifyCancel).toHaveBeenCalledWith(requestId)
    expect(applyText).toHaveBeenLastCalledWith('原文')
    expect(result.current.isStreaming).toBe(false)

    await act(async () => {
      resolveBeautify({ text: '', cancelled: true })
    })
    expect(result.current.canUndo).toBe(false)
  })
})
