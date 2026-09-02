// 前端契约类型。与 src/schemas 的 Zod 定义、doc/design/设计文档.md 的 IPC DTO 一一对应。

export type ItemKind = 'note' | 'todo'

/** 四象限：q1 重要紧急 / q2 重要不紧急 / q3 紧急不重要 / q4 不重要不紧急 */
export type Quadrant = 'q1' | 'q2' | 'q3' | 'q4'

/** 重复规则 */
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Tag {
  id: string
  name: string
  color: string
  sortOrder: number
}

export interface Category {
  id: string
  name: string
  color: string
  icon: string
  description: string
  sortOrder: number
}

export interface Item {
  id: string
  content: string
  kind: ItemKind
  /** 仅 kind='todo' 有意义；note 恒为 null */
  quadrant: Quadrant | null
  dueAt: string | null
  doneAt: string | null
  createdAt: string
  updatedAt: string
  archivedAt: string | null
  remindAt?: string | null
  remindedAt?: string | null
  pinnedAt?: string | null
  sortOrder?: number
  recurrence?: Recurrence | string
  /** 计划所属周的周一（YYYY-MM-DD）；空表示未计划。 */
  plannedForWeek?: string | null
  /** 待办执行进度，仅支持 0、25、50、75、100。 */
  progress?: number
  /** 标记完成前的进度；仅用于取消完成时恢复。 */
  progressBeforeCompletion?: number | null
  tagIds: string[]
  categoryIds: string[]
}

export type ActivityEventType = 'created' | 'progressChanged' | 'completed' | 'reopened'

/** 时间轴活动：活动字段是历史快照，item 是事项当前状态。 */
export interface ActivityEntry {
  id: string
  itemId: string
  eventType: ActivityEventType
  occurredAt: string
  contentSnapshot: string
  fromProgress?: number | null
  toProgress?: number | null
  item: Item
}

export interface ActivityEvent {
  id: string
  itemId: string
  eventType: ActivityEventType
  occurredAt: string
  contentSnapshot: string
  fromProgress?: number | null
  toProgress?: number | null
}

export interface ActivityQuery {
  archiveScope?: 'active' | 'archived' | 'all'
  eventType?: ActivityEventType | 'all'
  from?: string
  to?: string
  limit?: number
  offset?: number
}

export interface ActivityListResult {
  activities: ActivityEntry[]
  total: number
  limit: number
  offset: number
  hasMore: boolean
}

export type ItemDoneFilter = 'all' | 'open' | 'done'

export interface ItemQuery {
  kind: ItemKind | 'all'
  quadrant: Quadrant | 'all'
  categoryId: string | 'all'
  tagId: string | 'all'
  keyword: string
  done: ItemDoneFilter
  archived: boolean
  /** 优先于 archived 布尔；空则回退 archived。active|archived|all */
  archiveScope?: 'active' | 'archived' | 'all' | ''
  /** default|created|due|done */
  sortBy?: 'default' | 'created' | 'due' | 'done'
  /** 分页大小；0 表示不限制。最大 200（后端兜底） */
  limit?: number
  /** 分页偏移 */
  offset?: number
  /** 截止日起始（含），ISO 或 YYYY-MM-DD */
  dueFrom?: string
  /** 截止日结束（含），ISO 或 YYYY-MM-DD */
  dueTo?: string
  /** 创建时间起始（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日起算 */
  createdFrom?: string
  /** 创建时间结束（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日终算 */
  createdTo?: string
  /** 完成时间起始（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日起算 */
  doneFrom?: string
  /** 完成时间结束（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日终算 */
  doneTo?: string
}

/** item.list 分页结果。与后端 ItemListResultDto 对齐。 */
export interface ItemListResult {
  items: Item[]
  total: number
  limit: number
  offset: number
  hasMore: boolean
}

export interface CategoryDetail {
  category: Category
  items: Item[]
  /** 该分类下事项用到的标签（用于二次筛选） */
  tags: Tag[]
}

/** 应用偏好（随备份导出 / 导入还原） */
export interface AppSettings {
  continueCapture?: boolean
  theme?: 'light' | 'dark'
  globalShortcut?: string
}

/** 逻辑备份内容（ZIP 内各 JSON 汇总） */
export interface BackupFile {
  format: 'smartvault-backup' | string
  version: number
  exportedAt: string
  tags: Tag[]
  categories: Category[]
  items: Item[]
  activities: ActivityEvent[]
  settings?: AppSettings
}

/** data.exportZip 返回：ZIP 的 base64 与计数 */
export interface BackupZipPackage {
  fileName: string
  mimeType: string
  base64: string
  tagCount: number
  categoryCount: number
  itemCount: number
  activityCount: number
}

export interface ImportResult {
  mode: string
  tagCount: number
  categoryCount: number
  itemCount: number
  activityCount: number
  /** 备份内应用偏好（若有）；前端据此还原设置 */
  settings?: AppSettings
}

/** sync.listBackups / sync.uploadBackup 返回：云端一条备份的元信息 */
export interface BackupEntry {
  name: string
  exportedAt: string
  sizeBytes: number
  /** 上传后即时已知；历史列表因不下载文件而为 null */
  itemCount: number | null
}

export interface StatsSummary {
  totalItems: number
  noteCount: number
  todoCount: number
  openTodoCount: number
  doneTodoCount: number
  archivedCount: number
  overdueCount: number
  dueTodayCount: number
  completedTodayCount: number
  completedLast7Days: number
  createdLast7Days: number
  byQuadrant: Record<string, number>
  topTags: { id: string; name: string; color: string; count: number }[]
  topCategories: { id: string; name: string; icon: string; color: string; count: number }[]
}
