import type { AgentResult, BeautifyResult } from '@/types/electron'
import { createId } from '@/lib/utils/id'
import type { IpcError } from './index'

const IPC_ERROR_PREFIX = `Error invoking remote method 'ai:beautify': `

export interface BeautifyStream {
  /** 本次请求唯一标识（由渲染层生成，主进程据此关联 chunk 与取消） */
  requestId: string
  /** 注册逐字 token 回调 */
  onChunk: (cb: (delta: string) => void) => void
  /** 流式完成（或取消）的最终结果；失败时 reject { code, message } */
  done: Promise<BeautifyResult>
  /** 中止进行中的请求 */
  cancel: () => void
}

/**
 * 启动一次 AI 内容美化流式：渲染层生成 requestId，订阅 chunk 通知并按 requestId 过滤，
 * 调用主进程 ai:beautify（主进程注入凭据转发 sidecar）。错误归一化为 { code, message }。
 */
export function beautifyStream(content: string): BeautifyStream {
  const requestId = createId('ai')
  const chunkCbs = new Set<(delta: string) => void>()

  const off = window.ipc.onBeautifyChunk((e) => {
    if (e.requestId !== requestId) return
    for (const cb of chunkCbs) cb(e.delta)
  })

  const done = window.ipc
    .beautify(requestId, content)
    .then((result) => {
      off()
      return result
    })
    .catch((e: unknown) => {
      off()
      const raw = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
      const message = raw.startsWith(IPC_ERROR_PREFIX) ? raw.slice(IPC_ERROR_PREFIX.length) : raw
      const err: IpcError = { code: 'ipc_error', message: message || '美化失败' }
      throw err
    })

  const cancel = () => {
    void window.ipc.beautifyCancel(requestId)
  }

  return { requestId, onChunk: (cb) => chunkCbs.add(cb), done, cancel }
}

const AGENT_ERROR_PREFIX = `Error invoking remote method 'ai:agent': `

export interface AgentStreamEvent {
  event:
    | 'session_created'
    | 'thinking_started'
    | 'reasoning_delta'
    | 'message_delta'
    | 'tool_call'
    | 'tool_result'
    | 'completed'
    | 'error'
  sessionId?: string
  componentId?: string
  componentType?: string
  content?: string
  components?: { componentId: string; componentType: string; content: string }[]
  callId?: string
  name?: string
  args?: unknown
  result?: unknown
  code?: string
  message?: string
}

export interface AgentStream {
  requestId: string
  onEvent: (cb: (e: AgentStreamEvent) => void) => void
  onApproval: (cb: (a: { approvalId: string; tool: string; summary: string }) => void) => void
  done: Promise<AgentResult>
  cancel: () => void
}

/**
 * 启动一轮智匣对话：渲染层生成 requestId，订阅 ai:agent:event 与 ai:agent:approval 并按 requestId 过滤，
 * 调用主进程 ai:agent（注入凭据转发 sidecar）。错误归一化为 { code, message }。
 */
export function agentStream(sessionId: string, message: string): AgentStream {
  const requestId = createId('agent')
  const cbs = new Set<(e: AgentStreamEvent) => void>()
  const approvalCbs = new Set<(a: { approvalId: string; tool: string; summary: string }) => void>()

  const off = window.ipc.onAgentEvent((e) => {
    if (e.requestId !== requestId) return
    const { event, sessionId, componentId, componentType, content, components, callId, name, args, result, code, message } = e
    for (const cb of cbs) cb({ event, sessionId, componentId, componentType, content, components, callId, name, args, result, code, message })
  })
  const offApproval = window.ipc.onAgentApproval((a) => {
    if (a.requestId !== requestId) return
    for (const cb of approvalCbs) cb({ approvalId: a.approvalId, tool: a.tool, summary: a.summary })
  })

  const done = window.ipc
    .agent(requestId, sessionId, message)
    .then((result) => {
      off()
      offApproval()
      return result
    })
    .catch((e: unknown) => {
      off()
      offApproval()
      const raw = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
      const message = raw.startsWith(AGENT_ERROR_PREFIX) ? raw.slice(AGENT_ERROR_PREFIX.length) : raw
      const err: IpcError = { code: 'ipc_error', message: message || '对话失败' }
      throw err
    })

  const cancel = () => {
    void window.ipc.agentCancel(requestId)
  }

  return {
    requestId,
    onEvent: (cb) => cbs.add(cb),
    onApproval: (cb) => approvalCbs.add(cb),
    done,
    cancel
  }
}
