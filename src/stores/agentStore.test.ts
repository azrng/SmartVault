import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useAgentStore } from './agentStore'
import { createId } from '@/lib/utils/id'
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
let approvalCb:
  | ((a: { requestId: string; approvalId: string; tool: string; summary: string }) => void)
  | null = null
let resolveAgent!: (r: AgentResult) => void
let resolveAgents: Array<(r: AgentResult) => void> = []

function mockIpc(): IpcMock {
  eventCb = null
  approvalCb = null
  const ipc: IpcMock = {
    agent: vi.fn(
      () =>
        new Promise<AgentResult>((res) => {
          resolveAgent = res
          resolveAgents.push(res)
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

/** 等微任务/宏任务排空，让 stream.done 的 then 跑完 */
function flush(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0))
}

beforeEach(() => {
  mockIpc()
  resolveAgents = []
  useAgentStore.setState({
    messages: [],
    sessionId: createId('agent'),
    isStreaming: false,
    pendingApproval: null
  })
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('agentStore', () => {
  it('send 流式累积文本与工具轨迹', async () => {
    useAgentStore.getState().send('加待办 喝水')
    expect(useAgentStore.getState().messages).toHaveLength(2)
    expect(useAgentStore.getState().isStreaming).toBe(true)

    const requestId = currentIpc().agent.mock.calls[0][0] as string
    eventCb?.({ requestId, event: 'tool_call', name: 'CreateItem', callId: 'c1' })
    expect(useAgentStore.getState().messages[1].tools?.[0].name).toBe('CreateItem')

    eventCb?.({ requestId, event: 'message_delta', content: '已' })
    eventCb?.({ requestId, event: 'message_delta', content: '创建' })
    expect(useAgentStore.getState().messages[1].text).toBe('已创建')

    eventCb?.({ requestId, event: 'tool_result', callId: 'c1', result: 'ok' })
    expect(useAgentStore.getState().messages[1].tools?.[0].done).toBe(true)

    resolveAgent({ text: '已创建', sessionId: useAgentStore.getState().sessionId })
    await flush()
    expect(useAgentStore.getState().isStreaming).toBe(false)
  })

  it('cancel 调用 agentCancel', async () => {
    useAgentStore.getState().send('hi')
    const requestId = currentIpc().agent.mock.calls[0][0] as string
    useAgentStore.getState().cancel()
    expect(currentIpc().agentCancel).toHaveBeenCalledWith(requestId)
    expect(useAgentStore.getState().isStreaming).toBe(false)
  })

  it('取消旧请求后，其完成回调不会清空新请求的流状态', async () => {
    useAgentStore.getState().send('第一条')
    const resolveOld = resolveAgents[0]
    useAgentStore.getState().cancel()

    useAgentStore.getState().send('第二条')
    expect(useAgentStore.getState().isStreaming).toBe(true)
    expect(currentIpc().agent).toHaveBeenCalledTimes(2)

    resolveOld({ text: '', sessionId: useAgentStore.getState().sessionId })
    await flush()
    expect(useAgentStore.getState().isStreaming).toBe(true)

    resolveAgent({ text: '第二条完成', sessionId: useAgentStore.getState().sessionId })
    await flush()
    expect(useAgentStore.getState().isStreaming).toBe(false)
  })

  it('newConversation 重置服务端会话并清空消息', async () => {
    useAgentStore.getState().send('hi')
    const oldSession = useAgentStore.getState().sessionId
    resolveAgent({ text: 'ok', sessionId: oldSession })
    await flush()

    useAgentStore.getState().newConversation()
    expect(currentIpc().agentReset).toHaveBeenCalledWith(oldSession)
    expect(useAgentStore.getState().messages).toHaveLength(0)
    expect(useAgentStore.getState().sessionId).not.toBe(oldSession)
  })

  it('写工具审批：收到请求后允许则调用 agentApprove', async () => {
    useAgentStore.getState().send('加待办 喝水')
    const requestId = currentIpc().agent.mock.calls[0][0] as string
    approvalCb?.({ requestId, approvalId: 'a1', tool: '创建事项', summary: '创建待办「喝水」' })
    expect(useAgentStore.getState().pendingApproval?.approvalId).toBe('a1')

    useAgentStore.getState().respondApproval(true)
    expect(currentIpc().agentApprove).toHaveBeenCalledWith(requestId, 'a1', true)
    expect(useAgentStore.getState().pendingApproval).toBeNull()
  })
})
