import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** 用户偏好设置（持久化到 localStorage） */
interface SettingsState {
  /** 是否启用 Windows 原生通知（今日/逾期待办提醒） */
  notificationsEnabled: boolean
  setNotificationsEnabled: (value: boolean) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      notificationsEnabled: true,
      setNotificationsEnabled: (value) => set({ notificationsEnabled: value })
    }),
    { name: 'smartvault:settings' }
  )
)
