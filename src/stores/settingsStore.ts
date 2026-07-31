import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** 用户偏好设置（持久化到 localStorage） */
interface SettingsState {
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
      continueCapture: false,
      setContinueCapture: (value) => set({ continueCapture: value }),
      onboardingDone: false,
      setOnboardingDone: (value) => set({ onboardingDone: value }),
      lastBackupAt: null,
      setLastBackupAt: (value) => set({ lastBackupAt: value })
    }),
    {
      name: 'smartvault:settings',
      version: 1,
      migrate: (persisted) => {
        if (!persisted || typeof persisted !== 'object') return persisted
        const { notificationsEnabled: _legacy, ...settings } = persisted as Record<string, unknown>
        return settings
      }
    }
  )
)
