import { BrowserWindow } from 'electron'
import { sidecar } from './sidecar'
import { showNotification } from './notify'

const POLL_MS = 30_000
const FIRST_CHECK_MS = 3_000

interface DueItem {
  id: string
  content: string
}

let timer: NodeJS.Timeout | null = null

/**
 * 定时扫描「到点且未提醒过」的待办，逐条发 Windows 原生通知并标记已提醒。
 * 点击通知唤起主窗口并定位到该事项。
 */
export function startReminderScheduler(getWindow: () => BrowserWindow | null): void {
  stopReminderScheduler()

  const tick = async () => {
    try {
      const items = (await sidecar.invoke('item.listDueReminders')) as DueItem[] | null
      if (!items || items.length === 0) return
      for (const item of items) {
        showNotification({
          title: '智匣 · 待办提醒',
          body: item.content,
          onClick: () => {
            const win = getWindow()
            if (win) {
              if (win.isMinimized()) win.restore()
              win.show()
              win.focus()
              win.webContents.send('open-item', { id: item.id })
            }
          }
        })
        await sidecar.invoke('item.markReminded', { id: item.id })
      }
    } catch (error) {
      console.error('[reminders] 检查失败', error)
    }
  }

  timer = setInterval(tick, POLL_MS)
  setTimeout(tick, FIRST_CHECK_MS)
}

export function stopReminderScheduler(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
