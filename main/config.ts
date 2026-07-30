import { app, safeStorage } from 'electron'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join, normalize, resolve } from 'node:path'

/** 坚果云 WebDAV 同步配置（应用密码以 safeStorage 密文存储，不明文落盘）。 */
export interface SyncConfig {
  /** 是否启用定时自动上传 */
  enabled: boolean
  /** WebDAV 服务地址 */
  url: string
  /** 账号 */
  user: string
  /** 应用密码的 safeStorage 密文（base64）；空表示未设置 */
  tokenCipher: string
  /** 自动上传间隔（分钟） */
  intervalMinutes: number
  /** 云端保留的最近备份数量 */
  keepCount: number
  /** 上次同步时间 ISO；空表示从未同步 */
  lastSyncAt: string
  /** 上次同步结果：success | failed | '' */
  lastResult: string
}

/** AI 智能体配置（apiKey 以 safeStorage 密文存储，不明文落盘）。 */
export interface AiConfig {
  /** OpenAI 兼容服务基地址，如 https://api.openai.com/v1 */
  baseUrl: string
  /** API Key 的 safeStorage 密文（base64）；空表示未设置 */
  apiKeyCipher: string
  /** 模型名，如 gpt-4o-mini */
  model: string
  /** 采样温度；较低值保证输出稳定相近 */
  temperature: number
  /** 智匣 Agent 自定义系统提示词；空则使用内置默认 */
  systemPrompt: string
}

export interface AppConfig {
  /** 全局快捷键，Electron accelerator 格式 */
  globalShortcut: string
  /** 自定义数据目录；空则使用默认 %LOCALAPPDATA%/SmartVault */
  dataDir: string
  /** 坚果云同步配置 */
  sync: SyncConfig
  /** AI 智能体配置 */
  ai: AiConfig
}

export interface MigrateDataDirResult {
  migrated: boolean
  fromDir: string
  toDir: string
  copied: string[]
  backedUp: string[]
  message: string
}

const DEFAULTS: AppConfig = {
  globalShortcut: 'CommandOrControl+K',
  dataDir: '',
  sync: {
    enabled: false,
    url: 'https://dav.jianguoyun.com/dav/',
    user: '',
    tokenCipher: '',
    intervalMinutes: 60,
    keepCount: 10,
    lastSyncAt: '',
    lastResult: ''
  },
  ai: {
    baseUrl: '',
    apiKeyCipher: '',
    model: '',
    temperature: 0.3,
    systemPrompt: ''
  }
}

const DB_BASENAME = 'smartvault.db'
/** SQLite 可能存在的附属文件 */
const DB_SIDE_FILES = ['smartvault.db-wal', 'smartvault.db-shm', 'smartvault.db-journal']

function configPath(): string {
  return join(app.getPath('userData'), 'app-config.json')
}

export function loadAppConfig(): AppConfig {
  // 始终返回独立的 sync / ai 对象，避免外部修改污染 DEFAULTS
  const withClone = (c: AppConfig): AppConfig => ({ ...c, sync: { ...c.sync }, ai: { ...c.ai } })
  try {
    const p = configPath()
    if (!existsSync(p)) return withClone(DEFAULTS)
    const raw = JSON.parse(readFileSync(p, 'utf8')) as Partial<AppConfig>
    return {
      globalShortcut: raw.globalShortcut || DEFAULTS.globalShortcut,
      dataDir: raw.dataDir ?? '',
      sync: { ...DEFAULTS.sync, ...(raw.sync ?? {}) },
      ai: { ...DEFAULTS.ai, ...(raw.ai ?? {}) }
    }
  } catch {
    return withClone(DEFAULTS)
  }
}

export function saveAppConfig(patch: Partial<AppConfig>): AppConfig {
  const prev = loadAppConfig()
  // sync / ai 字段级合并，避免整体替换丢字段；tokenCipher / apiKeyCipher 等敏感字段由调用方加密后传入
  const next: AppConfig = {
    ...prev,
    ...patch,
    sync: patch.sync ? { ...prev.sync, ...patch.sync } : prev.sync,
    ai: patch.ai ? { ...prev.ai, ...patch.ai } : prev.ai
  }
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

function sameDir(a: string, b: string): boolean {
  try {
    return normalize(resolve(a)).toLowerCase() === normalize(resolve(b)).toLowerCase()
  } catch {
    return a === b
  }
}

/**
 * 将旧目录中的 smartvault.db（及 wal/shm）复制到新目录。
 * - 源无库：不复制，新目录空库由 sidecar 启动时创建
 * - 目标已有库：先备份为 .bak-时间戳，再复制（避免误覆盖）
 */
export function migrateDataDirectory(fromDir: string, toDir: string): MigrateDataDirResult {
  const from = resolve(fromDir)
  const to = resolve(toDir)
  const result: MigrateDataDirResult = {
    migrated: false,
    fromDir: from,
    toDir: to,
    copied: [],
    backedUp: [],
    message: ''
  }

  if (sameDir(from, to)) {
    result.message = '目录未变化，无需迁移'
    return result
  }

  if (!existsSync(to)) {
    mkdirSync(to, { recursive: true })
  }

  const sourceDb = join(from, DB_BASENAME)
  if (!existsSync(sourceDb)) {
    result.message = '原目录无数据库文件，将使用空库'
    return result
  }

  const filesToCopy = [DB_BASENAME, ...DB_SIDE_FILES].filter((name) =>
    existsSync(join(from, name))
  )

  for (const name of filesToCopy) {
    const src = join(from, name)
    const dest = join(to, name)
    if (existsSync(dest)) {
      try {
        if (statSync(dest).isFile()) {
          const bak = `${dest}.bak-${Date.now()}`
          renameSync(dest, bak)
          result.backedUp.push(bak)
        }
      } catch {
        /* 备份失败则仍尝试覆盖复制 */
      }
    }
    copyFileSync(src, dest)
    result.copied.push(name)
  }

  result.migrated = result.copied.length > 0
  result.message = result.migrated
    ? `已将 ${result.copied.length} 个数据文件迁移到新目录${
        result.backedUp.length ? `（原目标库已备份 ${result.backedUp.length} 个）` : ''
      }`
    : '未复制任何文件'
  return result
}

/** 用系统密钥串（safeStorage）加密明文，返回 base64 密文。空串原样返回。 */
export function encryptSecret(plain: string): string {
  if (!plain) return ''
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('系统密钥串不可用，无法加密存储应用密码')
  }
  return safeStorage.encryptString(plain).toString('base64')
}

/** 解密 safeStorage 密文；密文为空、系统不可用或损坏时返回空串（触发重新认证）。 */
export function decryptSecret(cipher: string): string {
  if (!cipher) return ''
  if (!safeStorage.isEncryptionAvailable()) return ''
  try {
    return safeStorage.decryptString(Buffer.from(cipher, 'base64'))
  } catch {
    return ''
  }
}

/** 渲染层上报的偏好（通知/快速记录继续/主题），用于云备份写入 settings.json。globalShortcut 由主进程自取。 */
export interface ReportedSettings {
  notificationsEnabled: boolean
  continueCapture: boolean
  theme: string
}

let reportedSettings: ReportedSettings | null = null
export function setReportedSettings(s: ReportedSettings): void {
  reportedSettings = s
}
export function getReportedSettings(): ReportedSettings | null {
  return reportedSettings
}
