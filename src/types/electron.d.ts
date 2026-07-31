export {}

import type { SidecarMethod, SidecarParams, SidecarResult } from '@/lib/ipc/generated-contract'

/** 与 main/updater.ts 的 UpdateStatus 对齐 */
export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'disabled'; message: string }
  | { state: 'checking' }
  | { state: 'available'; version: string }
  | { state: 'not-available'; version: string }
  | { state: 'downloading'; percent: number; transferred: number; total: number }
  | { state: 'downloaded'; version: string }
  | { state: 'error'; message: string }

export interface MigrateDataDirResult {
  migrated: boolean
  fromDir: string
  toDir: string
  copied: string[]
  backedUp: string[]
  message: string
}

/** 脱敏的同步配置（应用密码以 hasToken 暴露，不含密文） */
export interface SyncConfigDto {
  enabled: boolean
  url: string
  user: string
  intervalMinutes: number
  keepCount: number
  lastSyncAt: string
  lastResult: string
  hasToken: boolean
}

/** 脱敏的 AI 配置（apiKey 以 hasApiKey 暴露，不含密文） */
export interface AiConfigDto {
  baseUrl: string
  model: string
  temperature: number
  hasApiKey: boolean
  systemPrompt: string
}

export interface AppConfigDto {
  globalShortcut: string
  dataDir: string
  sync: SyncConfigDto
  ai: AiConfigDto
  resolvedDataDir: string
  currentShortcut?: string
  shortcutOk?: boolean
  migrate?: MigrateDataDirResult
  migrateError?: string
}

/** 智匣 Agent 一轮对话结果 */
export interface AgentResult {
  text: string
  sessionId: string
}

/** 智匣 Agent 流式事件（对齐组件规范：命名事件 + 组件增量） */
export interface AgentEvent {
  requestId: string
  event:
    | 'session_created'
    | 'thinking_started'
    | 'reasoning_delta'
    | 'message_delta'
    | 'tool_call'
    | 'tool_result'
    | 'completed'
    | 'error'
  sessionId?: string
  componentId?: string
  componentType?: string
  content?: string
  components?: { componentId: string; componentType: string; content: string }[]
  callId?: string
  name?: string
  args?: unknown
  result?: unknown
  code?: string
  message?: string
}

/** 智匣 Agent 写工具审批请求 */
export interface AgentApproval {
  requestId: string
  approvalId: string
  tool: string
  summary: string
}

declare global {
  interface Window {
    ipc: {
      invoke: <M extends SidecarMethod>(
        method: M,
        payload?: SidecarParams<M>
      ) => Promise<SidecarResult<M>>
      notify: (payload: { title?: string; body?: string; itemId?: string }) => Promise<boolean>
      notificationAction: (payload?: {
        itemId?: string
        action?: 'open' | 'dismiss' | 'complete' | 'snooze-10m' | 'snooze-tomorrow'
      }) => Promise<void>
      minimizeWindow: () => Promise<void>
      toggleMaximizeWindow: () => Promise<void>
      closeWindow: () => Promise<void>
      onOpenCapture: (cb: () => void) => () => void
      onOpenItem: (cb: (payload: { id: string }) => void) => () => void
      agent: (requestId: string, sessionId: string, message: string) => Promise<AgentResult>
      agentCancel: (requestId: string) => Promise<void>
      agentReset: (sessionId: string) => Promise<void>
      onAgentEvent: (cb: (e: AgentEvent) => void) => () => void
      onAgentApproval: (cb: (e: AgentApproval) => void) => () => void
      agentApprove: (requestId: string, approvalId: string, approved: boolean) => Promise<void>
      testAi: () => Promise<{ ok: boolean; message: string }>
      getAppVersion: () => Promise<string>
      getAppConfig: () => Promise<AppConfigDto>
      setAppConfig: (patch: {
        globalShortcut?: string
        dataDir?: string
      }) => Promise<AppConfigDto>
      setSyncConfig: (patch: {
        enabled?: boolean
        url?: string
        user?: string
        token?: string
        intervalMinutes?: number
        keepCount?: number
      }) => Promise<SyncConfigDto>
      setAiConfig: (patch: {
        baseUrl?: string
        apiKey?: string
        model?: string
        temperature?: number
        systemPrompt?: string
      }) => Promise<AiConfigDto>
      reportSettings: (s: {
        notificationsEnabled: boolean
        continueCapture: boolean
        theme: string
      }) => Promise<void>
      pickDataDir: () => Promise<string | null>
      relaunchApp: () => Promise<void>
      checkForUpdates: () => Promise<UpdateStatus>
      downloadUpdate: () => Promise<UpdateStatus>
      installUpdate: () => Promise<boolean>
      onUpdateStatus: (cb: (status: UpdateStatus) => void) => () => void
      saveTextFile: (payload: {
        defaultPath?: string
        content: string
        filters?: { name: string; extensions: string[] }[]
      }) => Promise<string | null>
      openTextFile: (payload?: {
        filters?: { name: string; extensions: string[] }[]
      }) => Promise<{ filePath: string; content: string } | null>
      saveBase64File: (payload: {
        defaultPath?: string
        base64: string
        filters?: { name: string; extensions: string[] }[]
      }) => Promise<string | null>
      openBase64File: (payload?: {
        filters?: { name: string; extensions: string[] }[]
      }) => Promise<{ filePath: string; base64: string } | null>
    }
  }
}
