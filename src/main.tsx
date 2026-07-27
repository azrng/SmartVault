import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Providers } from './app/providers'
import { ReminderEngine } from '@/components/business/ReminderEngine'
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

createRoot(rootElement).render(
  <StrictMode>
    <Providers>
      <ThemeManager />
      <ReminderEngine />
      <App />
    </Providers>
  </StrictMode>
)
