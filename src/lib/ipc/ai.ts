import type { BeautifyResult } from '@/types/electron'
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
