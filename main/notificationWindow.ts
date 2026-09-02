import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'

// 应用内"托盘式"右下角弹框通知：独立无边框置顶窗口，替代 Windows 原生 toast。
// 主窗口最小化时也能从屏幕右下角冒出；点击唤起主窗口并定位事项。
const WIDTH = 360
const HEIGHT = 124
const REMINDER_HEIGHT = 174
const MARGIN = 16
const TRANSIENT_DISPLAY_MS = 6000

type PopupNotificationOptions = {
  title: string
  body: string
  itemId?: string
  reminder?: boolean
}

let popup: BrowserWindow | null = null
let hideTimer: NodeJS.Timeout | null = null
let activeNotification: PopupNotificationOptions | null = null
const pendingReminders: PopupNotificationOptions[] = []

/** 渲染层地址（dev 用 dev server，打包用 index.html），附加 query 传通知内容 */
function loadNotification(win: BrowserWindow, search: string): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void win.loadURL(`${devUrl}?${search}`)
  } else {
    void win.loadFile(join(__dirname, '..', 'renderer', 'index.html'), { search })
  }
}

/**
 * 在主屏幕右下角弹出通知卡片（复用同一窗口刷新内容）。
 * 待办提醒保持常驻，普通通知在 TRANSIENT_DISPLAY_MS 后自动关闭。
 * 点击由渲染端经 notification:action 回调主进程（唤起主窗口 + 定位事项）。
 */
export function showPopupNotification(opts: PopupNotificationOptions): void {
  if (opts.reminder && activeNotification?.reminder && popup && !popup.isDestroyed()) {
    pendingReminders.push(opts)
    return
  }

  activeNotification = opts
  const height = opts.reminder ? REMINDER_HEIGHT : HEIGHT
  const search = new URLSearchParams({
    notification: '1',
    title: opts.title,
    body: opts.body,
    ...(opts.itemId ? { itemId: opts.itemId } : {}),
    ...(opts.reminder ? { reminder: '1' } : {})
  }).toString()

  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }

  if (popup && !popup.isDestroyed()) {
    const { workArea } = screen.getPrimaryDisplay()
    popup.setBounds({
      width: WIDTH,
      height,
      x: Math.round(workArea.x + workArea.width - WIDTH - MARGIN),
      y: Math.round(workArea.y + workArea.height - height - MARGIN)
    })
    loadNotification(popup, search)
  } else {
    const { workArea } = screen.getPrimaryDisplay()
    popup = new BrowserWindow({
      width: WIDTH,
      height,
      x: Math.round(workArea.x + workArea.width - WIDTH - MARGIN),
      y: Math.round(workArea.y + workArea.height - height - MARGIN),
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    popup.on('closed', () => {
      popup = null
      activeNotification = null
      const next = pendingReminders.shift()
      if (next) {
        // 等待 closed 事件完成后再创建下一条，避免复用窗口时竞态。
        setTimeout(() => showPopupNotification(next), 0)
      }
    })
    loadNotification(popup, search)
    popup.once('ready-to-show', () => popup?.show())
  }

  if (!opts.reminder) {
    hideTimer = setTimeout(() => {
      hideTimer = null
      if (popup && !popup.isDestroyed()) {
        popup.close()
      }
    }, TRANSIENT_DISPLAY_MS)
  }
}

/** 关闭弹框（点击 / 手动关闭时调用） */
export function closePopupNotification(): void {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  if (popup && !popup.isDestroyed()) {
    popup.close()
  }
}
