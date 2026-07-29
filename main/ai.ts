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
