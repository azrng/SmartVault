import { Notification } from 'electron'

// 持有活动通知的引用，避免在 toast 派发前被 GC 回收
// （Windows 上会导致通知不显示，或点击事件失效——Electron 已知坑，官方建议保持引用）
const activeNotifications = new Set<Notification>()

/**
 * 弹出 Windows 原生通知并保持引用至其关闭/失败，避免被提前 GC。
 * 点击通知时触发 onClick（如唤起窗口、定位事项）。返回是否受支持并已派发。
 */
export function showNotification(opts: { title: string; body: string; onClick?: () => void }): boolean {
  if (!Notification.isSupported()) return false

  const notification = new Notification({ title: opts.title, body: opts.body })
  if (opts.onClick) {
    notification.on('click', opts.onClick)
  }

  activeNotifications.add(notification)
  const release = () => {
    activeNotifications.delete(notification)
  }
  notification.once('close', release)
  notification.once('failed', release)

  notification.show()
  return true
}
