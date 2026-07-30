import { useCallback, useEffect, useRef, useState } from 'react'
import { agentStream, type AgentStream } from '@/lib/ipc/ai'
import { createId } from '@/lib/utils/id'
import { toast } from '@/stores/toastStore'

export interface ToolTrace {
  callId?: string
  name?: string
  args?: unknown
  result?: unknown
  done: boolean
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  /** 助手消息正文（message_delta 累积 / completed 覆盖）；用户消息即原文 */
  text: string
  /** 推理内容（reasoning_delta 累积；仅展示，不回写后端） */
  reasoning?: string
  /** 工具调用轨迹 */
  tools?: ToolTrace[]
  /** 终态：streaming | completed | error */
  status?: 'streaming' | 'completed' | 'error'
}

export interface PendingApproval {
  approvalId: string
  tool: string
  summary: string
}

export interface UseAgent {
  messages: ChatMessage[]
  sessionId: string
  isStreaming: boolean
  pendingApproval: PendingApproval | null
  send: (text: string) => void
  cancel: () => void
  newConversation: () => void
  respondApproval: (approved: boolean) => void
}

/**
 * 智匣 Agent 会话状态机（对齐流式组件规范）：按 componentId 聚合 message_delta/reasoning_delta，
 * completed 覆盖临时态，error 终止并保留已收增量。支持写工具审批、取消与新建对话。
 */
export function useAgent(): UseAgent {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [sessionId, setSessionId] = useState(() => createId('agent'))
  const [isStreaming, setIsStreaming] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null)

  const streamRef = useRef<AgentStream | null>(null)
  const sessionRef = useRef(sessionId)
  sessionRef.current = sessionId
  /** 本轮是否已收到 cancelled error 事件（用于 done.catch 区分取消与真实失败） */
  const cancelledRef = useRef(false)

  const cancel = useCallback(() => {
    const stream = streamRef.current
    if (!stream) return
    stream.cancel()
    streamRef.current = null
    setIsStreaming(false)
    setPendingApproval(null)
  }, [])

  const send = useCallback((text: string) => {
    const content = text.trim()
    if (!content || streamRef.current) return

    // 追加用户消息 + 助手占位（流式填充）
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: content },
      { role: 'assistant', text: '', reasoning: '', tools: [], status: 'streaming' }
    ])

    const stream = agentStream(sessionRef.current, content)
    streamRef.current = stream
    setIsStreaming(true)
    cancelledRef.current = false

    stream.onEvent((e) => {
      switch (e.event) {
        case 'message_delta':
          if (e.content) {
            setMessages((prev) => patchLast(prev, (m) => ({ ...m, text: m.text + e.content })))
          }
          break
        case 'reasoning_delta':
          if (e.content) {
            setMessages((prev) => patchLast(prev, (m) => ({ ...m, reasoning: (m.reasoning ?? '') + e.content })))
          }
          break
        case 'tool_call':
          setMessages((prev) =>
            patchLast(prev, (m) => ({
              ...m,
              tools: [...(m.tools ?? []), { callId: e.callId, name: e.name, args: e.args, done: false }]
            }))
          )
          break
        case 'tool_result':
          setMessages((prev) =>
            patchLast(prev, (m) => ({
              ...m,
              tools: (m.tools ?? []).map((t) => (t.callId && t.callId === e.callId ? { ...t, result: e.result, done: true } : t))
            }))
          )
          break
        case 'completed':
          // 以完整 content 覆盖临时态（规范：前端用 completed 覆盖流式临时状态）
          setMessages((prev) =>
            patchLast(prev, (m) => ({ ...m, text: e.content ?? m.text, status: 'completed' }))
          )
          break
        case 'error':
          if (e.code === 'cancelled') {
            cancelledRef.current = true
          }
          setMessages((prev) => patchLast(prev, (m) => ({ ...m, status: 'error' })))
          break
        // session_created / thinking_started：状态已由占位体现，无需额外动作
      }
    })

    stream.onApproval((a) => setPendingApproval(a))

    stream.done
      .then(() => {
        streamRef.current = null
        setIsStreaming(false)
        setPendingApproval(null)
      })
      .catch((err: unknown) => {
        streamRef.current = null
        setIsStreaming(false)
        setPendingApproval(null)
        // 取消不算出错（error 事件已更新消息状态）；其他失败才 toast
        if (!cancelledRef.current) {
          const message = (err as { message?: string })?.message
          toast.error('对话出错', message || '请稍后重试或检查 AI 配置')
        }
      })
  }, [])

  const newConversation = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.cancel()
      streamRef.current = null
    }
    void window.ipc.agentReset(sessionRef.current)
    setMessages([])
    setSessionId(createId('agent'))
    setIsStreaming(false)
    setPendingApproval(null)
  }, [])

  const respondApproval = useCallback((approved: boolean) => {
    const stream = streamRef.current
    setPendingApproval((cur) => {
      if (cur && stream) {
        void window.ipc.agentApprove(stream.requestId, cur.approvalId, approved)
      }
      return null
    })
  }, [])

  // 卸载时中止进行中的请求
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.cancel()
        streamRef.current = null
      }
    }
  }, [])

  return { messages, sessionId, isStreaming, pendingApproval, send, cancel, newConversation, respondApproval }
}

/** 更新最后一条助手消息（流式填充文本 / 工具轨迹 / 终态）。 */
function patchLast(prev: ChatMessage[], fn: (m: ChatMessage) => ChatMessage): ChatMessage[] {
  if (prev.length === 0) return prev
  const last = prev[prev.length - 1]
  if (last.role !== 'assistant') return prev
  const next = [...prev]
  next[next.length - 1] = fn(last)
  return next
}
