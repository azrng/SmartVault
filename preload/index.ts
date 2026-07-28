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
  }
})
