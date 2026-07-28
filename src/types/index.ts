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
  tagIds: string[]
  categoryIds: string[]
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
}

export interface CategoryDetail {
  category: Category
  items: Item[]
  /** 该分类下事项用到的标签（用于二次筛选） */
  tags: Tag[]
}

/** 逻辑备份内容（ZIP 内各 JSON 汇总） */
export interface BackupFile {
  format: 'smartvault-backup' | string
  version: number
  exportedAt: string
  tags: Tag[]
  categories: Category[]
  items: Item[]
}

/** data.exportZip 返回：ZIP 的 base64 与计数 */
export interface BackupZipPackage {
  fileName: string
  mimeType: string
  base64: string
  tagCount: number
  categoryCount: number
  itemCount: number
}

export interface ImportResult {
  mode: string
  tagCount: number
  categoryCount: number
  itemCount: number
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
  completedLast7Days: number
  createdLast7Days: number
  byQuadrant: Record<string, number>
  topTags: { id: string; name: string; color: string; count: number }[]
  topCategories: { id: string; name: string; icon: string; color: string; count: number }[]
}
