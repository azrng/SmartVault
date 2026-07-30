import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAgent } from './useAgent'
import type { AgentEvent, AgentResult } from '@/types/electron'

interface IpcMock {
  agent: ReturnType<typeof vi.fn>
  agentCancel: ReturnType<typeof vi.fn>
  agentReset: ReturnType<typeof vi.fn>
  onAgentEvent: ReturnType<typeof vi.fn>
}

let eventCb: ((e: AgentEvent) => void) | null = null
let resolveAgent!: (r: AgentResult) => void

function mockIpc(): IpcMock {
  eventCb = null
  const ipc: IpcMock = {
    agent: vi.fn(
      () =>
        new Promise<AgentResult>((res) => {
          resolveAgent = res
        })
    ),
    agentCancel: vi.fn(),
    agentReset: vi.fn(),
    onAgentEvent: vi.fn((cb: (e: AgentEvent) => void) => {
      eventCb = cb
      return () => {
        eventCb = null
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

describe('useAgent', () => {
  it('发送消息后流式累积文本并记录工具调用', async () => {
    const { result } = renderHook(() => useAgent())

    await act(async () => {
      result.current.send('加个待办 喝水')
    })
    expect(result.current.messages).toHaveLength(2)
    expect(result.current.isStreaming).toBe(true)

    const requestId = currentIpc().agent.mock.calls[0][0] as string

    await act(async () => {
      eventCb?.({ requestId, type: 'tool', phase: 'call', name: 'CreateItem', callId: 'c1' })
    })
    expect(result.current.messages[1].tools?.[0].name).toBe('CreateItem')

    await act(async () => {
      eventCb?.({ requestId, type: 'chunk', delta: '已' })
      eventCb?.({ requestId, type: 'chunk', delta: '创建' })
    })
    expect(result.current.messages[1].text).toBe('已创建')

    await act(async () => {
      eventCb?.({ requestId, type: 'tool', phase: 'result', callId: 'c1', result: 'ok' })
    })
    expect(result.current.messages[1].tools?.[0].done).toBe(true)

    await act(async () => {
      resolveAgent({ text: '已创建', sessionId: result.current.sessionId })
    })
    expect(result.current.isStreaming).toBe(false)
  })

  it('取消调用 agentCancel', async () => {
    const { result } = renderHook(() => useAgent())
    await act(async () => {
      result.current.send('hi')
    })
    const requestId = currentIpc().agent.mock.calls[0][0] as string
    act(() => {
      result.current.cancel()
    })
    expect(currentIpc().agentCancel).toHaveBeenCalledWith(requestId)
    expect(result.current.isStreaming).toBe(false)
  })

  it('新建对话重置服务端会话并清空消息', async () => {
    const { result } = renderHook(() => useAgent())
    const oldSession = result.current.sessionId
    await act(async () => {
      result.current.send('hi')
    })
    await act(async () => {
      resolveAgent({ text: 'ok', sessionId: oldSession })
    })

    act(() => {
      result.current.newConversation()
    })
    expect(currentIpc().agentReset).toHaveBeenCalledWith(oldSession)
    expect(result.current.messages).toHaveLength(0)
    expect(result.current.sessionId).not.toBe(oldSession)
  })
})
