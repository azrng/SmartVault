import { ArrowRight, Bell, X } from 'lucide-react'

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
    <div className="flex h-screen w-screen items-start p-2.5">
      <div className="relative flex w-full items-stretch overflow-hidden rounded-xl border border-border bg-card shadow-xl animate-slide-up">
        <button
          type="button"
          onClick={activate}
          className="flex flex-1 cursor-pointer items-start gap-3 p-3.5 pr-9 text-left transition-colors hover:bg-muted/40"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Bell className="h-5 w-5 text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            {body ? (
              <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted-foreground">{body}</p>
            ) : null}
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary">
              查看详情
              <ArrowRight className="h-3 w-3" />
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={close}
          aria-label="关闭"
          className="absolute right-1.5 top-1.5 z-10 rounded-md p-1 text-muted-foreground/50 transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
