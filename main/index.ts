import { app, BrowserWindow, globalShortcut, ipcMain, Notification, shell } from 'electron'
import { join, resolve } from 'node:path'
import { sidecar } from './sidecar'
import { startReminderScheduler, stopReminderScheduler } from './reminders'
import { setupUpdater } from './updater'

const isDev = Boolean(process.env['ELECTRON_RENDERER_URL'])
const root = resolve(__dirname, '..', '..')

// Windows 原生通知归属标识（影响 toast 显示归属）
app.setAppUserModelId('com.smartvault.app')

let mainWindow: BrowserWindow | null = null

// 渲染层请求弹 Windows 原生通知（今日/逾期待办提醒）
ipcMain.handle('notify', (_event, payload: { title?: string; body?: string }) => {
  if (!Notification.isSupported()) return false
  const notification = new Notification({
    title: payload?.title ?? '智匣',
    body: payload?.body ?? ''
  })
  notification.on('click', () => {
    mainWindow?.show()
    mainWindow?.focus()
  })
  notification.show()
  return true
})

// 渲染层 → 主进程 → .NET sidecar 的 JSON-RPC 调用
ipcMain.handle('sidecar:invoke', (_event, method: string, params?: unknown) =>
  sidecar.invoke(method, params)
)

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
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
  sidecar.start()
  createWindow()
  // GitHub Releases 自动更新（仅 packaged；开发模式跳过）
  setupUpdater(() => mainWindow)

  // OS 级全局快捷键：Ctrl+K 任意应用前置时唤起记录框
  const accelerator = 'CommandOrControl+K'
  const registered = globalShortcut.register(accelerator, () => {
    const win = mainWindow
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    win.webContents.send('open-capture')
  })
  if (!registered) {
    console.error(`[shortcut] 注册全局快捷键失败（可能被占用）: ${accelerator}`)
  }

  // 精确提醒调度
  startReminderScheduler(() => mainWindow)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => sidecar.stop())
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  stopReminderScheduler()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
