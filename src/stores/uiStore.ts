import { create } from 'zustand'

/** 纯客户端 UI 状态 */
interface UiState {
  captureOpen: boolean
  /** 打开编辑的事项 id（通知定位 / 时间轴跳转） */
  focusItemId: string | null
  selectionMode: boolean
  selectedIds: string[]
  openCapture: () => void
  closeCapture: () => void
  toggleCapture: () => void
  focusItem: (id: string | null) => void
  setSelectionMode: (on: boolean) => void
  toggleSelected: (id: string) => void
  clearSelection: () => void
  selectAll: (ids: string[]) => void
}

export const useUiStore = create<UiState>((set, get) => ({
  captureOpen: false,
  focusItemId: null,
  selectionMode: false,
  selectedIds: [],
  openCapture: () => set({ captureOpen: true }),
  closeCapture: () => set({ captureOpen: false }),
  toggleCapture: () => set((state) => ({ captureOpen: !state.captureOpen })),
  focusItem: (id) => set({ focusItemId: id }),
  setSelectionMode: (on) => set({ selectionMode: on, selectedIds: on ? get().selectedIds : [] }),
  toggleSelected: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id]
    })),
  clearSelection: () => set({ selectedIds: [], selectionMode: false }),
  selectAll: (ids) => set({ selectedIds: ids, selectionMode: true })
}))
