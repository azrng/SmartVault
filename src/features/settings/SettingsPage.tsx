import { useEffect, useMemo, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/business/ConfirmDialog'
import { toast } from '@/stores/toastStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useThemeStore } from '@/stores/themeStore'
import { BrandMark } from '@/components/brand/BrandMark'
import { BRAND } from '@/lib/brand'
import { ipc } from '@/lib/ipc'
import { isIpcError, useInvalidateAllData } from '@/lib/query/items'
import { cn } from '@/lib/utils/cn'
import type { BackupFile } from '@/types'
import type { UpdateStatus } from '@/types/electron'

function formatUpdateStatus(status: UpdateStatus, currentVersion: string): string {
  switch (status.state) {
    case 'idle':
      return `当前版本 ${currentVersion || '…'}`
    case 'disabled':
      return status.message
    case 'checking':
      return '正在检查更新…'
    case 'available':
      return `发现新版本 ${status.version}，开始下载…`
    case 'not-available':
      return `当前已是最新版本（${status.version || currentVersion}）`
    case 'downloading':
      return `正在下载更新… ${Math.min(100, Math.round(status.percent))}%`
    case 'downloaded':
      return `新版本 ${status.version} 已下载完成，可安装并重启`
    case 'error':
      return `检查更新失败：${status.message}`
    default:
      return `当前版本 ${currentVersion || '…'}`
  }
}

function isBackupFile(value: unknown): value is BackupFile {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return Array.isArray(v.tags) && Array.isArray(v.categories) && Array.isArray(v.items)
}

export function SettingsPage() {
  const [appVersion, setAppVersion] = useState('')
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' })
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null)
  const invalidateAll = useInvalidateAllData()

  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled)
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled)
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)

  useEffect(() => {
    void window.ipc.getAppVersion().then(setAppVersion).catch(() => setAppVersion(''))
    return window.ipc.onUpdateStatus((status) => {
      setUpdateStatus(status)
      if (status.state !== 'checking') setCheckingUpdate(false)
    })
  }, [])

  const updateStatusText = useMemo(
    () => formatUpdateStatus(updateStatus, appVersion),
    [updateStatus, appVersion]
  )

  const checkForUpdates = async () => {
    setCheckingUpdate(true)
    setUpdateStatus({ state: 'checking' })
    try {
      const status = await window.ipc.checkForUpdates()
      setUpdateStatus(status)
      if (status.state === 'disabled' || status.state === 'error') {
        setCheckingUpdate(false)
      }
    } catch (e: unknown) {
      setCheckingUpdate(false)
      setUpdateStatus({
        state: 'error',
        message: e instanceof Error ? e.message : String(e)
      })
    }
  }

  const installUpdate = async () => {
    try {
      await window.ipc.installUpdate()
    } catch (e: unknown) {
      toast.error('安装更新失败', e instanceof Error ? e.message : undefined)
    }
  }

  const exportBackup = async () => {
    setExporting(true)
    try {
      const data = await ipc.data.export()
      const stamp = new Date().toISOString().slice(0, 10)
      const path = await window.ipc.saveTextFile({
        defaultPath: `智匣备份-${stamp}.json`,
        content: JSON.stringify(data, null, 2),
        filters: [{ name: 'SmartVault 备份', extensions: ['json'] }]
      })
      if (path) {
        toast.success('已导出备份', `${data.items.length} 条事项 · ${path}`)
      }
    } catch (e: unknown) {
      toast.error('导出失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  const pickImportFile = async () => {
    try {
      const file = await window.ipc.openTextFile({
        filters: [{ name: 'SmartVault 备份', extensions: ['json'] }]
      })
      if (!file) return
      const parsed: unknown = JSON.parse(file.content)
      if (!isBackupFile(parsed)) {
        toast.error('无效的备份文件', '需要包含 tags / categories / items 的智匣备份 JSON')
        return
      }
      if (parsed.format && parsed.format !== 'smartvault-backup') {
        toast.error('不支持的备份格式', String(parsed.format))
        return
      }
      setPendingImport(parsed)
    } catch (e: unknown) {
      toast.error('读取备份失败', e instanceof Error ? e.message : undefined)
    }
  }

  const confirmImport = async () => {
    if (!pendingImport) return
    setImporting(true)
    try {
      const result = await ipc.data.importReplace(pendingImport)
      invalidateAll()
      toast.success(
        '导入完成（已全量覆盖）',
        `事项 ${result.itemCount} · 标签 ${result.tagCount} · 分类 ${result.categoryCount}`
      )
      setPendingImport(null)
    } catch (e: unknown) {
      toast.error('导入失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    } finally {
      setImporting(false)
    }
  }

  return (
    <PageContainer className="mx-auto max-w-2xl">
      <PageHeader
        title="设置"
        description="外观、通知、数据备份与应用信息。"
      />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">外观</h2>
        <div className="inline-flex rounded-md bg-muted p-1">
          {(['light', 'dark'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={cn(
                'rounded px-3 py-1 text-sm font-medium transition-colors',
                theme === t
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t === 'light' ? '亮色' : '暗色'}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">通知</h2>
        <label className="flex cursor-pointer items-center gap-2.5">
          <Checkbox
            checked={notificationsEnabled}
            onCheckedChange={(v) => setNotificationsEnabled(Boolean(v))}
          />
          <span className="text-sm text-foreground">启用 Windows 通知</span>
        </label>
        <p className="text-xs text-muted-foreground">
          应用启动及每 10 分钟检查今日与逾期待办，通过 Windows 通知中心提醒。
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">数据</h2>
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <p className="text-sm text-muted-foreground">
            导出为<strong className="text-foreground">单个 JSON 文件</strong>
            （含事项、标签、分类）。导入为<strong className="text-foreground">全量覆盖</strong>
            ：当前本地数据会被替换为备份内容（不做合并，避免 ID / 同名冲突）。
          </p>
          <p className="text-xs text-muted-foreground">
            数据库目录：%LOCALAPPDATA%\SmartVault\smartvault.db
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={exporting} onClick={() => void exportBackup()}>
              <Download className="h-4 w-4" />
              {exporting ? '导出中…' : '导出备份'}
            </Button>
            <Button variant="outline" size="sm" disabled={importing} onClick={() => void pickImportFile()}>
              <Upload className="h-4 w-4" />
              导入备份…
            </Button>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">关于</h2>
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <div className="flex items-start gap-3">
            <BrandMark className="h-10 w-10" />
            <div className="min-w-0">
              <div className="text-base font-semibold text-foreground">
                {BRAND.nameZh}
                <span className="ml-2 text-sm font-normal text-muted-foreground">{BRAND.nameEn}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{BRAND.slogan}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                版本 {appVersion || '…'} · 更新通道 GitHub Releases
              </p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">{updateStatusText}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={checkingUpdate || updateStatus.state === 'downloading'}
              onClick={() => void checkForUpdates()}
            >
              {checkingUpdate || updateStatus.state === 'checking' ? '检查中…' : '检查更新'}
            </Button>
            {updateStatus.state === 'downloaded' ? (
              <Button size="sm" onClick={() => void installUpdate()}>
                安装并重启
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingImport)}
        onOpenChange={(o) => !o && !importing && setPendingImport(null)}
        title="确认全量覆盖导入？"
        description={
          pendingImport
            ? `将用备份替换当前全部数据（事项 ${pendingImport.items.length}、标签 ${pendingImport.tags.length}、分类 ${pendingImport.categories.length}）。当前数据无法自动恢复，除非你事先导出过备份。`
            : undefined
        }
        confirmText={importing ? '导入中…' : '覆盖导入'}
        danger
        onConfirm={() => {
          if (!importing) void confirmImport()
        }}
      />
    </PageContainer>
  )
}
