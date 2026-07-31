import { Maximize2, Minus, X } from 'lucide-react'
import { BRAND } from '@/lib/brand'

/** 无边框窗口的拖拽标题栏与最小化、最大化、关闭控制。 */
export function WindowTitleBar() {
  return (
    <header className="flex h-9 shrink-0 items-center border-b border-border bg-card pl-4 [-webkit-app-region:drag]">
      <span className="select-none text-xs font-medium text-muted-foreground">{BRAND.nameZh}</span>
      <div className="ml-auto flex h-full [-webkit-app-region:no-drag]">
        <button
          type="button"
          aria-label="最小化窗口"
          title="最小化"
          onClick={() => void window.ipc.minimizeWindow()}
          className="flex h-full w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="最大化或还原窗口"
          title="最大化或还原"
          onClick={() => void window.ipc.toggleMaximizeWindow()}
          className="flex h-full w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="关闭窗口"
          title="关闭"
          onClick={() => void window.ipc.closeWindow()}
          className="flex h-full w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  )
}
