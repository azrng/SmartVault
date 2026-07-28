import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** 用户偏好设置（持久化到 localStorage） */
interface SettingsState {
  /** 是否启用 Windows 原生通知（今日/逾期待办提醒） */
  notificationsEnabled: boolean
  setNotificationsEnabled: (value: boolean) => void
  /** 快速记录成功后是否继续下一条 */
  continueCapture: boolean
  setContinueCapture: (value: boolean) => void
  /** 是否已完成首次引导 */
  onboardingDone: boolean
  setOnboardingDone: (value: boolean) => void
  /** 上次备份时间 ISO */
  lastBackupAt: string | null
  setLastBackupAt: (value: string | null) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      notificationsEnabled: true,
      setNotificationsEnabled: (value) => set({ notificationsEnabled: value }),
      continueCapture: false,
      setContinueCapture: (value) => set({ continueCapture: value }),
      onboardingDone: false,
      setOnboardingDone: (value) => set({ onboardingDone: value }),
      lastBackupAt: null,
      setLastBackupAt: (value) => set({ lastBackupAt: value })
    }),
    { name: 'smartvault:settings' }
  )
)
