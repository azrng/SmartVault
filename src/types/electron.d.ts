export {}

declare global {
  interface Window {
    ipc: {
      invoke: (method: string, payload?: unknown) => Promise<unknown>
      notify: (payload: { title?: string; body?: string }) => Promise<boolean>
      onOpenCapture: (cb: () => void) => () => void
    }
  }
}
