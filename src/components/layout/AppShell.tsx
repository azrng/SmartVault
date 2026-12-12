import { Suspense, useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { SidebarNav } from './SidebarNav'
import { WindowTitleBar } from './WindowTitleBar'
import { QuickCapture } from '@/components/business/QuickCapture'
import { Onboarding } from '@/components/business/Onboarding'
import { ItemTaxonomyProvider } from '@/components/business/ItemTaxonomyProvider'
import { PageContainer } from './PageContainer'
import { Skeleton } from '@/components/ui/skeleton'
import { useUiStore } from '@/stores/uiStore'

export function AppShell() {
  const openCapture = useUiStore((s) => s.openCapture)
  const focusItem = useUiStore((s) => s.focusItem)
  const navigate = useNavigate()

  // 应用内兜底：Ctrl/Cmd+K（全局快捷键由主进程按配置注册）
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

  useEffect(() => {
    return window.ipc.onOpenCapture(() => openCapture())
  }, [openCapture])

  // 通知点击：跳转收件箱并打开对应事项
  useEffect(() => {
    return window.ipc.onOpenItem(({ id }) => {
      focusItem(id)
      navigate('/inbox')
    })
  }, [focusItem, navigate])

  return (
    <div className="flex h-full flex-col">
      <WindowTitleBar />
      <div className="flex min-h-0 flex-1">
        <SidebarNav />
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex-1 overflow-y-auto">
            <ItemTaxonomyProvider>
              <Suspense fallback={
                <PageContainer>
                  <div role="status" className="space-y-4">
                    <span className="sr-only">正在加载页面</span>
                    <Skeleton className="h-8 w-32" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                </PageContainer>
              }>
                <Outlet />
              </Suspense>
            </ItemTaxonomyProvider>
          </main>
        </div>
      </div>
      <QuickCapture />
      <Onboarding />
    </div>
  )
}
