import { app, ipcMain, Notification, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'

/** 推送给渲染层的更新状态 */
export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'disabled'; message: string }
  | { state: 'checking' }
  | { state: 'available'; version: string }
  | { state: 'not-available'; version: string }
  | { state: 'downloading'; percent: number; transferred: number; total: number }
  | { state: 'downloaded'; version: string }
  | { state: 'error'; message: string }

let getMainWindow: () => BrowserWindow | null = () => null
let started = false

function broadcast(status: UpdateStatus): void {
  const win = getMainWindow()
  win?.webContents.send('update:status', status)
}

/**
 * 注册更新相关 IPC，并在正式安装包中接入 electron-updater。
 * 开发模式（未 packaged）不检查远程更新，避免误报。
 *
 * 更新源：GitHub Releases（owner/repo 见 package.json build.publish）
 */
export function setupUpdater(getWindow: () => BrowserWindow | null): void {
  getMainWindow = getWindow
  if (started) return
  started = true

  ipcMain.handle('app:getVersion', () => app.getVersion())

  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged) {
      const status: UpdateStatus = {
        state: 'disabled',
        message: '开发模式不检查更新，请使用安装包验证更新链路。'
      }
      broadcast(status)
      return status
    }
    try {
      broadcast({ state: 'checking' })
      await autoUpdater.checkForUpdates()
      return { state: 'checking' } satisfies UpdateStatus
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const status: UpdateStatus = { state: 'error', message }
      broadcast(status)
      return status
    }
  })

  ipcMain.handle('update:download', async () => {
    if (!app.isPackaged) {
      return { state: 'disabled', message: '开发模式无法下载更新。' } satisfies UpdateStatus
    }
    try {
      await autoUpdater.downloadUpdate()
      return { state: 'downloading', percent: 0, transferred: 0, total: 0 } satisfies UpdateStatus
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const status: UpdateStatus = { state: 'error', message }
      broadcast(status)
      return status
    }
  })

  ipcMain.handle('update:install', () => {
    if (!app.isPackaged) return false
    // isSilent=false, isForceRunAfter=true：安装后拉起应用
    autoUpdater.quitAndInstall(false, true)
    return true
  })

  if (!app.isPackaged) {
    broadcast({
      state: 'disabled',
      message: '开发模式不检查更新，请使用安装包验证更新链路。'
    })
    return
  }

  // 手动检查时再下；发现更新后由设置页或自动流程触发 download
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => {
    broadcast({ state: 'checking' })
  })

  autoUpdater.on('update-available', (info) => {
    broadcast({ state: 'available', version: info.version })
    // 有新版本时自动开始下载（贴近 ApixPress「发现即拉起更新」体验）
    void autoUpdater.downloadUpdate().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      broadcast({ state: 'error', message })
    })
  })

  autoUpdater.on('update-not-available', (info) => {
    broadcast({ state: 'not-available', version: info.version })
  })

  autoUpdater.on('download-progress', (progress) => {
    broadcast({
      state: 'downloading',
      percent: progress.percent,
      transferred: progress.transferred,
      total: progress.total
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    broadcast({ state: 'downloaded', version: info.version })
    if (Notification.isSupported()) {
      const notification = new Notification({
        title: '智匣 · 更新已就绪',
        body: `新版本 ${info.version} 已下载，可在设置中安装并重启。`
      })
      notification.show()
    }
  })

  autoUpdater.on('error', (error) => {
    broadcast({ state: 'error', message: error?.message || String(error) })
  })

  // 启动稍后自动检查一次（不阻塞窗口）
  setTimeout(() => {
    void autoUpdater.checkForUpdates().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      broadcast({ state: 'error', message })
    })
  }, 8_000)
}
