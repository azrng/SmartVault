import { SYNC_UPLOAD_TIMEOUT_MS, sidecar } from './sidecar'
import { decryptSecret, getReportedSettings, loadAppConfig, saveAppConfig } from './config'

let timer: NodeJS.Timeout | null = null

/**
 * 定时上传调度器：按当前配置的间隔自动把本地数据上传到坚果云。
 * 自动同步只做上传、不做自动拉取，避免较旧的云端快照覆盖本地较新数据。
 */
export function startSyncScheduler(): void {
  stopSyncScheduler()
  const sync = loadAppConfig().sync
  if (!sync.enabled) return
  const minutes = Math.max(1, sync.intervalMinutes || 30)
  timer = setInterval(() => void tick(), minutes * 60_000)
}

async function tick(): Promise<void> {
  const sync = loadAppConfig().sync
  if (!sync.enabled || !sync.url || !sync.user) return
  const token = decryptSecret(sync.tokenCipher)
  if (!token) return
  try {
    // 云备份含应用偏好（渲染上报 + 主进程 globalShortcut），并用宽松超时
    const reported = getReportedSettings()
    const settings = reported
      ? { ...reported, globalShortcut: loadAppConfig().globalShortcut }
      : undefined
    await sidecar.invoke(
      'sync.uploadBackup',
      { url: sync.url, user: sync.user, token, keepCount: sync.keepCount, settings },
      SYNC_UPLOAD_TIMEOUT_MS
    )
    markSync('success')
  } catch (error) {
    // 定时失败不阻塞使用：记录结果，下次定时重试
    console.error('[sync] 定时上传失败', error)
    markSync('failed')
  }
}

/** 记录上次同步时间与结果到配置文件。 */
function markSync(result: 'success' | 'failed'): void {
  const prev = loadAppConfig()
  saveAppConfig({
    sync: {
      ...prev.sync,
      lastSyncAt: new Date().toISOString(),
      lastResult: result
    }
  })
}

export function stopSyncScheduler(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
