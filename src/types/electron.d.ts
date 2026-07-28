export {}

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

declare global {
  interface Window {
    ipc: {
      invoke: (method: string, payload?: unknown) => Promise<unknown>
      notify: (payload: { title?: string; body?: string }) => Promise<boolean>
      onOpenCapture: (cb: () => void) => () => void
      getAppVersion: () => Promise<string>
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
