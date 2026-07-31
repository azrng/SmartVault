import { create } from 'zustand'
import { agentStream, type AgentStream } from '@/lib/ipc/ai'
import { createId } from '@/lib/utils/id'
import { toast } from './toastStore'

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
  reasoning?: string
  tools?: ToolTrace[]
  status?: 'streaming' | 'completed' | 'error'
}

export interface PendingApproval {
  approvalId: string
  tool: string
  summary: string
}

/** 模块级活跃流：跨组件 / 导航存活（单对话），不随 AgentPage 卸载丢失。 */
let activeStream: AgentStream | null = null

interface AgentState {
  messages: ChatMessage[]
  sessionId: string
  isStreaming: boolean
  pendingApproval: PendingApproval | null
  send: (text: string) => void
  cancel: () => void
  newConversation: () => void
  respondApproval: (approved: boolean) => void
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

/**
 * 智匣 Agent 会话状态（模块级 store）：一次打开软件期间持续存活，
 * 切换菜单再回来不丢对话；后台生成继续推进。
 */
export const useAgentStore = create<AgentState>((set, get) => ({
  messages: [],
  sessionId: createId('agent'),
  isStreaming: false,
  pendingApproval: null,

  send: (text: string) => {
    const content = text.trim()
    if (!content || activeStream) return
    const sessionId = get().sessionId
    set((s) => ({
      messages: [
        ...s.messages,
        { role: 'user', text: content },
        { role: 'assistant', text: '', reasoning: '', tools: [], status: 'streaming' }
      ],
      isStreaming: true
    }))

    const stream = agentStream(sessionId, content)
    activeStream = stream
    let cancelled = false
    const isCurrentStream = () => activeStream === stream

    stream.onEvent((e) => {
      if (!isCurrentStream()) return
      switch (e.event) {
        case 'message_delta':
          if (e.content) {
            set((s) => ({ messages: patchLast(s.messages, (m) => ({ ...m, text: m.text + e.content })) }))
          }
          break
        case 'reasoning_delta':
          if (e.content) {
            set((s) => ({ messages: patchLast(s.messages, (m) => ({ ...m, reasoning: (m.reasoning ?? '') + e.content })) }))
          }
          break
        case 'tool_call':
          set((s) => ({
            messages: patchLast(s.messages, (m) => ({
              ...m,
              tools: [...(m.tools ?? []), { callId: e.callId, name: e.name, args: e.args, done: false }]
            }))
          }))
          break
        case 'tool_result':
          set((s) => ({
            messages: patchLast(s.messages, (m) => ({
              ...m,
              tools: (m.tools ?? []).map((t) => (t.callId && t.callId === e.callId ? { ...t, result: e.result, done: true } : t))
            }))
          }))
          break
        case 'completed':
          set((s) => ({ messages: patchLast(s.messages, (m) => ({ ...m, text: e.content ?? m.text, status: 'completed' })) }))
          break
        case 'error':
          if (e.code === 'cancelled') cancelled = true
          set((s) => ({ messages: patchLast(s.messages, (m) => ({ ...m, status: 'error' })) }))
          break
      }
    })

    stream.onApproval((a) => {
      if (isCurrentStream()) set({ pendingApproval: a })
    })

    stream.done
      .then(() => {
        if (!isCurrentStream()) return
        activeStream = null
        set({ isStreaming: false, pendingApproval: null })
      })
      .catch((err: unknown) => {
        if (!isCurrentStream()) return
        activeStream = null
        set({ isStreaming: false, pendingApproval: null })
        if (!cancelled) {
          const message = (err as { message?: string })?.message
          toast.error('对话出错', message || '请稍后重试或检查 AI 配置')
        }
      })
  },

  cancel: () => {
    if (!activeStream) return
    activeStream.cancel()
    activeStream = null
    set({ isStreaming: false, pendingApproval: null })
  },

  newConversation: () => {
    if (activeStream) {
      activeStream.cancel()
      activeStream = null
    }
    void window.ipc.agentReset(get().sessionId)
    set({ messages: [], sessionId: createId('agent'), isStreaming: false, pendingApproval: null })
  },

  respondApproval: (approved: boolean) => {
    const stream = activeStream
    set((s) => {
      const cur = s.pendingApproval
      if (cur && stream) void window.ipc.agentApprove(stream.requestId, cur.approvalId, approved)
      return { pendingApproval: null }
    })
  }
}))
