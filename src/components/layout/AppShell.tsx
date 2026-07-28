import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { SidebarNav } from './SidebarNav'
import { QuickCapture } from '@/components/business/QuickCapture'
import { useUiStore } from '@/stores/uiStore'

export function AppShell() {
  const openCapture = useUiStore((s) => s.openCapture)

  // 应用内 Ctrl/Cmd+K 唤起快速记录（全局快捷键的兜底；只开不关，避免与全局双重触发抵消）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        useUiStore.getState().openCapture()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // OS 级全局快捷键（Ctrl+Shift+N）由主进程触发，此处订阅打开记录框
  useEffect(() => {
    return window.ipc.onOpenCapture(() => openCapture())
  }, [openCapture])

  return (
    <div className="flex h-full">
      <SidebarNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <QuickCapture />
    </div>
  )
}
