import { useEffect, useState } from 'react'
import { Database, Download, Upload, RefreshCw, Trash2, CloudUpload, RotateCcw } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/business/ConfirmDialog'
import { toast } from '@/stores/toastStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { applyTheme, useThemeStore } from '@/stores/themeStore'
import { ipc } from '@/lib/ipc'
import { isIpcError, useInvalidateAllData } from '@/lib/query/items'
import { cn } from '@/lib/utils/cn'
import type { AppSettings, BackupEntry, ImportResult } from '@/types'
import type { SyncConfigDto } from '@/types/electron'

const INTERVAL_OPTIONS = [
  { label: '每 30 分钟', value: 30 },
  { label: '每 1 小时', value: 60 },
  { label: '每 3 小时', value: 180 },
  { label: '每天', value: 1440 }
]

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function formatTime(iso: string): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

export function DataPage() {
  const [syncConfig, setSyncConfig] = useState<SyncConfigDto | null>(null)
  const [urlDraft, setUrlDraft] = useState('https://dav.jianguoyun.com/dav/')
  const [userDraft, setUserDraft] = useState('')
  const [tokenDraft, setTokenDraft] = useState('')
  const [intervalDraft, setIntervalDraft] = useState(60)
  const [keepDraft, setKeepDraft] = useState(10)
  const [enabledDraft, setEnabledDraft] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [backups, setBackups] = useState<BackupEntry[] | null>(null)
  const [loadingList, setLoadingList] = useState(false)
  const [pendingRestore, setPendingRestore] = useState<BackupEntry | null>(null)
  const [pendingDelete, setPendingDelete] = useState<BackupEntry | null>(null)
  const [restoring, setRestoring] = useState<string | null>(null)
  // 本地备份（迁自设置页）
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [pendingZip, setPendingZip] = useState<{ base64: string; filePath: string } | null>(null)

  const invalidateAll = useInvalidateAllData()
  const setLastBackupAt = useSettingsStore((s) => s.setLastBackupAt)

  /** 收集当前应用偏好，随备份导出。 */
  const collectSettings = async () => {
    const cfg = await window.ipc.getAppConfig()
    return {
      continueCapture: useSettingsStore.getState().continueCapture,
      theme: useThemeStore.getState().theme,
      globalShortcut: cfg.globalShortcut
    }
  }

  /** 还原备份中的应用偏好到本机。 */
  const applySettings = (s: AppSettings | null | undefined) => {
    if (!s) return
    const ss = useSettingsStore.getState()
    if (s.continueCapture !== undefined) ss.setContinueCapture(s.continueCapture)
    if (s.theme === 'light' || s.theme === 'dark') {
      useThemeStore.getState().setTheme(s.theme)
      applyTheme(s.theme)
    }
    if (s.globalShortcut) void window.ipc.setAppConfig({ globalShortcut: s.globalShortcut })
  }

  const refreshConfig = async () => {
    try {
      const c = await window.ipc.getAppConfig()
      setSyncConfig(c.sync)
      setUrlDraft(c.sync.url)
      setUserDraft(c.sync.user)
      setIntervalDraft(c.sync.intervalMinutes)
      setKeepDraft(c.sync.keepCount)
      setEnabledDraft(c.sync.enabled)
    } catch {
      /* ignore */
    }
  }

  const refreshList = async () => {
    // 未配置（无账号/应用密码）时不查询云端，避免一进页面就触发认证失败
    const cfg = await window.ipc.getAppConfig()
    const s = cfg.sync
    if (!s.hasToken || !s.url || !s.user) {
      setBackups([])
      return
    }
    setLoadingList(true)
    try {
      const list = await ipc.sync.listBackups()
      setBackups(list)
    } catch (e: unknown) {
      setBackups([])
      toast.error(
        '读取云端列表失败',
        isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined
      )
    } finally {
      setLoadingList(false)
    }
  }

  useEffect(() => {
    void refreshConfig()
    void refreshList()
  }, [])

  const saveConfig = async (): Promise<SyncConfigDto | null> => {
    setSaving(true)
    try {
      const patch: Parameters<typeof window.ipc.setSyncConfig>[0] = {
        url: urlDraft.trim(),
        user: userDraft.trim(),
        intervalMinutes: intervalDraft,
        keepCount: Math.max(1, Number(keepDraft) || 10)
      }
      // 仅当用户输入了新密码才提交（主进程加密），否则沿用已存密文
      if (tokenDraft) patch.token = tokenDraft
      const saved = await window.ipc.setSyncConfig(patch)
      setSyncConfig(saved)
      setTokenDraft('')
      return saved
    } catch (e: unknown) {
      toast.error('保存失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
      return null
    } finally {
      setSaving(false)
    }
  }

  const testConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const saved = await saveConfig()
      if (!saved) return
      const r = await ipc.sync.testConnection()
      setTestResult(r)
    } catch (e: unknown) {
      setTestResult({ ok: false, message: isIpcError(e) ? e.message : '测试失败' })
    } finally {
      setTesting(false)
    }
  }

  const toggleEnabled = async (v: boolean) => {
    setEnabledDraft(v)
    try {
      const saved = await window.ipc.setSyncConfig({ enabled: v })
      setSyncConfig(saved)
      toast.success(v ? '已开启自动备份' : '已关闭自动备份')
    } catch (e: unknown) {
      setEnabledDraft(!v)
      toast.error('操作失败', isIpcError(e) ? e.message : undefined)
    }
  }

  const uploadNow = async () => {
    setUploading(true)
    try {
      const entry = await ipc.sync.uploadBackup()
      toast.success('已上传备份', `${entry.name} · ${formatBytes(entry.sizeBytes)}`)
      await Promise.all([refreshList(), refreshConfig()])
    } catch (e: unknown) {
      toast.error('上传失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    } finally {
      setUploading(false)
    }
  }

  const confirmRestore = async () => {
    if (!pendingRestore) return
    setRestoring(pendingRestore.name)
    try {
      const r: ImportResult = await ipc.sync.restore(pendingRestore.name)
      invalidateAll()
      applySettings(r.settings)
      toast.success(
        '恢复完成（已全量覆盖）',
        `事项 ${r.itemCount} · 活动 ${r.activityCount} · 标签 ${r.tagCount} · 分类 ${r.categoryCount}`
      )
      setPendingRestore(null)
    } catch (e: unknown) {
      toast.error('恢复失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    } finally {
      setRestoring(null)
    }
  }

  const removeBackup = async (name: string) => {
    try {
      await ipc.sync.deleteBackup(name)
      toast.success('已删除')
      await refreshList()
    } catch (e: unknown) {
      toast.error('删除失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    }
  }

  // 本地备份（迁自设置页）
  const exportBackup = async () => {
    setExporting(true)
    try {
      const pack = await ipc.data.exportZip(await collectSettings())
      const path = await window.ipc.saveBase64File({
        defaultPath: pack.fileName || `智匣备份.zip`,
        base64: pack.base64,
        filters: [{ name: '智匣备份包', extensions: ['zip'] }]
      })
      if (path) {
        setLastBackupAt(new Date().toISOString())
        toast.success(
          '已导出 ZIP 备份',
          `事项 ${pack.itemCount} · 活动 ${pack.activityCount} · 标签 ${pack.tagCount} · 分类 ${pack.categoryCount}`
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
      applySettings(result.settings)
      toast.success(
        '导入完成（已全量覆盖）',
        `事项 ${result.itemCount} · 活动 ${result.activityCount} · 标签 ${result.tagCount} · 分类 ${result.categoryCount}`
      )
      setPendingZip(null)
    } catch (e: unknown) {
      toast.error('导入失败', isIpcError(e) ? e.message : e instanceof Error ? e.message : undefined)
    } finally {
      setImporting(false)
    }
  }

  const conn = testResult?.ok
    ? { text: '已连接', cls: 'text-emerald-600' }
    : testResult?.ok === false
      ? { text: '连接失败', cls: 'text-red-600' }
      : syncConfig?.hasToken
        ? { text: '未测试', cls: 'text-muted-foreground' }
        : { text: '未配置', cls: 'text-muted-foreground' }

  const configured = !!(syncConfig?.hasToken && syncConfig?.url && syncConfig?.user)

  return (
    <PageContainer className="mx-auto max-w-4xl">
      <PageHeader title="数据" description="坚果云同步备份、换机恢复与本地备份。" />

      {/* 云同步配置 */}
      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Database className="h-4 w-4" /> 云同步 · 坚果云 WebDAV
          <span className={cn('text-xs font-normal', conn.cls)}>{conn.text}</span>
        </h2>
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <div className="space-y-1">
            <Label>WebDAV 地址</Label>
            <Input
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://dav.jianguoyun.com/dav/"
              className="font-mono text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>账号</Label>
              <Input
                value={userDraft}
                onChange={(e) => setUserDraft(e.target.value)}
                placeholder="坚果云登录邮箱"
              />
            </div>
            <div className="space-y-1">
              <Label>应用密码</Label>
              <Input
                type="password"
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                placeholder={
                  syncConfig?.hasToken ? '已设置，留空不修改' : '坚果云「安全选项」生成的应用密码'
                }
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() =>
                void saveConfig().then((s) => {
                  if (s) toast.success('同步配置已保存')
                })
              }
            >
              {saving ? '保存中…' : '保存配置'}
            </Button>
            <Button size="sm" variant="outline" disabled={testing} onClick={() => void testConnection()}>
              {testing ? '测试中…' : '测试连接'}
            </Button>
          </div>
          {testResult ? (
            <p className={cn('text-xs', testResult.ok ? 'text-emerald-600' : 'text-red-600')}>
              {testResult.message}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            坚果云需在网页「安全选项 → 添加应用」生成应用专用密码（非登录密码）。应用密码用系统密钥串加密存储，不明文落盘。
          </p>
        </div>
      </section>

      {/* 自动备份 */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">自动备份</h2>
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <label className="flex cursor-pointer items-center gap-2.5">
            <Checkbox checked={enabledDraft} onCheckedChange={(v) => void toggleEnabled(Boolean(v))} />
            <span className="text-sm text-foreground">启用定时自动上传</span>
          </label>
          <div className="space-y-1">
            <Label>同步间隔</Label>
            <div className="inline-flex flex-wrap rounded-md bg-muted p-1">
              {INTERVAL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setIntervalDraft(opt.value)}
                  className={cn(
                    'rounded px-3 py-1 text-sm font-medium transition-colors',
                    intervalDraft === opt.value
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Label className="shrink-0">保留最近</Label>
            <Input
              type="number"
              min={1}
              value={keepDraft}
              onChange={(e) => setKeepDraft(Number(e.target.value))}
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">个历史备份</span>
          </div>
          <p className="text-xs text-muted-foreground">
            上次同步：
            {syncConfig?.lastSyncAt
              ? `${formatTime(syncConfig.lastSyncAt)} ${
                  syncConfig.lastResult === 'success'
                    ? '✓ 成功'
                    : syncConfig.lastResult === 'failed'
                      ? '✗ 失败'
                      : ''
                }`
              : '从未同步'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={uploading} onClick={() => void uploadNow()}>
              <CloudUpload className="h-4 w-4" />
              {uploading ? '上传中…' : '立即上传备份'}
            </Button>
          </div>
        </div>
      </section>

      {/* 云端恢复 */}
      <section className="space-y-2">
        <h2 className="flex items-center justify-between text-sm font-semibold text-foreground">
          <span>从云端恢复</span>
          <Button size="sm" variant="ghost" disabled={loadingList} onClick={() => void refreshList()}>
            <RefreshCw className={cn('h-4 w-4', loadingList && 'animate-spin')} />
            刷新列表
          </Button>
        </h2>
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          {backups === null ? (
            <p className="text-sm text-muted-foreground">正在读取云端列表…</p>
          ) : backups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {configured
                ? '还没有云端备份，先点「立即上传备份」。'
                : '请先在上方配置账号与应用密码并测试连接。'}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {backups.map((b) => (
                <li key={b.name} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-foreground">{formatTime(b.exportedAt)}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatBytes(b.sizeBytes)} · 事项 {b.itemCount ?? '—'}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={restoring !== null}
                    onClick={() => setPendingRestore(b)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    恢复
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={restoring !== null}
                    onClick={() => setPendingDelete(b)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 本地备份 */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">本地备份</h2>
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

      {/* 恢复二次确认 */}
      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(o) => !o && !restoring && setPendingRestore(null)}
        title="确认从云端恢复？"
        description={
          pendingRestore
            ? `将用「${formatTime(pendingRestore.exportedAt)}」的备份替换当前全部本地数据。\n\n当前数据无法自动恢复，除非你已导出过备份。`
            : undefined
        }
        confirmText={restoring ? '恢复中…' : '覆盖恢复'}
        danger
        onConfirm={() => {
          if (!restoring) void confirmRestore()
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="确认删除云端备份？"
        description={
          pendingDelete
            ? `将永久删除「${formatTime(pendingDelete.exportedAt)}」的云端备份。\n\n删除后无法恢复。`
            : undefined
        }
        confirmText="删除备份"
        danger
        onConfirm={() => {
          if (pendingDelete) void removeBackup(pendingDelete.name)
        }}
      />

      {/* 本地导入二次确认 */}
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
