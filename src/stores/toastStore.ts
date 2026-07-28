import { create } from 'zustand'

export type ToastVariant = 'default' | 'success' | 'error'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface Toast {
  id: string
  title: string
  description?: string
  variant: ToastVariant
  action?: ToastAction
  /** 默认 3200；带 action 时可更长 */
  durationMs?: number
}

interface ToastState {
  toasts: Toast[]
  push: (toast: Omit<Toast, 'id'>) => string
  dismiss: (id: string) => void
}

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (toast) => {
    const id = `toast_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }))
    const duration = toast.durationMs ?? (toast.action ? 6000 : 3200)
    setTimeout(() => {
      get().dismiss(id)
    }, duration)
    return id
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
}))

/** 组件外（如 mutation 错误处理）也能调用 */
export const toast = {
  show: (t: Omit<Toast, 'id'>) => useToastStore.getState().push(t),
  success: (title: string, description?: string, action?: ToastAction) =>
    useToastStore.getState().push({ title, description, variant: 'success', action }),
  error: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, variant: 'error' })
}
