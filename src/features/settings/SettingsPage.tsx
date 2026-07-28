import { useEffect, useMemo, useState } from 'react'
import { Trash2, Tag as TagIcon } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty } from '@/components/ui/empty'
import { Checkbox } from '@/components/ui/checkbox'
import { useTags, useCreateTag, useUpdateTag, useDeleteTag } from '@/lib/query/taxonomy'
import { isIpcError } from '@/lib/query/items'
import { toast } from '@/stores/toastStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useThemeStore } from '@/stores/themeStore'
import { BrandMark } from '@/components/brand/BrandMark'
import { BRAND } from '@/lib/brand'
import { cn } from '@/lib/utils/cn'
import type { Tag } from '@/types'
import type { UpdateStatus } from '@/types/electron'

function TagRow({ tag }: { tag: Tag }) {
  const update = useUpdateTag()
  const remove = useDeleteTag()
  const [name, setName] = useState(tag.name)

  useEffect(() => setName(tag.name), [tag.name])

  const commit = () => {
    const trimmed = name.trim()
    if (trimmed && trimmed !== tag.name) {
      update.mutate(
        { id: tag.id, patch: { name: trimmed } },
        {
          onError: (e: unknown) => toast.error('重命名失败', isIpcError(e) ? e.message : undefined)
        }
      )
    } else {
      setName(tag.name)
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-card p-2">
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="h-8 flex-1"
      />
      <input
        type="color"
        value={tag.color}
        onChange={(e) => update.mutate({ id: tag.id, patch: { color: e.target.value } })}
        className="h-8 w-9 cursor-pointer rounded border border-border bg-card p-0.5"
        title="标签颜色"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => remove.mutate(tag.id)}
        title="删除标签"
      >
        <Trash2 className="h-4 w-4 text-danger" />
      </Button>
    </div>
  )
}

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
  const { data: tags = [], isLoading } = useTags()
  const create = useCreateTag()
  const [name, setName] = useState('')
  const [color, setColor] = useState('#64748b')
  const [appVersion, setAppVersion] = useState('')
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' })
  const [checkingUpdate, setCheckingUpdate] = useState(false)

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

  const add = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    create.mutate(
      { name: trimmed, color },
      {
        onSuccess: () => {
          setName('')
          toast.success('已添加标签')
        },
        onError: (e: unknown) => toast.error('添加失败', isIpcError(e) ? e.message : undefined)
      }
    )
  }

  return (
    <PageContainer className="mx-auto max-w-2xl">
      <PageHeader
        title="设置"
        description="管理偏好与标签。分类请在「分类」页管理。"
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

      <section className="space-y-3">
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label>新增标签</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
              placeholder="如：效率、运维、内部管理"
            />
          </div>
          <div className="space-y-1.5">
            <Label>颜色</Label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-12 cursor-pointer rounded border border-border bg-card p-1"
            />
          </div>
          <Button onClick={add}>添加</Button>
        </div>

        <div className="space-y-2">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
          ) : tags.length === 0 ? (
            <Empty
              icon={<TagIcon className="h-6 w-6" />}
              title="还没有标签"
              description="添加标签后，可在编辑事项时为它打标。"
            />
          ) : (
            tags.map((tag) => <TagRow key={tag.id} tag={tag} />)
          )}
        </div>
      </section>
    </PageContainer>
  )
}
