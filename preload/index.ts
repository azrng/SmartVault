import { contextBridge, ipcRenderer } from 'electron'

/**
 * 阶段 1：渲染层使用本地 mock 数据，不实际调用 window.ipc。
 * 阶段 2：渲染层 lib/ipc 改为调用 window.ipc.invoke('<method>', payload)，
 *         主进程转发到 .NET sidecar。此处契约提前暴露，便于平滑切换。
 */
contextBridge.exposeInMainWorld('ipc', {
  // 统一经主进程转发到 .NET sidecar（JSON-RPC over stdio）
  invoke: (method: string, payload?: unknown) => ipcRenderer.invoke('sidecar:invoke', method, payload),
  notify: (payload: { title?: string; body?: string }) => ipcRenderer.invoke('notify', payload),
  // 全局快捷键触发时，主进程通知渲染层打开快速记录
  onOpenCapture: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('open-capture', handler)
    return () => ipcRenderer.removeListener('open-capture', handler)
  },
  // 应用版本与自动更新
  getAppVersion: () => ipcRenderer.invoke('app:getVersion') as Promise<string>,
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install') as Promise<boolean>,
  onUpdateStatus: (cb: (status: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: unknown) => cb(status)
    ipcRenderer.on('update:status', handler)
    return () => ipcRenderer.removeListener('update:status', handler)
  },
  // 本地文件对话框（导入导出）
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
