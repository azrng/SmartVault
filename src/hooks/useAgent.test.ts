import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAgent } from './useAgent'
import type { AgentEvent, AgentResult } from '@/types/electron'

interface IpcMock {
  agent: ReturnType<typeof vi.fn>
  agentCancel: ReturnType<typeof vi.fn>
  agentReset: ReturnType<typeof vi.fn>
  onAgentEvent: ReturnType<typeof vi.fn>
  onAgentApproval: ReturnType<typeof vi.fn>
  agentApprove: ReturnType<typeof vi.fn>
}

let eventCb: ((e: AgentEvent) => void) | null = null
let approvalCb: ((a: { requestId: string; approvalId: string; tool: string; summary: string }) => void) | null = null
let resolveAgent!: (r: AgentResult) => void

function mockIpc(): IpcMock {
  eventCb = null
  approvalCb = null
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
    }),
    onAgentApproval: vi.fn(
      (cb: (a: { requestId: string; approvalId: string; tool: string; summary: string }) => void) => {
        approvalCb = cb
        return () => {
          approvalCb = null
        }
      }
    ),
    agentApprove: vi.fn(() => Promise.resolve())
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
      eventCb?.({ requestId, event: 'tool_call', name: 'CreateItem', callId: 'c1' })
    })
    expect(result.current.messages[1].tools?.[0].name).toBe('CreateItem')

    await act(async () => {
      eventCb?.({ requestId, event: 'message_delta', content: '已' })
      eventCb?.({ requestId, event: 'message_delta', content: '创建' })
    })
    expect(result.current.messages[1].text).toBe('已创建')

    await act(async () => {
      eventCb?.({ requestId, event: 'tool_result', callId: 'c1', result: 'ok' })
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

  it('写工具审批：收到请求后用户允许则调用 agentApprove 并清空待审', async () => {
    const { result } = renderHook(() => useAgent())
    await act(async () => {
      result.current.send('加待办 喝水')
    })
    const requestId = currentIpc().agent.mock.calls[0][0] as string

    await act(async () => {
      approvalCb?.({ requestId, approvalId: 'a1', tool: '创建事项', summary: '创建待办「喝水」' })
    })
    expect(result.current.pendingApproval?.approvalId).toBe('a1')

    act(() => {
      result.current.respondApproval(true)
    })
    expect(currentIpc().agentApprove).toHaveBeenCalledWith(requestId, 'a1', true)
    expect(result.current.pendingApproval).toBeNull()
  })
})
