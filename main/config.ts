import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface AppConfig {
  /** 全局快捷键，Electron accelerator 格式 */
  globalShortcut: string
  /** 自定义数据目录；空则使用默认 %LOCALAPPDATA%/SmartVault */
  dataDir: string
}

const DEFAULTS: AppConfig = {
  globalShortcut: 'CommandOrControl+K',
  dataDir: ''
}

function configPath(): string {
  return join(app.getPath('userData'), 'app-config.json')
}

export function loadAppConfig(): AppConfig {
  try {
    const p = configPath()
    if (!existsSync(p)) return { ...DEFAULTS }
    const raw = JSON.parse(readFileSync(p, 'utf8')) as Partial<AppConfig>
    return {
      globalShortcut: raw.globalShortcut || DEFAULTS.globalShortcut,
      dataDir: raw.dataDir ?? ''
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveAppConfig(patch: Partial<AppConfig>): AppConfig {
  const next = { ...loadAppConfig(), ...patch }
  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(configPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}

/** 实际数据目录（含默认） */
export function resolveDataDir(config = loadAppConfig()): string {
  if (config.dataDir?.trim()) return config.dataDir.trim()
  // 与 sidecar 默认一致：%LOCALAPPDATA%\SmartVault
  const base = process.env.LOCALAPPDATA || app.getPath('appData')
  return join(base, 'SmartVault')
}
