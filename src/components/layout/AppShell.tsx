import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { SidebarNav } from './SidebarNav'
import { QuickCapture } from '@/components/business/QuickCapture'
import { useUiStore } from '@/stores/uiStore'

export function AppShell() {
  // 应用内全局快捷键 Ctrl/Cmd+K 唤起快速记录
  // OS 级全局快捷键（任意应用前置时唤起）留待阶段 2/3 通过 electron globalShortcut 接入
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        useUiStore.getState().toggleCapture()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
