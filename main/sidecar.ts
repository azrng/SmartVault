import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { app } from 'electron'

interface Pending {
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
  timer: NodeJS.Timeout
}

interface InvokeOptions {
  timeoutMs?: number
  onTimeout?: () => void
}

const REQUEST_TIMEOUT_MS = 15_000
/** 同步上传内部为多步串行 WebDAV 调用，给更宽松超时，避免大库/慢网误报超时 */
export const SYNC_UPLOAD_TIMEOUT_MS = 90_000

/**
 * .NET sidecar 子进程管理：stdin 写 JSON-RPC 请求，stdout 按行读响应，按 id 关联。
 * 规则：stdout 仅承载协议；sidecar 自身日志走 stderr，此处转发到主进程日志。
 */
class SidecarClient {
  private proc: ChildProcess | null = null
  private nextId = 1
  private pending = new Map<number, Pending>()
  private notifications = new Map<string, Set<(params: unknown) => void>>()

  start(env?: Record<string, string>): void {
    if (this.proc) return
    const exe = resolveExe()
    if (!existsSync(exe)) {
      console.error(`[sidecar] 未找到可执行文件，请先构建后端：dotnet build src-dotnet\n  期望路径: ${exe}`)
      return
    }

    this.proc = spawn(exe, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: { ...process.env, ...env }
    })

    this.proc.stdout?.setEncoding('utf8')
    this.proc.stderr?.setEncoding('utf8')
    this.proc.on('exit', (code, signal) => {
      console.error(`[sidecar] 进程退出 code=${code} signal=${signal}`)
      this.rejectAll({ code: 'sidecar_exit', message: '后端进程已退出' })
      this.proc = null
    })

    const reader = createInterface({ input: this.proc.stdout! })
    reader.on('line', (line) => this.onLine(line))

    // sidecar 的诊断日志走 stderr，转发到主进程控制台（stdout 仅承载协议，不能混）
    const errReader = createInterface({ input: this.proc.stderr! })
    errReader.on('line', (line) => console.error(`[sidecar] ${line}`))

    console.log(`[sidecar] 已启动: ${exe}`)
  }

  invoke(method: string, params?: unknown, options: number | InvokeOptions = REQUEST_TIMEOUT_MS): Promise<unknown> {
    const stdin = this.proc?.stdin
    if (!this.proc || !stdin || stdin.destroyed) {
      return Promise.reject({ code: 'sidecar_unavailable', message: '后端未就绪' })
    }
    const { timeoutMs, onTimeout } = typeof options === 'number'
      ? { timeoutMs: options, onTimeout: undefined }
      : { timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS, onTimeout: options.onTimeout }
    const id = this.nextId++
    const payload = JSON.stringify({ id, method, params: params ?? {} })
    return new Promise((resolveFn, rejectFn) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        onTimeout?.()
        rejectFn({ code: 'timeout', message: '请求超时' })
      }, timeoutMs)
      this.pending.set(id, { resolve: resolveFn, reject: rejectFn, timer })
      stdin.write(`${payload}\n`)
    })
  }

  /** 订阅 sidecar 主动推送的通知（如流式 chunk）；返回取消订阅函数。 */
  onNotification(method: string, cb: (params: unknown) => void): () => void {
    let set = this.notifications.get(method)
    if (!set) {
      set = new Set()
      this.notifications.set(method, set)
    }
    set.add(cb)
    return () => {
      const s = this.notifications.get(method)
      if (s) {
        s.delete(cb)
        if (s.size === 0) this.notifications.delete(method)
      }
    }
  }

  stop(): void {
    this.rejectAll({ code: 'sidecar_stop', message: '后端已停止' })
    const proc = this.proc
    if (proc) {
      proc.stdin?.end()
      proc.kill()
    }
    this.proc = null
  }

  private onLine(line: string): void {
    if (!line.trim()) return
    let message: {
      id?: number | string
      method?: string
      params?: unknown
      result?: unknown
      error?: { code: string; message: string }
    }
    try {
      message = JSON.parse(line)
    } catch {
      console.error(`[sidecar] 无法解析的响应行: ${line}`)
      return
    }

    // 服务端→客户端通知（有 method、无 id）：流式 chunk 等单向推送，路由到订阅者
    if (message.method && message.id === undefined) {
      const listeners = this.notifications.get(message.method)
      if (listeners) {
        for (const cb of listeners) cb(message.params)
      }
      return
    }

    const id = typeof message.id === 'number' ? message.id : Number(message.id)
    const pending = this.pending.get(id)
    if (!pending) return
    clearTimeout(pending.timer)
    this.pending.delete(id)
    if (message.error) {
      pending.reject({ code: message.error.code, message: message.error.message })
    } else {
      pending.resolve(message.result)
    }
  }

  private rejectAll(error: unknown): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(error)
    }
    this.pending.clear()
  }
}

/** dev 取构建产物；打包后取 resources/sidecar。 */
function resolveExe(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'sidecar', 'smartvault-sidecar.exe')
  }
  const root = resolve(__dirname, '..', '..')
  return join(root, 'src-dotnet', 'bin', 'Debug', 'net10.0', 'smartvault-sidecar.exe')
}

export const sidecar = new SidecarClient()
