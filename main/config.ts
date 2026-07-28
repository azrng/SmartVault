import { app } from 'electron'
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

export interface AppConfig {
  /** 全局快捷键，Electron accelerator 格式 */
  globalShortcut: string
  /** 自定义数据目录；空则使用默认 %LOCALAPPDATA%/SmartVault */
  dataDir: string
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
  dataDir: ''
}

const DB_BASENAME = 'smartvault.db'
/** SQLite 可能存在的附属文件 */
const DB_SIDE_FILES = ['smartvault.db-wal', 'smartvault.db-shm', 'smartvault.db-journal']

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
