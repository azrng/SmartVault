import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('ipc', {
  invoke: (method: string, payload?: unknown) => ipcRenderer.invoke('sidecar:invoke', method, payload),
  notify: (payload: { title?: string; body?: string; itemId?: string }) =>
    ipcRenderer.invoke('notify', payload),
  notificationAction: (payload?: {
    itemId?: string
    action?: 'open' | 'dismiss' | 'complete' | 'snooze-10m' | 'snooze-tomorrow'
  }) => ipcRenderer.invoke('notification:action', payload),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggleMaximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  onOpenCapture: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('open-capture', handler)
    return () => ipcRenderer.removeListener('open-capture', handler)
  },
  onOpenItem: (cb: (payload: { id: string }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, payload: { id: string }) => cb(payload)
    ipcRenderer.on('open-item', handler)
    return () => ipcRenderer.removeListener('open-item', handler)
  },
  agent: (requestId: string, sessionId: string, message: string) =>
    ipcRenderer.invoke('ai:agent', { requestId, sessionId, message }),
  agentCancel: (requestId: string) => ipcRenderer.invoke('ai:agent:cancel', { requestId }),
  agentReset: (sessionId: string) => ipcRenderer.invoke('ai:agent:reset', { sessionId }),
  onAgentEvent: (
    cb: (e: {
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
    }) => void
  ) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      ev: {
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
    ) => cb(ev)
    ipcRenderer.on('ai:agent:event', handler)
    return () => ipcRenderer.removeListener('ai:agent:event', handler)
  },
  onAgentApproval: (cb: (e: { requestId: string; approvalId: string; tool: string; summary: string }) => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      ev: { requestId: string; approvalId: string; tool: string; summary: string }
    ) => cb(ev)
    ipcRenderer.on('ai:agent:approval', handler)
    return () => ipcRenderer.removeListener('ai:agent:approval', handler)
  },
  agentApprove: (requestId: string, approvalId: string, approved: boolean) =>
    ipcRenderer.invoke('ai:agent:approve', { requestId, approvalId, approved }),
  testAi: () => ipcRenderer.invoke('ai:test') as Promise<{ ok: boolean; message: string }>,
  getAppVersion: () => ipcRenderer.invoke('app:getVersion') as Promise<string>,
  getAppConfig: () => ipcRenderer.invoke('app:getConfig'),
  setAppConfig: (patch: { globalShortcut?: string; dataDir?: string }) =>
    ipcRenderer.invoke('app:setConfig', patch),
  setSyncConfig: (patch: {
    enabled?: boolean
    url?: string
    user?: string
    token?: string
    intervalMinutes?: number
    keepCount?: number
  }) => ipcRenderer.invoke('app:setSyncConfig', patch),
  setAiConfig: (patch: {
    baseUrl?: string
    apiKey?: string
    model?: string
    temperature?: number
    systemPrompt?: string
  }) => ipcRenderer.invoke('app:setAiConfig', patch),
  reportSettings: (s: { notificationsEnabled: boolean; continueCapture: boolean; theme: string }) =>
    ipcRenderer.invoke('app:reportSettings', s),
  pickDataDir: () => ipcRenderer.invoke('app:pickDataDir') as Promise<string | null>,
  relaunchApp: () => ipcRenderer.invoke('app:relaunch') as Promise<void>,
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install') as Promise<boolean>,
  onUpdateStatus: (cb: (status: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: unknown) => cb(status)
    ipcRenderer.on('update:status', handler)
    return () => ipcRenderer.removeListener('update:status', handler)
  },
  saveTextFile: (payload: {
    defaultPath?: string
    content: string
    filters?: { name: string; extensions: string[] }[]
  }) => ipcRenderer.invoke('dialog:saveText', payload) as Promise<string | null>,
  openTextFile: (payload?: { filters?: { name: string; extensions: string[] }[] }) =>
    ipcRenderer.invoke('dialog:openText', payload) as Promise<{ filePath: string; content: string } | null>,
  saveBase64File: (payload: {
    defaultPath?: string
    base64: string
    filters?: { name: string; extensions: string[] }[]
  }) => ipcRenderer.invoke('dialog:saveBase64', payload) as Promise<string | null>,
  openBase64File: (payload?: { filters?: { name: string; extensions: string[] }[] }) =>
    ipcRenderer.invoke('dialog:openBase64', payload) as Promise<{ filePath: string; base64: string } | null>
})
