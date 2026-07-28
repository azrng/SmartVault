import { useEffect, useMemo, useState } from 'react'
import { Download, Upload, FolderOpen, Keyboard } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/business/ConfirmDialog'
import { toast } from '@/stores/toastStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useThemeStore } from '@/stores/themeStore'
import { BrandMark } from '@/components/brand/BrandMark'
import { BRAND } from '@/lib/brand'
import { ipc } from '@/lib/ipc'
import { isIpcError, useInvalidateAllData } from '@/lib/query/items'
import { cn } from '@/lib/utils/cn'
import type { AppConfigDto, UpdateStatus } from '@/types/electron'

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

export function SettingsPage() {
  const [appVersion, setAppVersion] = useState('')
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' })
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [pendingZip, setPendingZip] = useState<{
    base64: string
    filePath: string
  } | null>(null)
  const [appConfig, setAppConfig] = useState<AppConfigDto | null>(null)
  const [shortcutDraft, setShortcutDraft] = useState('CommandOrControl+K')
  const [dataDirDraft, setDataDirDraft] = useState('')
  const invalidateAll = useInvalidateAllData()

  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled)
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled)
  const continueCapture = useSettingsStore((s) => s.continueCapture)
  const setContinueCapture = useSettingsStore((s) => s.setContinueCapture)
  const setLastBackupAt = useSettingsStore((s) => s.setLastBackupAt)
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)

  useEffect(() => {
    void window.ipc.getAppVersion().then(setAppVersion).catch(() => setAppVersion(''))
    void window.ipc.getAppConfig().then((c) => {
      setAppConfig(c)
      setShortcutDraft(c.globalShortcut || 'CommandOrControl+K')
      setDataDirDraft(c.dataDir || c.resolvedDataDir || '')
    })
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
      const pack = await ipc.data.exportZip()
      const path = await window.ipc.saveBase64File({
        defaultPath: pack.fileName || `智匣备份.zip`,
        base64: pack.base64,
        filters: [{ name: '智匣备份包', extensions: ['zip'] }]
      })
      if (path) {
        setLastBackupAt(new Date().toISOString())
        toast.success(
          '已导出 ZIP 备份',
          `事项 ${pack.itemCount} · 标签 ${pack.tagCount} · 分类 ${pack.categoryCount}`
        )
      }
    } catch (e: unknown) {
      toast.error('导出失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  const pickImportFile = async () => {
    try {
      const file = await window.ipc.openBase64File({
        filters: [
          { name: '智匣备份包', extensions: ['zip'] },
          { name: '所有文件', extensions: ['*'] }
        ]
      })
      if (!file) return
      setPendingZip({ base64: file.base64, filePath: file.filePath })
    } catch (e: unknown) {
      toast.error('读取备份失败', e instanceof Error ? e.message : undefined)
    }
  }

  const confirmImport = async () => {
    if (!pendingZip) return
    setImporting(true)
    try {
      const result = await ipc.data.importZipReplace(pendingZip.base64)
      invalidateAll()
      toast.success(
        '导入完成（已全量覆盖）',
        `事项 ${result.itemCount} · 标签 ${result.tagCount} · 分类 ${result.categoryCount}`
      )
      setPendingZip(null)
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
        <h2 className="text-sm font-semibold text-foreground">通知与记录</h2>
        <label className="flex cursor-pointer items-center gap-2.5">
          <Checkbox
            checked={notificationsEnabled}
            onCheckedChange={(v) => setNotificationsEnabled(Boolean(v))}
          />
          <span className="text-sm text-foreground">启用 Windows 通知</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2.5">
          <Checkbox
            checked={continueCapture}
            onCheckedChange={(v) => setContinueCapture(Boolean(v))}
          />
          <span className="text-sm text-foreground">快速记录默认「创建后继续下一条」</span>
        </label>
        <p className="text-xs text-muted-foreground">
          应用启动及每 10 分钟检查今日与逾期待办；精确提醒点击可定位到对应事项。
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Keyboard className="h-4 w-4" /> 快捷键
        </h2>
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          <Label>全局快速记录</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              value={shortcutDraft}
              onChange={(e) => setShortcutDraft(e.target.value)}
              placeholder="CommandOrControl+K"
              className="max-w-xs font-mono text-sm"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void window.ipc
                  .setAppConfig({ globalShortcut: shortcutDraft.trim() })
                  .then((c) => {
                    setAppConfig(c)
                    if (c.shortcutOk === false) {
                      toast.error('快捷键注册失败', '可能与其他软件冲突，请换一组')
                    } else {
                      toast.success('快捷键已更新')
                    }
                  })
              }}
            >
              应用
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            使用 Electron Accelerator 格式，例如 CommandOrControl+K、CommandOrControl+Shift+N
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <FolderOpen className="h-4 w-4" /> 数据目录
        </h2>
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          <Input value={dataDirDraft} readOnly className="font-mono text-xs" />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void window.ipc.pickDataDir().then((dir) => {
                  if (dir) setDataDirDraft(dir)
                })
              }}
            >
              选择目录
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void window.ipc.setAppConfig({ dataDir: dataDirDraft }).then((c) => {
                  if (c.migrateError) {
                    toast.error('迁移失败', c.migrateError)
                    return
                  }
                  setAppConfig(c)
                  toast.success(
                    '数据目录已更新',
                    c.migrate?.message || '将重启以加载新目录'
                  )
                  void window.ipc.relaunchApp()
                })
              }}
            >
              保存并迁移重启
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void window.ipc.setAppConfig({ dataDir: '' }).then((c) => {
                  if (c.migrateError) {
                    toast.error('迁移失败', c.migrateError)
                    return
                  }
                  setAppConfig(c)
                  setDataDirDraft(c.resolvedDataDir)
                  toast.success(
                    '已恢复默认目录',
                    c.migrate?.message || '将重启以加载默认目录'
                  )
                  void window.ipc.relaunchApp()
                })
              }}
            >
              恢复默认
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            当前：{appConfig?.resolvedDataDir || '…'}。保存时会自动把现有数据库复制到新目录（目标若已有库会先备份为
            .bak），完成后自动重启。
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">数据</h2>
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <p className="text-sm text-muted-foreground">
            导出为 ZIP 备份包；导入将<strong className="text-foreground">全量覆盖</strong>
            当前本地数据（请先自行备份）。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={exporting} onClick={() => void exportBackup()}>
              <Download className="h-4 w-4" />
              {exporting ? '导出中…' : '导出 ZIP 备份'}
            </Button>
            <Button variant="outline" size="sm" disabled={importing} onClick={() => void pickImportFile()}>
              <Upload className="h-4 w-4" />
              导入 ZIP…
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
        open={Boolean(pendingZip)}
        onOpenChange={(o) => !o && !importing && setPendingZip(null)}
        title="确认全量覆盖导入？"
        description={
          pendingZip
            ? `将用 ZIP 备份替换当前全部本地数据：\n${pendingZip.filePath}\n\n当前数据无法自动恢复，除非你事先导出过备份。`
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
