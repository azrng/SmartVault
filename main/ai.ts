import type { BrowserWindow } from 'electron'
import { decryptSecret, loadAppConfig } from './config'
import { sidecar } from './sidecar'

/** 美化流式请求主进程侧超时；需大于 sidecar 内部 60s 上限，保证由 sidecar 先返回/报错。 */
export const AI_TIMEOUT_MS = 120_000

export interface BeautifyResult {
  text: string
  cancelled: boolean
}

/**
 * 启动一次 AI 内容美化流式请求：注入解密后的 AI 凭据转发 sidecar，
 * 并把逐字 token 通知推送到渲染层。明文 apiKey 仅在此处出现，不落盘、不进日志。
 * @param win 主窗口（用于推送 chunk 事件到渲染层）。
 * @param requestId 本次请求唯一标识（渲染层生成，用于关联与取消）。
 * @param content 待润色的原始内容。
 */
export async function startBeautify(
  win: BrowserWindow,
  requestId: string,
  content: string
): Promise<BeautifyResult> {
  const ai = loadAppConfig().ai
  const apiKey = decryptSecret(ai.apiKeyCipher)

  // 订阅本请求的逐字 chunk 通知，转发到渲染层（按 requestId 过滤，避免串流）
  const unsubscribe = sidecar.onNotification('ai.beautify.chunk', (params) => {
    const p = params as { requestId?: string; delta?: string } | undefined
    if (p?.requestId !== requestId) return
    win.webContents.send('ai:beautify:chunk', { requestId, delta: p.delta ?? '' })
  })

  try {
    return (await sidecar.invoke(
      'ai.beautify',
      {
        requestId,
        content,
        baseUrl: ai.baseUrl,
        apiKey,
        model: ai.model,
        temperature: ai.temperature
      },
      AI_TIMEOUT_MS
    )) as BeautifyResult
  } finally {
    unsubscribe()
  }
}

/** 取消进行中的流式美化请求。 */
export function cancelBeautify(requestId: string): Promise<unknown> {
  return sidecar.invoke('ai.beautify.cancel', { requestId })
}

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
      AI_TIMEOUT_MS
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
