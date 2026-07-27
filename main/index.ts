import { app, BrowserWindow, ipcMain, Notification, shell } from 'electron'
import { join } from 'node:path'
import { sidecar } from './sidecar'

const isDev = Boolean(process.env['ELECTRON_RENDERER_URL'])

// Windows 原生通知归属标识（影响 toast 显示归属）
app.setAppUserModelId('com.mytask.app')

let mainWindow: BrowserWindow | null = null

// 渲染层请求弹 Windows 原生通知（今日/逾期待办提醒）
ipcMain.handle('notify', (_event, payload: { title?: string; body?: string }) => {
  if (!Notification.isSupported()) return false
  const notification = new Notification({
    title: payload?.title ?? '我的任务',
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

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => sidecar.stop())

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
