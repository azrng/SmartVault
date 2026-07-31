import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Providers } from './app/providers'
import { ReminderEngine } from '@/components/business/ReminderEngine'
import { NotificationPopup } from '@/components/business/NotificationPopup'
import { applyTheme, useThemeStore } from '@/stores/themeStore'
import './styles/globals.css'

// 首次加载即应用持久化主题，避免闪烁
applyTheme(useThemeStore.getState().theme)

function ThemeManager() {
  const theme = useThemeStore((s) => s.theme)
  useEffect(() => applyTheme(theme), [theme])
  return null
}

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('找不到 #root 挂载节点')

// 弹框通知窗口：?notification=1 时只渲染通知卡片，不加载完整应用
const params = new URLSearchParams(window.location.search)
const isNotificationWindow = params.get('notification') === '1'

if (isNotificationWindow) {
  document.body.classList.add('notification-window')
}

createRoot(rootElement).render(
  <StrictMode>
    {isNotificationWindow ? (
      <NotificationPopup
        title={params.get('title') ?? ''}
        body={params.get('body') ?? ''}
        itemId={params.get('itemId') ?? undefined}
        reminder={params.get('reminder') === '1'}
      />
    ) : (
      <Providers>
        <ThemeManager />
        <ReminderEngine />
        <App />
      </Providers>
    )}
  </StrictMode>
)
