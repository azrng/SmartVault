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
  text: string
  tools?: ToolTrace[]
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
 * 智匣 Agent 会话状态机：发送消息、流式累积助手回复、记录工具调用轨迹，
 * 支持写工具审批、取消与新建对话（重置服务端会话上下文）。
 */
export function useAgent(): UseAgent {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [sessionId, setSessionId] = useState(() => createId('agent'))
  const [isStreaming, setIsStreaming] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null)

  const streamRef = useRef<AgentStream | null>(null)
  const sessionRef = useRef(sessionId)
  sessionRef.current = sessionId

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
      { role: 'assistant', text: '', tools: [] }
    ])

    const stream = agentStream(sessionRef.current, content)
    streamRef.current = stream
    setIsStreaming(true)

    stream.onEvent((e) => {
      if (e.type === 'chunk' && e.delta) {
        setMessages((prev) => patchLast(prev, (m) => ({ ...m, text: m.text + e.delta })))
      } else if (e.type === 'tool') {
        if (e.phase === 'call') {
          setMessages((prev) =>
            patchLast(prev, (m) => ({
              ...m,
              tools: [...(m.tools ?? []), { callId: e.callId, name: e.name, args: e.args, done: false }]
            }))
          )
        } else if (e.phase === 'result') {
          setMessages((prev) =>
            patchLast(prev, (m) => ({
              ...m,
              tools: (m.tools ?? []).map((t) => (t.callId && t.callId === e.callId ? { ...t, result: e.result, done: true } : t))
            }))
          )
        }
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
        const message = (err as { message?: string })?.message
        toast.error('对话出错', message || '请稍后重试或检查 AI 配置')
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

/** 更新最后一条助手消息（流式填充文本 / 工具轨迹）。 */
function patchLast(prev: ChatMessage[], fn: (m: ChatMessage) => ChatMessage): ChatMessage[] {
  if (prev.length === 0) return prev
  const last = prev[prev.length - 1]
  if (last.role !== 'assistant') return prev
  const next = [...prev]
  next[next.length - 1] = fn(last)
  return next
}
