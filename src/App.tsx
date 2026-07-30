import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
// HashRouter：Electron 生产环境以 file:// 加载，hash 路由避免子路径刷新 404
import { AppShell } from '@/components/layout/AppShell'
import { useSettingsStore } from '@/stores/settingsStore'
import { useThemeStore } from '@/stores/themeStore'
import { TodayPage } from '@/features/today/TodayPage'
import { InboxPage } from '@/features/inbox/InboxPage'
import { MatrixPage } from '@/features/matrix/MatrixPage'
import { CategoriesPage } from '@/features/categories/CategoriesPage'
import { CategoryDetailPage } from '@/features/categories/CategoryDetailPage'
import { TagsPage } from '@/features/tags/TagsPage'
import { CalendarPage } from '@/features/calendar/CalendarPage'
import { StatsPage } from '@/features/stats/StatsPage'
import { TimelinePage } from '@/features/timeline/TimelinePage'
import { DataPage } from '@/features/data/DataPage'
import { AgentPage } from '@/features/agent/AgentPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { useAppConfig } from '@/lib/query/config'
import type { ReactNode } from 'react'

/** 上报渲染层偏好到主进程，供云备份写入 settings.json（globalShortcut 主进程自取）。 */
function useReportSettings() {
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled)
  const continueCapture = useSettingsStore((s) => s.continueCapture)
  const theme = useThemeStore((s) => s.theme)
  useEffect(() => {
    void window.ipc.reportSettings({ notificationsEnabled, continueCapture, theme })
  }, [notificationsEnabled, continueCapture, theme])
}

/** 仅在已配置 AI（baseUrl+model+apiKey）时放行到 Agent 页；否则重定向收件箱。 */
function RequireAiConfig({ children }: { children: ReactNode }) {
  const { data: appConfig, isLoading } = useAppConfig()
  const configured = Boolean(
    appConfig?.ai?.baseUrl && appConfig?.ai?.model && appConfig?.ai?.hasApiKey
  )
  if (isLoading) return null
  return configured ? <>{children}</> : <Navigate to="/inbox" replace />
}

export default function App() {
  useReportSettings()
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/today" element={<TodayPage />} />
          <Route
            path="/agent"
            element={
              <RequireAiConfig>
                <AgentPage />
              </RequireAiConfig>
            }
          />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/matrix" element={<MatrixPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/categories/:id" element={<CategoryDetailPage />} />
          <Route path="/tags" element={<TagsPage />} />
          <Route path="/data" element={<DataPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/inbox" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
