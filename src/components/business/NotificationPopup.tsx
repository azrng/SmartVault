import { Bell, X } from 'lucide-react'

interface Props {
  title: string
  body: string
  itemId?: string
}

/**
 * 右下角弹框通知卡片（运行在独立的无边框置顶窗口里，替代 Windows 原生 toast）。
 * 点击卡片 → 唤起主窗口并定位事项；点 × → 仅关闭。
 */
export function NotificationPopup({ title, body, itemId }: Props) {
  const activate = () => window.ipc.notificationAction(itemId)
  const close = () => window.ipc.notificationAction()

  return (
    <div className="flex h-screen w-screen items-stretch gap-1 p-2">
      <button
        type="button"
        onClick={activate}
        className="group flex flex-1 items-start gap-2.5 rounded-lg border border-border bg-card p-3 text-left shadow-lg animate-slide-up transition-colors hover:border-primary/50"
      >
        <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">{title}</p>
          {body ? <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{body}</p> : null}
          <span className="mt-1 hidden text-[11px] text-primary group-hover:inline">点击查看</span>
        </div>
      </button>
      <button
        type="button"
        onClick={close}
        aria-label="关闭"
        className="self-start rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
