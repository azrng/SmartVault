import { NavLink } from 'react-router-dom'
import {
  Inbox,
  LayoutGrid,
  FolderKanban,
  Tag,
  Settings,
  Plus,
  Sun,
  Moon,
  CalendarDays,
  BarChart3,
  GitCommitHorizontal,
  Database,
  Sparkles
} from 'lucide-react'
import { useCategories } from '@/lib/query/taxonomy'
import { useAppConfig } from '@/lib/query/config'
import { useUiStore } from '@/stores/uiStore'
import { useThemeStore } from '@/stores/themeStore'
import { BrandMark } from '@/components/brand/BrandMark'
import { BRAND } from '@/lib/brand'
import { cn } from '@/lib/utils/cn'

const NAV = [
  { to: '/today', label: '今日', icon: Sun, end: false },
  { to: '/calendar', label: '日历', icon: CalendarDays, end: false },
  { to: '/inbox', label: '收件箱', icon: Inbox, end: false },
  { to: '/matrix', label: '四象限', icon: LayoutGrid, end: false },
  { to: '/timeline', label: '时间轴', icon: GitCommitHorizontal, end: false },
  { to: '/agent', label: 'Agent', icon: Sparkles, end: false },
  { to: '/stats', label: '统计', icon: BarChart3, end: false },
  { to: '/categories', label: '分类', icon: FolderKanban, end: true },
  { to: '/tags', label: '标签', icon: Tag, end: false }
]

export function SidebarNav() {
  const { data: categories = [] } = useCategories()
  const { data: appConfig } = useAppConfig()
  const aiConfigured = Boolean(
    appConfig?.ai?.baseUrl && appConfig?.ai?.model && appConfig?.ai?.hasApiKey
  )
  const navItems = NAV.filter((n) => n.to !== '/agent' || aiConfigured)
  const openCapture = useUiStore((s) => s.openCapture)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark className="h-9 w-9" />
          <div className="min-w-0 space-y-1">
            <div className="text-base font-semibold leading-none text-foreground">{BRAND.nameZh}</div>
            <div
              className="text-[11px] leading-snug text-muted-foreground"
              title={BRAND.slogan}
            >
              {BRAND.nameEn}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          title="切换亮 / 暗主题"
          className="mt-0.5 shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={openCapture}
          className="flex w-full items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          快速记录
          <span className="ml-auto rounded bg-primary-foreground/20 px-1.5 py-0.5 text-[10px] font-normal">
            Ctrl K
          </span>
        </button>
      </div>

      <nav className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <ul className="space-y-0.5">
          {navItems
            .filter((item) => !['/agent', '/stats', '/categories', '/tags'].includes(item.to))
            .map((item) => {
              const Icon = item.icon
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-md border-l-2 px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                </li>
              )
            })}
        </ul>

        <div className="mb-1 mt-5 px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          洞察
        </div>
        <ul className="space-y-0.5">
          {navItems.filter((item) => ['/agent', '/stats'].includes(item.to)).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md border-l-2 px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              </li>
            )
          })}
        </ul>

        <div className="mb-1 mt-5 px-3 text-xs font-medium tracking-wide text-muted-foreground">
          组织
        </div>
        <ul className="space-y-0.5">
          {navItems.filter((item) => ['/categories', '/tags'].includes(item.to)).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md border-l-2 px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              </li>
            )
          })}
        </ul>

        {categories.length > 0 ? (
          <>
            <div className="mb-1 mt-4 px-3 text-xs font-medium tracking-wide text-muted-foreground">
              我的分类
            </div>
            <ul className="space-y-0.5">
              {categories.map((c) => (
                <li key={c.id}>
                  <NavLink
                    to={`/categories/${c.id}`}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-md border-l-2 px-3 py-1.5 text-sm transition-colors',
                        isActive
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                      )
                    }
                  >
                    <span className="text-base leading-none">{c.icon}</span>
                    <span className="truncate">{c.name}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="px-3 py-1.5 text-xs text-muted-foreground">暂无分类</p>
        )}
      </nav>

      <nav className="shrink-0 border-t border-border px-2 py-2" aria-label="系统">
        <ul className="space-y-0.5">
          {[
            { to: '/data', label: '数据', icon: Database },
            { to: '/settings', label: '设置', icon: Settings }
          ].map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md border-l-2 px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
