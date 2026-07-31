import { app, BrowserWindow, dialog, globalShortcut, ipcMain, shell } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  type AiConfig,
  type ReportedSettings,
  type SyncConfig,
  decryptSecret,
  encryptSecret,
  getReportedSettings,
  loadAppConfig,
  migrateDataDirectory,
  resolveDataDir,
  saveAppConfig,
  setReportedSettings
} from './config'
import { approveAgent, cancelAgent, resetAgent, startAgent, testAiConnection } from './ai'
import { SYNC_UPLOAD_TIMEOUT_MS, sidecar } from './sidecar'
import { startReminderScheduler, stopReminderScheduler } from './reminders'
import { closePopupNotification, showPopupNotification } from './notificationWindow'
import { startSyncScheduler, stopSyncScheduler } from './sync'
import { setupUpdater } from './updater'

const isDev = Boolean(process.env['ELECTRON_RENDERER_URL'])
const root = resolve(__dirname, '..', '..')

// Windows 原生通知归属标识（影响 toast 显示归属）
app.setAppUserModelId('com.smartvault.app')

let mainWindow: BrowserWindow | null = null
let currentShortcut = 'CommandOrControl+K'

/** 渲染层提交的同步配置补丁；token 为明文应用密码（主进程加密后落盘）。 */
interface SyncConfigPatch {
  enabled?: boolean
  url?: string
  user?: string
  token?: string
  intervalMinutes?: number
  keepCount?: number
}

/** 返回给渲染层的脱敏同步配置：以 hasToken 暴露密码是否已设置，不返回密文。 */
interface SyncConfigDto {
  enabled: boolean
  url: string
  user: string
  intervalMinutes: number
  keepCount: number
  lastSyncAt: string
  lastResult: string
  hasToken: boolean
}

function toSyncConfigDto(sync: SyncConfig): SyncConfigDto {
  return {
    enabled: sync.enabled,
    url: sync.url,
    user: sync.user,
    intervalMinutes: sync.intervalMinutes,
    keepCount: sync.keepCount,
    lastSyncAt: sync.lastSyncAt,
    lastResult: sync.lastResult,
    hasToken: !!sync.tokenCipher
  }
}

/** 渲染层提交的 AI 配置补丁；apiKey 为明文（主进程加密后落盘）。 */
interface AiConfigPatch {
  baseUrl?: string
  apiKey?: string
  model?: string
  temperature?: number
  systemPrompt?: string
}

/** 返回给渲染层的脱敏 AI 配置：以 hasApiKey 暴露密钥是否已设置，不返回密文。 */
interface AiConfigDto {
  baseUrl: string
  model: string
  temperature: number
  hasApiKey: boolean
  systemPrompt: string
}

function toAiConfigDto(ai: AiConfig): AiConfigDto {
  return {
    baseUrl: ai.baseUrl,
    model: ai.model,
    temperature: ai.temperature,
    hasApiKey: !!ai.apiKeyCipher,
    systemPrompt: ai.systemPrompt
  }
}

function focusMain(): void {
  const win = mainWindow
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function registerCaptureShortcut(accelerator: string): boolean {
  try {
    globalShortcut.unregisterAll()
  } catch {
    /* ignore */
  }
  const ok = globalShortcut.register(accelerator, () => {
    focusMain()
    mainWindow?.webContents.send('open-capture')
  })
  if (ok) currentShortcut = accelerator
  else console.error(`[shortcut] 注册失败（可能被占用）: ${accelerator}`)
  return ok
}

// 渲染层请求弹应用内右下角通知（可带 itemId，点击定位）
ipcMain.handle(
  'notify',
  (_event, payload: { title?: string; body?: string; itemId?: string }) => {
    showPopupNotification({
      title: payload?.title ?? '智匣',
      body: payload?.body ?? '',
      itemId: payload?.itemId
    })
    return true
  }
)

type NotificationAction = 'open' | 'dismiss' | 'complete' | 'snooze-10m' | 'snooze-tomorrow'

type NotificationActionPayload =
  | string
  | { itemId?: string; action?: NotificationAction }
  | undefined

/** 通知卡动作：旧版字符串参数兼容为 open；写动作由主进程转发到 sidecar。 */
ipcMain.handle('notification:action', async (_event, payload: NotificationActionPayload) => {
  const itemId = typeof payload === 'string' ? payload : payload?.itemId
  const action: NotificationAction =
    typeof payload === 'string' ? 'open' : payload?.action ?? (itemId ? 'open' : 'dismiss')

  if (action === 'dismiss') {
    closePopupNotification()
    return
  }
  if (!itemId) {
    throw new Error('缺少事项标识')
  }

  if (action === 'complete') {
    await sidecar.invoke('item.toggleDone', { id: itemId, done: true })
  } else if (action === 'snooze-10m') {
    await sidecar.invoke('item.snoozeReminder', {
      id: itemId,
      until: new Date(Date.now() + 10 * 60_000).toISOString()
    })
  } else if (action === 'snooze-tomorrow') {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(9, 0, 0, 0)
    await sidecar.invoke('item.snoozeReminder', { id: itemId, until: tomorrow.toISOString() })
  }

  closePopupNotification()
  if (action === 'open') {
    focusMain()
    mainWindow?.webContents.send('open-item', { id: itemId })
  }
})

/** 自定义标题栏窗口控制，仅操作主窗口。 */
ipcMain.handle('window:minimize', () => mainWindow?.minimize())
ipcMain.handle('window:toggleMaximize', () => {
  if (!mainWindow) return
  if (mainWindow.isMaximized()) mainWindow.unmaximize()
  else mainWindow.maximize()
})
ipcMain.handle('window:close', () => mainWindow?.close())

// 渲染层 → 主进程 → .NET sidecar 的 JSON-RPC 调用
// sync.* 方法：主进程从加密配置解密应用密码并注入，渲染层不接触明文凭据
ipcMain.handle('sidecar:invoke', async (_event, method: string, params?: unknown) => {
  const finalParams = method.startsWith('sync.') ? injectSyncCredentials(params) : params
  // 上传内部为多步串行 WebDAV 调用，用宽松超时避免大库/慢网误报超时
  const timeout = method === 'sync.uploadBackup' ? SYNC_UPLOAD_TIMEOUT_MS : undefined
  try {
    return await sidecar.invoke(method, finalParams, timeout)
  } catch (e) {
    // sidecar.invoke reject 的是 {code,message} 普通对象；Electron 仅对 Error 实例做正确错误序列化，
    // 普通对象会被序列化为 "[object Object]"，故包成 Error 让业务 message（与 code）可读到渲染层
    const err = new Error((e as { message?: string })?.message || '后端调用失败') as Error & {
      code?: string
    }
    err.code = (e as { code?: string })?.code
    throw err
  }
})

/** 为 sync.* 请求注入 WebDAV 凭据与 keepCount（明文 token 仅在此处出现，不落盘、不进日志）。上传时附带应用偏好。 */
function injectSyncCredentials(params: unknown): Record<string, unknown> {
  const config = loadAppConfig()
  const sync = config.sync
  const token = decryptSecret(sync.tokenCipher)
  const base = typeof params === 'object' && params !== null ? (params as Record<string, unknown>) : {}
  const result: Record<string, unknown> = {
    ...base,
    url: sync.url,
    user: sync.user,
    token,
    keepCount: sync.keepCount
  }
  // 云备份写入应用偏好（渲染上报 + 主进程 globalShortcut）
  const reported = getReportedSettings()
  if (reported) {
    result.settings = { ...reported, globalShortcut: config.globalShortcut }
  }
  return result
}

/** 保存文本文件（备份 / ICS 等），返回最终路径或 null（用户取消） */
ipcMain.handle(
  'dialog:saveText',
  async (
    _event,
    payload: { defaultPath?: string; content: string; filters?: { name: string; extensions: string[] }[] }
  ) => {
    const result = await dialog.showSaveDialog({
      defaultPath: payload.defaultPath,
      filters: payload.filters ?? [{ name: 'JSON', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, payload.content, 'utf8')
    return result.filePath
  }
)

/** 打开并读取文本文件，返回内容或 null（用户取消） */
ipcMain.handle(
  'dialog:openText',
  async (_event, payload?: { filters?: { name: string; extensions: string[] }[] }) => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: payload?.filters ?? [{ name: 'JSON', extensions: ['json'] }]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const filePath = result.filePaths[0]
    const content = await readFile(filePath, 'utf8')
    return { filePath, content }
  }
)

/** 保存二进制文件（base64 → 磁盘），用于 ZIP 备份 */
ipcMain.handle(
  'dialog:saveBase64',
  async (
    _event,
    payload: {
      defaultPath?: string
      base64: string
      filters?: { name: string; extensions: string[] }[]
    }
  ) => {
    const result = await dialog.showSaveDialog({
      defaultPath: payload.defaultPath,
      filters: payload.filters ?? [{ name: 'ZIP', extensions: ['zip'] }]
    })
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, Buffer.from(payload.base64, 'base64'))
    return result.filePath
  }
)

/** 打开并读取二进制文件 → base64 */
ipcMain.handle(
  'dialog:openBase64',
  async (_event, payload?: { filters?: { name: string; extensions: string[] }[] }) => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: payload?.filters ?? [{ name: 'ZIP', extensions: ['zip'] }]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const filePath = result.filePaths[0]
    const buf = await readFile(filePath)
    return { filePath, base64: buf.toString('base64') }
  }
)

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: '#f8fafc',
    icon: isDev ? join(root, 'build', 'icon.png') : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  // 外链交给系统浏览器，不在应用内开新窗口
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  // 阶段 1：仅加载渲染层；阶段 2 在此拉起 .NET sidecar 并建立 stdin/stdout JSON-RPC 通道
  if (isDev) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] as string)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  const config = loadAppConfig()
  const dataDir = resolveDataDir(config)
  sidecar.start({ SMARTVAULT_DATA_DIR: dataDir })
  createWindow()
  setupUpdater(() => mainWindow)

  registerCaptureShortcut(config.globalShortcut || 'CommandOrControl+K')
  startReminderScheduler(() => mainWindow)
  startSyncScheduler()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

ipcMain.handle('app:getConfig', () => {
  const config = loadAppConfig()
  return {
    ...config,
    sync: toSyncConfigDto(config.sync),
    ai: toAiConfigDto(config.ai),
    resolvedDataDir: resolveDataDir(config),
    currentShortcut
  }
})

ipcMain.handle(
  'app:setConfig',
  (_event, patch: { globalShortcut?: string; dataDir?: string }) => {
    const prev = loadAppConfig()
    const prevDir = resolveDataDir(prev)
    let migrate:
      | ReturnType<typeof migrateDataDirectory>
      | undefined

    // 数据目录变更：先停 sidecar 释放 DB 锁，再复制库文件，最后写配置
    if (patch.dataDir !== undefined) {
      const nextDir =
        patch.dataDir.trim() === ''
          ? resolveDataDir({ ...prev, dataDir: '' })
          : patch.dataDir.trim()
      try {
        sidecar.stop()
        migrate = migrateDataDirectory(prevDir, nextDir)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return {
          ...prev,
          sync: toSyncConfigDto(prev.sync),
          resolvedDataDir: prevDir,
          shortcutOk: true,
          migrateError: message
        }
      }
    }

    const next = saveAppConfig(patch)
    let shortcutOk = true
    if (patch.globalShortcut) {
      shortcutOk = registerCaptureShortcut(patch.globalShortcut)
    }
    return {
      ...next,
      sync: toSyncConfigDto(next.sync),
      resolvedDataDir: resolveDataDir(next),
      shortcutOk,
      migrate
    }
  }
)

// 同步配置：token 明文在此加密为 safeStorage 密文后落盘；返回脱敏配置
ipcMain.handle('app:setSyncConfig', (_event, patch: SyncConfigPatch): SyncConfigDto => {
  const prev = loadAppConfig()
  const nextSync: SyncConfig = { ...prev.sync }
  if (patch.enabled !== undefined) nextSync.enabled = patch.enabled
  if (patch.url !== undefined) nextSync.url = patch.url
  if (patch.user !== undefined) nextSync.user = patch.user
  if (patch.intervalMinutes !== undefined) nextSync.intervalMinutes = patch.intervalMinutes
  if (patch.keepCount !== undefined) nextSync.keepCount = patch.keepCount
  // 应用密码：显式传入则加密覆盖（空串清除）；未传则保留原密文
  if (patch.token !== undefined) {
    nextSync.tokenCipher = patch.token ? encryptSecret(patch.token) : ''
  }
  const next = saveAppConfig({ sync: nextSync })
  // 配置变化后重建调度器
  startSyncScheduler()
  return toSyncConfigDto(next.sync)
})

// 智匣 Agent 对话：渲染层入口，主进程注入凭据并转发 sidecar；chunk/tool 事件经 ai:agent:event 推送
ipcMain.handle('ai:agent', async (_event, payload: { requestId: string; sessionId: string; message: string }) => {
  if (!mainWindow) throw new Error('窗口未就绪')
  try {
    return await startAgent(mainWindow, payload.requestId, payload.sessionId, payload.message)
  } catch (e) {
    const err = new Error((e as { message?: string })?.message || '对话失败') as Error & { code?: string }
    err.code = (e as { code?: string })?.code
    throw err
  }
})

ipcMain.handle('ai:agent:cancel', (_event, payload: { requestId: string }) => {
  return cancelAgent(payload.requestId)
})

ipcMain.handle('ai:agent:reset', (_event, payload: { sessionId: string }) => {
  return resetAgent(payload.sessionId)
})

// 写工具审批裁决：转发 sidecar，唤醒挂起的写操作
ipcMain.handle('ai:agent:approve', (_event, payload: { requestId: string; approvalId: string; approved: boolean }) => {
  return approveAgent(payload.requestId, payload.approvalId, payload.approved)
})

// 测试 AI 连接：主进程注入凭据，转发 sidecar ai.test
ipcMain.handle('ai:test', async () => {
  try {
    return await testAiConnection()
  } catch (e) {
    const err = new Error((e as { message?: string })?.message || '测试失败') as Error & { code?: string }
    err.code = (e as { code?: string })?.code
    throw err
  }
})

// AI 配置：apiKey 明文在此加密为 safeStorage 密文后落盘；返回脱敏配置
ipcMain.handle('app:setAiConfig', (_event, patch: AiConfigPatch): AiConfigDto => {
  const prev = loadAppConfig()
  const nextAi: AiConfig = { ...prev.ai }
  if (patch.baseUrl !== undefined) nextAi.baseUrl = patch.baseUrl
  if (patch.model !== undefined) nextAi.model = patch.model
  if (patch.temperature !== undefined) nextAi.temperature = patch.temperature
  if (patch.systemPrompt !== undefined) nextAi.systemPrompt = patch.systemPrompt
  // API Key：显式传入则加密覆盖（空串清除）；未传则保留原密文
  if (patch.apiKey !== undefined) {
    nextAi.apiKeyCipher = patch.apiKey ? encryptSecret(patch.apiKey) : ''
  }
  const next = saveAppConfig({ ai: nextAi })
  return toAiConfigDto(next.ai)
})

// 渲染层上报偏好，供云备份写入 settings.json
ipcMain.handle('app:reportSettings', (_event, s: ReportedSettings) => {
  setReportedSettings(s)
})

ipcMain.handle('app:pickDataDir', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory']
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

ipcMain.handle('app:relaunch', () => {
  app.relaunch()
  app.exit(0)
})

app.on('before-quit', () => sidecar.stop())
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  stopReminderScheduler()
  stopSyncScheduler()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
