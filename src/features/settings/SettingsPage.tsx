import { useEffect, useMemo, useState } from 'react'
import { FolderOpen, Keyboard, Sparkles } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/stores/toastStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useThemeStore } from '@/stores/themeStore'
import { useInvalidateAppConfig } from '@/lib/query/config'
import { BrandMark } from '@/components/brand/BrandMark'
import { BRAND } from '@/lib/brand'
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
  const [appConfig, setAppConfig] = useState<AppConfigDto | null>(null)
  const [shortcutDraft, setShortcutDraft] = useState('CommandOrControl+K')
  const [dataDirDraft, setDataDirDraft] = useState('')
  const [aiBaseUrl, setAiBaseUrl] = useState('')
  const [aiApiKey, setAiApiKey] = useState('')
  const [aiModel, setAiModel] = useState('')
  const [aiTemperature, setAiTemperature] = useState(0.3)
  const [aiHasApiKey, setAiHasApiKey] = useState(false)
  const [aiSystemPrompt, setAiSystemPrompt] = useState('')
  const [testingAi, setTestingAi] = useState(false)
  const invalidateAppConfig = useInvalidateAppConfig()

  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled)
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled)
  const continueCapture = useSettingsStore((s) => s.continueCapture)
  const setContinueCapture = useSettingsStore((s) => s.setContinueCapture)
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)

  useEffect(() => {
    void window.ipc.getAppVersion().then(setAppVersion).catch(() => setAppVersion(''))
    void window.ipc.getAppConfig().then((c) => {
      setAppConfig(c)
      setShortcutDraft(c.globalShortcut || 'CommandOrControl+K')
      setDataDirDraft(c.dataDir || c.resolvedDataDir || '')
      setAiBaseUrl(c.ai?.baseUrl ?? '')
      setAiModel(c.ai?.model ?? '')
      setAiTemperature(c.ai?.temperature ?? 0.3)
      setAiHasApiKey(c.ai?.hasApiKey ?? false)
      setAiSystemPrompt(c.ai?.systemPrompt ?? '')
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

  const saveAi = async () => {
    const patch: {
      baseUrl?: string
      apiKey?: string
      model?: string
      temperature?: number
      systemPrompt?: string
    } = {
      baseUrl: aiBaseUrl.trim(),
      model: aiModel.trim(),
      temperature: aiTemperature,
      systemPrompt: aiSystemPrompt
    }
    // 仅当用户输入了新 apiKey 时才提交；留空保留原密钥
    if (aiApiKey !== '') patch.apiKey = aiApiKey
    try {
      const dto = await window.ipc.setAiConfig(patch)
      setAiHasApiKey(dto.hasApiKey)
      setAiApiKey('')
      invalidateAppConfig()
      toast.success('AI 配置已保存')
    } catch (e: unknown) {
      toast.error('保存失败', e instanceof Error ? e.message : undefined)
    }
  }

  const clearAiKey = async () => {
    try {
      const dto = await window.ipc.setAiConfig({ apiKey: '' })
      setAiHasApiKey(dto.hasApiKey)
      invalidateAppConfig()
      toast.success('API Key 已清除')
    } catch (e: unknown) {
      toast.error('清除失败', e instanceof Error ? e.message : undefined)
    }
  }

  const testAi = async () => {
    // 先保存当前草稿，确保测试用的是最新输入
    try {
      await saveAi()
    } catch {
      // saveAi 已 toast，继续测试
    }
    setTestingAi(true)
    try {
      const result = await window.ipc.testAi()
      if (result.ok) {
        toast.success('连接成功', result.message)
      } else {
        toast.error('连接失败', result.message)
      }
    } catch (e: unknown) {
      toast.error('连接失败', e instanceof Error ? e.message : undefined)
    } finally {
      setTestingAi(false)
    }
  }

  return (
    <PageContainer className="mx-auto max-w-2xl">
      <PageHeader title="设置" description="外观、通知、AI 智能体与应用信息。" />

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">通用</TabsTrigger>
          <TabsTrigger value="ai">AI 智能体</TabsTrigger>
          <TabsTrigger value="about">关于</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-4 space-y-6">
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
        </TabsContent>

        <TabsContent value="ai" className="mt-4 space-y-6">
          <section className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="h-4 w-4" /> AI 智能体
            </h2>
            <div className="space-y-3 rounded-md border border-border bg-card p-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Base Url（OpenAI 兼容）</Label>
                <Input
                  value={aiBaseUrl}
                  onChange={(e) => setAiBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  API Key{aiHasApiKey ? '（已设置）' : ''}
                </Label>
                <Input
                  type="password"
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder={aiHasApiKey ? '留空则保留原密钥' : 'sk-…'}
                  className="font-mono text-sm"
                />
                {aiHasApiKey ? (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                    onClick={() => void clearAiKey()}
                  >
                    清除已保存的 API Key
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">模型</Label>
                  <Input
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="gpt-4o-mini"
                    className="font-mono text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">温度（低 = 更稳定）</Label>
                  <Select value={String(aiTemperature)} onValueChange={(v) => setAiTemperature(Number(v))}>
                    <SelectTrigger className="w-full bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 0.2, 0.3, 0.5, 0.7, 1].map((t) => (
                        <SelectItem key={t} value={String(t)}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => void saveAi()}>
                  保存
                </Button>
                <Button size="sm" variant="ghost" disabled={testingAi} onClick={() => void testAi()}>
                  {testingAi ? '测试中…' : '测试连接'}
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">智匣 Agent 系统提示词（可选）</Label>
                <Textarea
                  value={aiSystemPrompt}
                  onChange={(e) => setAiSystemPrompt(e.target.value)}
                  placeholder="留空则使用智匣内置默认（事项助手：创建/查询/完成/整理事项）。可自定义 Agent 的人设与行为。"
                  className="min-h-[96px] text-sm"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                智匣 Agent 对话页使用上面的模型；API Key 加密存储，不出本机。
              </p>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="about" className="mt-4 space-y-6">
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
        </TabsContent>
      </Tabs>
    </PageContainer>
  )
}
