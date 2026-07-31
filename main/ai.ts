import type { BrowserWindow } from 'electron'
import { decryptSecret, loadAppConfig } from './config'
import { sidecar } from './sidecar'

/**
 * Agent 流式请求的主进程兜底超时。sidecar 内部在 240s 时负责业务超时和错误事件；
 * 此处仅留 15s 传输缓冲，防止 sidecar 异常失去最终响应时请求永久挂起。
 */
export const AI_TIMEOUT_MS = 255_000

/** 智匣 Agent 一轮对话结果。 */
export interface AgentResult {
  text: string
  sessionId: string
}

/** 智匣 Agent 流式事件（文本增量或工具调用/结果）。 */
export interface AgentEvent {
  requestId: string
  type: 'chunk' | 'tool'
  delta?: string
  phase?: 'call' | 'result'
  name?: string
  callId?: string
  args?: unknown
  result?: unknown
}

/**
 * 启动一轮智匣对话：注入解密凭据转发 sidecar，把流式事件（chunk / tool 调用 / tool 结果）
 * 推送到渲染层。明文 apiKey 仅在此处出现，不落盘、不进日志。
 * @param win 主窗口。
 * @param requestId 本次请求唯一标识。
 * @param sessionId 会话标识（复用多轮上下文）。
 * @param message 用户本轮输入。
 */
export async function startAgent(
  win: BrowserWindow,
  requestId: string,
  sessionId: string,
  message: string
): Promise<AgentResult> {
  const ai = loadAppConfig().ai
  const apiKey = decryptSecret(ai.apiKeyCipher)

  // 订阅本请求的流式事件（chunk / tool），按 requestId 过滤后转发渲染层
  const unsubscribe = sidecar.onNotification('ai.agent.event', (params) => {
    const p = params as AgentEvent | undefined
    if (p?.requestId !== requestId) return
    win.webContents.send('ai:agent:event', p)
  })
  // 订阅写工具的审批请求，转发渲染层弹窗
  const unsubscribeApproval = sidecar.onNotification('ai.agent.approval', (params) => {
    const p = params as { requestId?: string; approvalId?: string; tool?: string; summary?: string } | undefined
    if (p?.requestId !== requestId) return
    win.webContents.send('ai:agent:approval', p)
  })

  try {
    return (await sidecar.invoke(
      'ai.agent',
      {
        requestId,
        sessionId,
        message,
        baseUrl: ai.baseUrl,
        apiKey,
        model: ai.model,
        temperature: ai.temperature,
        systemPrompt: ai.systemPrompt
      },
      {
        timeoutMs: AI_TIMEOUT_MS,
        onTimeout: () => {
          // 主进程兜底超时后通知 sidecar 停止同一请求，避免页面已失败而后端继续运行。
          void cancelAgent(requestId).catch((error: unknown) => {
            console.error(`[ai] 取消超时请求失败 requestId=${requestId}`, error)
          })
        }
      }
    )) as AgentResult
  } finally {
    unsubscribe()
    unsubscribeApproval()
  }
}

/** 用户对写工具审批做出裁决（允许 / 拒绝）。 */
export function approveAgent(requestId: string, approvalId: string, approved: boolean): Promise<unknown> {
  return sidecar.invoke('ai.agent.approve', { requestId, approvalId, approved })
}

/** 取消进行中的智匣对话请求。 */
export function cancelAgent(requestId: string): Promise<unknown> {
  return sidecar.invoke('ai.agent.cancel', { requestId })
}

/** 清空某智匣会话的内存上下文（新建对话用）。 */
export function resetAgent(sessionId: string): Promise<unknown> {
  return sidecar.invoke('ai.agent.reset', { sessionId })
}

/** 测试 AI 连接：注入解密凭据，转发 sidecar ai.test（非流式，15s 超时）。 */
export async function testAiConnection(): Promise<{ ok: boolean; message: string }> {
  const ai = loadAppConfig().ai
  const apiKey = decryptSecret(ai.apiKeyCipher)
  try {
    return (await sidecar.invoke(
      'ai.test',
      { baseUrl: ai.baseUrl, apiKey, model: ai.model },
      20_000
    )) as { ok: boolean; message: string }
  } catch (e) {
    const err = new Error((e as { message?: string })?.message || '测试失败') as Error & { code?: string }
    err.code = (e as { code?: string })?.code
    throw err
  }
}
