import { create } from 'zustand'

/** 纯客户端 UI 状态：快速记录弹窗开关 */
interface UiState {
  captureOpen: boolean
  openCapture: () => void
  closeCapture: () => void
  toggleCapture: () => void
}

export const useUiStore = create<UiState>((set) => ({
  captureOpen: false,
  openCapture: () => set({ captureOpen: true }),
  closeCapture: () => set({ captureOpen: false }),
  toggleCapture: () => set((state) => ({ captureOpen: !state.captureOpen }))
}))
