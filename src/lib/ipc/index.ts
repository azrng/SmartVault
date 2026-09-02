import type {
  ActivityListResult,
  ActivityQuery,
  AppSettings,
  BackupEntry,
  BackupFile,
  BackupZipPackage,
  Category,
  CategoryDetail,
  ImportResult,
  Item,
  ItemListResult,
  ItemQuery,
  Quadrant,
  StatsSummary,
  Tag
} from '@/types'
import { IPC_METHODS } from './generated-contract'
import type { SidecarMethod, SidecarParams, SidecarResult } from './generated-contract'
import { activityQuerySchema } from '@/schemas/activity'

/**
 * 前端统一 IPC 调用层。方法命名与 doc/design/设计文档.md 的 JSON-RPC method 对齐。
 *
 * 阶段 2：经 window.ipc.invoke → Electron 主进程 → .NET sidecar（SQLite）。
 * 错误以 { code, message } 形式 reject，由调用方用 isIpcError 判断。
 */

export interface IpcError {
  code: string
  message: string
}

const IPC_ERROR_PREFIX = `Error invoking remote method 'sidecar:invoke': `

/**
 * 统一 IPC 调用入口。Electron 会把主进程抛出的错误包成 Error（message 带
 * "Error invoking remote method '...': " 前缀，并剥离自定义属性）。
 * 这里归一化为稳定的 { code, message }，让各调用方拿到干净 message。
 */
const call = <M extends SidecarMethod>(method: M, params?: unknown): Promise<SidecarResult<M>> =>
  window.ipc.invoke(method, params as SidecarParams<M>).catch((e: unknown) => {
    const raw = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
    const message = raw.startsWith(IPC_ERROR_PREFIX) ? raw.slice(IPC_ERROR_PREFIX.length) : raw
    return Promise.reject({ code: 'ipc_error', message: message || '请求失败' } satisfies IpcError)
  })

export interface CreateItemPayload {
  content: string
  kind: 'note' | 'todo'
  quadrant?: Quadrant | null
  dueAt?: string | null
  remindAt?: string | null
  recurrence?: string | null
  progress?: number
  tagIds?: string[]
  categoryIds?: string[]
  createdAt?: string | null
}

export const ipc = {
  item: {
    list: (query: ItemQuery): Promise<ItemListResult> =>
      call(IPC_METHODS.item.list, query) as Promise<ItemListResult>,
    create: (payload: CreateItemPayload): Promise<Item> =>
      call(IPC_METHODS.item.create, payload) as Promise<Item>,
    update: (
      id: string,
      patch: {
        content?: string
        dueAt?: string | null
        remindAt?: string | null
        recurrence?: string | null
        tagIds?: string[]
        categoryIds?: string[]
        createdAt?: string | null
      }
    ): Promise<Item> => call(IPC_METHODS.item.update, { id, ...patch }) as Promise<Item>,
    convert: (id: string, targetKind: 'note' | 'todo', quadrant?: Quadrant | null): Promise<Item> =>
      call(IPC_METHODS.item.convert, { id, targetKind, quadrant: quadrant ?? null }) as Promise<Item>,
    moveQuadrant: (id: string, quadrant: Quadrant): Promise<Item> =>
      call(IPC_METHODS.item.moveQuadrant, { id, quadrant }) as Promise<Item>,
    toggleDone: (id: string, done: boolean): Promise<Item> =>
      call(IPC_METHODS.item.toggleDone, { id, done }) as Promise<Item>,
    setProgress: (id: string, progress: number): Promise<Item> =>
      call(IPC_METHODS.item.setProgress, { id, progress }) as Promise<Item>,
    archive: (id: string, archived: boolean): Promise<Item> =>
      call(IPC_METHODS.item.archive, { id, archived }) as Promise<Item>,
    delete: (id: string): Promise<void> =>
      call(IPC_METHODS.item.delete, { id }) as unknown as Promise<void>,
    setPinned: (id: string, pinned: boolean): Promise<Item> =>
      call(IPC_METHODS.item.setPinned, { id, pinned }) as Promise<Item>,
    batch: (payload: {
      ids: string[]
      action: string
      quadrant?: string
      tagIds?: string[]
    }): Promise<unknown> => call(IPC_METHODS.item.batch, payload),
    listDueReminders: (): Promise<Item[]> =>
      call(IPC_METHODS.item.listDueReminders) as Promise<Item[]>,
    markReminded: (id: string): Promise<void> =>
      call(IPC_METHODS.item.markReminded, { id }) as unknown as Promise<void>,
    listWeekPlan: (weekStart: string): Promise<Item[]> =>
      call(IPC_METHODS.item.listWeekPlan, { weekStart }) as Promise<Item[]>,
    setWeekPlan: (id: string, weekStart: string | null): Promise<Item> =>
      call(IPC_METHODS.item.setWeekPlan, { id, weekStart }) as Promise<Item>
  },
  tag: {
    list: (): Promise<Tag[]> => call(IPC_METHODS.tag.list) as Promise<Tag[]>,
    create: (name: string, color: string): Promise<Tag> =>
      call(IPC_METHODS.tag.create, { name, color }) as Promise<Tag>,
    update: (id: string, patch: { name?: string; color?: string }): Promise<Tag> =>
      call(IPC_METHODS.tag.update, { id, ...patch }) as Promise<Tag>,
    remove: (id: string): Promise<void> =>
      call(IPC_METHODS.tag.remove, { id }) as unknown as Promise<void>,
    reorder: (orderedIds: string[]): Promise<void> =>
      call(IPC_METHODS.tag.reorder, { orderedIds }) as unknown as Promise<void>
  },
  category: {
    list: (): Promise<Category[]> => call(IPC_METHODS.category.list) as Promise<Category[]>,
    create: (payload: {
      name: string
      color: string
      icon?: string
      description?: string
    }): Promise<Category> => call(IPC_METHODS.category.create, payload) as Promise<Category>,
    update: (
      id: string,
      patch: { name?: string; color?: string; icon?: string; description?: string }
    ): Promise<Category> => call(IPC_METHODS.category.update, { id, ...patch }) as Promise<Category>,
    remove: (id: string): Promise<void> =>
      call(IPC_METHODS.category.remove, { id }) as unknown as Promise<void>,
    detail: (id: string): Promise<CategoryDetail> =>
      call(IPC_METHODS.category.detail, { id }) as Promise<CategoryDetail>,
    reorder: (orderedIds: string[]): Promise<void> =>
      call(IPC_METHODS.category.reorder, { orderedIds }) as unknown as Promise<void>
  },
  timeline: {
    list: (query: ActivityQuery = {}): Promise<ActivityListResult> =>
      call(IPC_METHODS.timeline.list, activityQuerySchema.parse({
        archiveScope: 'all',
        eventType: 'all',
        ...query
      })) as Promise<ActivityListResult>
  },
  data: {
    export: (settings?: AppSettings): Promise<BackupFile> =>
      call(IPC_METHODS.data.export, { settings }) as Promise<BackupFile>,
    exportZip: (settings?: AppSettings): Promise<BackupZipPackage> =>
      call(IPC_METHODS.data.exportZip, { settings }) as Promise<BackupZipPackage>,
    importReplace: (backup: BackupFile): Promise<ImportResult> =>
      call(IPC_METHODS.data.import, { mode: 'replace', backup }) as Promise<ImportResult>,
    importZipReplace: (base64: string): Promise<ImportResult> =>
      call(IPC_METHODS.data.importZip, { mode: 'replace', base64 }) as Promise<ImportResult>
  },
  stats: {
    summary: (): Promise<StatsSummary> => call(IPC_METHODS.stats.summary) as Promise<StatsSummary>
  },
  sync: {
    /** 测试 WebDAV 连接（凭据由主进程注入） */
    testConnection: (): Promise<{ ok: boolean; message: string }> =>
      call(IPC_METHODS.sync.testConnection) as Promise<{ ok: boolean; message: string }>,
    /** 导出当前数据并上传到云端，返回新备份条目 */
    uploadBackup: (): Promise<BackupEntry> =>
      call(IPC_METHODS.sync.uploadBackup) as Promise<BackupEntry>,
    /** 列出云端历史备份，按时间倒序 */
    listBackups: (): Promise<BackupEntry[]> =>
      call(IPC_METHODS.sync.listBackups) as Promise<BackupEntry[]>,
    /** 下载指定备份并全量覆盖导入本地 */
    restore: (name: string): Promise<ImportResult> =>
      call(IPC_METHODS.sync.restore, { name }) as Promise<ImportResult>,
    /** 删除指定云端备份 */
    deleteBackup: (name: string): Promise<{ ok: boolean }> =>
      call(IPC_METHODS.sync.deleteBackup, { name }) as Promise<{ ok: boolean }>
  }
}

export type Ipc = typeof ipc
