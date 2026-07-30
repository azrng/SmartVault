import { useEffect, useRef, useState } from 'react'
import { Plus, Send, Sparkles, Square } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Empty } from '@/components/ui/empty'
import { useAppConfig } from '@/lib/query/config'
import { useAgentStore } from '@/stores/agentStore'
import { cn } from '@/lib/utils/cn'

const TOOL_LABEL: Record<string, string> = {
  CreateItem: '创建事项',
  SearchItems: '搜索事项',
  CompleteItem: '完成事项',
  UpdateItem: '更新事项',
  ConvertItem: '转换类型',
  ArchiveItem: '归档事项',
  ListTags: '查看标签',
  ListCategories: '查看分类'
}

export function AgentPage() {
  const { data: appConfig } = useAppConfig()
  const aiConfigured = Boolean(
    appConfig?.ai?.baseUrl && appConfig?.ai?.model && appConfig?.ai?.hasApiKey
  )
  const { messages, isStreaming, pendingApproval, send, cancel, newConversation, respondApproval } = useAgentStore()
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const submit = () => {
    const text = input.trim()
    if (!text || isStreaming) return
    setInput('')
    send(text)
  }

  if (!aiConfigured) {
    return (
      <PageContainer className="mx-auto max-w-3xl">
        <PageHeader title="智匣 Agent" description="用自然语言创建、查询、完成与整理你的事项。" />
        <Empty
          title="未配置 AI"
          description="请先到「设置」页配置 AI 智能体（Base Url、API Key、模型）后回来。"
        />
      </PageContainer>
    )
  }

  return (
    <PageContainer className="mx-auto flex h-full max-w-3xl flex-col">
      <PageHeader
        title="智匣 Agent"
        description="用自然语言管理事项，例如「加个待办 喝水，标 重要不紧急，标签 健康」。"
        actions={
          <Button variant="ghost" size="sm" onClick={newConversation} disabled={isStreaming}>
            <Plus className="h-4 w-4" />
            新建对话
          </Button>
        }
      />

      {/* 消息区 */}
      <div className="flex-1 space-y-4 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <Empty
            title="和智匣说点什么"
            description="试试：把我昨天的想法整理成待办 / 我有哪些关于健康的待办 / 把「写周报」标记完成"
          />
        ) : (
          messages.map((m, i) => {
            const isLastAssistant = i === messages.length - 1 && m.role === 'assistant'
            const showThinking =
              isLastAssistant &&
              isStreaming &&
              !m.text &&
              !(m.tools && m.tools.length > 0) &&
              !m.reasoning
            return (
              <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] space-y-2 rounded-lg px-3.5 py-2.5 text-sm',
                    m.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-foreground'
                  )}
                >
                  {m.reasoning ? (
                    <details
                      open={!m.text}
                      className="group"
                    >
                      <summary className="cursor-pointer select-none text-xs text-muted-foreground hover:text-foreground">
                        {m.text ? '推理过程' : '思考中…'}
                      </summary>
                      <p className="mt-1 whitespace-pre-wrap border-l-2 border-border/60 pl-2 text-xs text-muted-foreground">
                        {m.reasoning}
                      </p>
                    </details>
                  ) : null}
                  {m.tools && m.tools.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tools.map((t, j) => (
                        <span
                          key={j}
                          className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground ring-1 ring-border"
                        >
                          <Sparkles className="h-3 w-3" />
                          {TOOL_LABEL[t.name ?? ''] ?? t.name}
                          {t.done ? ' ✓' : ' …'}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {m.text ? <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p> : null}
                  {showThinking ? <p className="text-xs text-muted-foreground">思考中…</p> : null}
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* 输入区 */}
      <div className="flex items-end gap-2">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder="输入消息，Enter 发送，Shift+Enter 换行…"
          className="max-h-40 min-h-[44px] resize-none"
          rows={1}
        />
        {isStreaming ? (
          <Button variant="outline" size="icon" onClick={cancel} title="停止">
            <Square className="h-4 w-4" />
          </Button>
        ) : (
          <Button size="icon" onClick={submit} disabled={!input.trim()} title="发送">
            <Send className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* 写工具审批弹窗 */}
      <Dialog
        open={!!pendingApproval}
        onOpenChange={(o) => {
          if (!o) respondApproval(false)
        }}
      >
        <DialogContent title="智匣请求执行操作">
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">
              工具：<span className="font-medium text-foreground">{pendingApproval?.tool}</span>
            </div>
            <p className="text-sm text-foreground">{pendingApproval?.summary}</p>
            <p className="text-xs text-muted-foreground">允许后才会真实执行该写操作。</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => respondApproval(false)}>
              拒绝
            </Button>
            <Button onClick={() => respondApproval(true)}>允许</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
