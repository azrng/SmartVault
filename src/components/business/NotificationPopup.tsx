import { ArrowRight, Bell, Check, Clock3, X } from 'lucide-react'
import { useState } from 'react'

interface Props {
  title: string
  body: string
  itemId?: string
  reminder?: boolean
}

/**
 * 右下角弹框通知卡片（运行在独立的无边框置顶窗口里，替代 Windows 原生 toast）。
 * 提醒卡可完成或延后；其他通知保持打开 / 关闭行为。
 */
export function NotificationPopup({ title, body, itemId, reminder = false }: Props) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  const act = async (action: 'open' | 'dismiss' | 'complete' | 'snooze-10m' | 'snooze-tomorrow') => {
    setWorking(true)
    setError('')
    try {
      await window.ipc.notificationAction({ itemId, action })
    } catch {
      setError('操作失败，请稍后重试')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="flex h-screen w-screen items-start p-2" role="alert" aria-live="polite">
      <div className="relative w-full overflow-hidden rounded-xl border border-border/80 bg-card shadow-md before:absolute before:inset-y-4 before:left-0 before:w-1 before:rounded-r-full before:bg-primary animate-slide-up">
        <div className="flex items-start gap-3 p-3 pr-9">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 ring-1 ring-primary/10">
            <Bell className="h-4 w-4 text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="pr-3 text-sm font-semibold leading-5 text-foreground">{title}</p>
            {body ? (
              <p className="mt-0.5 line-clamp-2 text-xs leading-4 text-muted-foreground">{body}</p>
            ) : null}
          </div>
        </div>
        {reminder && itemId ? (
          <div className="flex flex-wrap gap-1.5 border-t border-border/60 px-3 py-2">
            <button type="button" disabled={working} onClick={() => void act('complete')} className="inline-flex h-7 items-center gap-1 rounded-md bg-success px-2 text-xs font-medium text-white transition-colors hover:bg-success/90 disabled:opacity-50">
              <Check className="h-3.5 w-3.5" /> 完成
            </button>
            <button type="button" disabled={working} onClick={() => void act('snooze-10m')} className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50">
              <Clock3 className="h-3.5 w-3.5" /> 10 分钟后
            </button>
            <button type="button" disabled={working} onClick={() => void act('snooze-tomorrow')} className="h-7 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50">
              明天 09:00
            </button>
            <button type="button" disabled={working} onClick={() => void act('open')} className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50">
              打开 <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : itemId ? (
          <button type="button" disabled={working} onClick={() => void act('open')} className="mb-2 ml-11 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50">
            打开待办 <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : null}
        {error ? <p className="px-3 pb-2 text-xs text-danger">{error}</p> : null}
        <button
          type="button"
          onClick={() => void act('dismiss')}
          aria-label="关闭"
          disabled={working}
          className="absolute right-1.5 top-1.5 z-10 rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
