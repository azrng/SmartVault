import type { Category, Item, ItemQuery, Tag } from '@/types'
import { createId } from '@/lib/utils/id'

/**
 * 阶段 1 本地 mock 数据层。
 * - 内存数组 + localStorage 持久化，刷新不丢；
 * - 形态与 doc/design/设计文档.md 的 IPC 契约一致，阶段 2 替换为真实 JSON-RPC 调用即可。
 */
const STORAGE_KEY = 'smartvault:mock:v1'

interface DbShape {
  items: Item[]
  tags: Tag[]
  categories: Category[]
}

function daysAgo(n: number, hour = 10): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

function seed(): DbShape {
  const tags: Tag[] = [
    { id: 'tag_eff', name: '效率', color: '#2563eb', sortOrder: 0 },
    { id: 'tag_ops', name: '运维', color: '#16a34a', sortOrder: 1 },
    { id: 'tag_mgmt', name: '内部管理', color: '#d97706', sortOrder: 2 },
    { id: 'tag_study', name: '学习', color: '#7c3aed', sortOrder: 3 }
  ]
  const categories: Category[] = [
    {
      id: 'cat_ai',
      name: 'AI 做的事情',
      color: '#2563eb',
      icon: '🤖',
      description: '用 AI 推进的各种项目，横跨效率、运维、内部管理',
      sortOrder: 0
    },
    {
      id: 'cat_life',
      name: '生活琐事',
      color: '#16a34a',
      icon: '🌿',
      description: '',
      sortOrder: 1
    }
  ]
  const items: Item[] = [
    {
      id: createId('item'),
      content: '评估几款 AI 代码审查工具，选一个接入流水线',
      kind: 'todo',
      quadrant: 'q2',
      dueAt: daysAgo(-2),
      doneAt: null,
      createdAt: daysAgo(0, 9),
      updatedAt: daysAgo(0, 9),
      archivedAt: null,
      tagIds: ['tag_eff'],
      categoryIds: ['cat_ai']
    },
    {
      id: createId('item'),
      content: '想法：用 AI 做一个日报生成器，自动汇总昨天提交',
      kind: 'note',
      quadrant: null,
      dueAt: null,
      doneAt: null,
      createdAt: daysAgo(0, 11),
      updatedAt: daysAgo(0, 11),
      archivedAt: null,
      tagIds: ['tag_eff'],
      categoryIds: ['cat_ai']
    },
    {
      id: createId('item'),
      content: '给运维脚本加自动告警，失败时通知到群',
      kind: 'todo',
      quadrant: 'q3',
      dueAt: null,
      doneAt: null,
      createdAt: daysAgo(1, 14),
      updatedAt: daysAgo(1, 14),
      archivedAt: null,
      tagIds: ['tag_ops'],
      categoryIds: ['cat_ai']
    },
    {
      id: createId('item'),
      content: '用 AI 重构内部管理后台，拆分臃肿的报表模块',
      kind: 'todo',
      quadrant: 'q2',
      dueAt: null,
      doneAt: daysAgo(1, 17),
      createdAt: daysAgo(2, 9),
      updatedAt: daysAgo(1, 17),
      archivedAt: null,
      tagIds: ['tag_mgmt'],
      categoryIds: ['cat_ai']
    },
    {
      id: createId('item'),
      content: '修复登录偶发闪退（高优先级）',
      kind: 'todo',
      quadrant: 'q1',
      dueAt: daysAgo(0, 18),
      doneAt: null,
      createdAt: daysAgo(0, 8),
      updatedAt: daysAgo(0, 8),
      archivedAt: null,
      tagIds: ['tag_mgmt'],
      categoryIds: []
    },
    {
      id: createId('item'),
      content: '买一包耶加雪菲咖啡豆',
      kind: 'note',
      quadrant: null,
      dueAt: null,
      doneAt: null,
      createdAt: daysAgo(2, 20),
      updatedAt: daysAgo(2, 20),
      archivedAt: null,
      tagIds: [],
      categoryIds: ['cat_life']
    },
    {
      id: createId('item'),
      content: '整理云盘里三年前的旧文件',
      kind: 'todo',
      quadrant: 'q4',
      dueAt: null,
      doneAt: null,
      createdAt: daysAgo(3, 15),
      updatedAt: daysAgo(3, 15),
      archivedAt: null,
      tagIds: [],
      categoryIds: ['cat_life']
    }
  ]
  return { items, tags, categories }
}

function load(): DbShape {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    if (raw) {
      const parsed = JSON.parse(raw) as DbShape
      if (parsed.items && parsed.tags && parsed.categories) return parsed
    }
  } catch {
    // 损坏数据回退到种子
  }
  const db = seed()
  save(db)
  return db
}

function save(db: DbShape): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch {
    // 忽略写入失败（如隐私模式）
  }
}

let db: DbShape = load()
function commit(): void {
  save(db)
}

function nowIso(): string {
  return new Date().toISOString()
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

// ---------------- items ----------------

export function listItems(query: ItemQuery): Item[] {
  const keyword = query.keyword.trim().toLowerCase()
  let result = db.items.filter((item) => {
    if (item.archivedAt !== null !== query.archived) return false
    if (query.kind !== 'all' && item.kind !== query.kind) return false
    if (query.quadrant !== 'all' && item.quadrant !== query.quadrant) return false
    if (query.categoryId !== 'all' && !item.categoryIds.includes(query.categoryId)) return false
    if (query.tagId !== 'all' && !item.tagIds.includes(query.tagId)) return false
    if (keyword && !item.content.toLowerCase().includes(keyword)) return false
    if (query.done === 'open' && item.doneAt !== null) return false
    if (query.done === 'done' && item.doneAt === null) return false
    return true
  })
  result = result.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return clone(result)
}

export function getItem(id: string): Item | null {
  const item = db.items.find((x) => x.id === id)
  return item ? clone(item) : null
}

interface CreatePayload {
  content: string
  kind: 'note' | 'todo'
  quadrant?: string | null
  dueAt?: string | null
  progress?: number
  tagIds?: string[]
  categoryIds?: string[]
  createdAt?: string
}

export function createItem(payload: CreatePayload): Item {
  const now = nowIso()
  const created = payload.createdAt ?? now
  const item: Item = {
    id: createId('item'),
    content: payload.content,
    kind: payload.kind,
    quadrant: payload.kind === 'todo' ? (payload.quadrant as Item['quadrant']) : null,
    dueAt: payload.dueAt ?? null,
    doneAt: null,
    progress: payload.kind === 'todo' ? (payload.progress ?? 0) : 0,
    progressBeforeCompletion: null,
    createdAt: created,
    updatedAt: now,
    archivedAt: null,
    tagIds: payload.tagIds ?? [],
    categoryIds: payload.categoryIds ?? []
  }
  db.items.unshift(item)
  commit()
  return clone(item)
}

export function updateItem(
  id: string,
  patch: Partial<Pick<Item, 'content' | 'dueAt' | 'tagIds' | 'categoryIds' | 'createdAt'>>
): Item | null {
  const item = db.items.find((x) => x.id === id)
  if (!item) return null
  if (patch.content !== undefined) item.content = patch.content
  if (patch.dueAt !== undefined) item.dueAt = patch.dueAt
  if (patch.tagIds !== undefined) item.tagIds = patch.tagIds
  if (patch.categoryIds !== undefined) item.categoryIds = patch.categoryIds
  if (patch.createdAt) item.createdAt = patch.createdAt
  item.updatedAt = nowIso()
  commit()
  return clone(item)
}

export function setProgress(id: string, progress: number): Item | null {
  const item = db.items.find((x) => x.id === id)
  if (!item || item.kind !== 'todo' || item.doneAt !== null) return null
  item.progress = progress
  item.updatedAt = nowIso()
  commit()
  return clone(item)
}

export function convertItem(
  id: string,
  targetKind: 'note' | 'todo',
  quadrant?: string | null
): Item | null {
  const item = db.items.find((x) => x.id === id)
  if (!item) return null
  item.kind = targetKind
  if (targetKind === 'todo') {
    item.quadrant = (quadrant as Item['quadrant']) ?? item.quadrant
    item.progress ??= 0
  } else {
    // todo → note：清空象限相关字段（doneAt 一并清，回退为未完成记录）
    item.quadrant = null
    item.dueAt = null
    item.doneAt = null
    item.progress = 0
    item.progressBeforeCompletion = null
  }
  item.updatedAt = nowIso()
  commit()
  return clone(item)
}

export function moveQuadrant(id: string, quadrant: Item['quadrant']): Item | null {
  const item = db.items.find((x) => x.id === id)
  if (!item) return null
  // 拖拽只对 todo 生效；note 拖入象限时先转 todo（Q10）
  if (item.kind === 'note') {
    item.kind = 'todo'
    item.progress = 0
    item.progressBeforeCompletion = null
  }
  item.quadrant = quadrant
  item.updatedAt = nowIso()
  commit()
  return clone(item)
}

export function toggleDone(id: string, done: boolean): Item | null {
  const item = db.items.find((x) => x.id === id)
  if (!item) return null
  item.doneAt = done ? nowIso() : null
  if (done) {
    item.progressBeforeCompletion = item.progress && item.progress < 100 ? item.progress : null
    item.progress = 100
  } else {
    item.progress = item.progressBeforeCompletion ?? 0
    item.progressBeforeCompletion = null
  }
  item.updatedAt = nowIso()
  commit()
  return clone(item)
}

export function setArchived(id: string, archived: boolean): Item | null {
  const item = db.items.find((x) => x.id === id)
  if (!item) return null
  item.archivedAt = archived ? nowIso() : null
  item.updatedAt = nowIso()
  commit()
  return clone(item)
}

// ---------------- tags ----------------

export function listTags(): Tag[] {
  return clone(db.tags).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'zh')
  )
}

export function createTag(name: string, color: string): Tag {
  const tag: Tag = { id: createId('tag'), name, color, sortOrder: db.tags.length }
  db.tags.push(tag)
  commit()
  return clone(tag)
}

export function updateTag(id: string, patch: Partial<Pick<Tag, 'name' | 'color'>>): Tag | null {
  const tag = db.tags.find((x) => x.id === id)
  if (!tag) return null
  if (patch.name !== undefined) tag.name = patch.name
  if (patch.color !== undefined) tag.color = patch.color
  commit()
  return clone(tag)
}

export function deleteTag(id: string): boolean {
  const before = db.tags.length
  db.tags = db.tags.filter((x) => x.id !== id)
  db.items.forEach((item) => {
    item.tagIds = item.tagIds.filter((t) => t !== id)
  })
  commit()
  return db.tags.length < before
}

// ---------------- categories ----------------

export function listCategories(): Category[] {
  return clone(db.categories).sort((a, b) => a.sortOrder - b.sortOrder)
}

export function createCategory(payload: {
  name: string
  color: string
  icon?: string
  description?: string
}): Category {
  const category: Category = {
    id: createId('cat'),
    name: payload.name,
    color: payload.color,
    icon: payload.icon ?? '📂',
    description: payload.description ?? '',
    sortOrder: db.categories.length
  }
  db.categories.push(category)
  commit()
  return clone(category)
}

export function updateCategory(
  id: string,
  patch: Partial<Pick<Category, 'name' | 'color' | 'icon' | 'description'>>
): Category | null {
  const category = db.categories.find((x) => x.id === id)
  if (!category) return null
  Object.assign(category, patch)
  commit()
  return clone(category)
}

export function deleteCategory(id: string): boolean {
  const before = db.categories.length
  db.categories = db.categories.filter((x) => x.id !== id)
  // 仅解绑，不删事项
  db.items.forEach((item) => {
    item.categoryIds = item.categoryIds.filter((c) => c !== id)
  })
  commit()
  return db.categories.length < before
}

/** 仅供测试：重置为种子数据 */
export function _resetDb(): void {
  db = seed()
  save(db)
}

export function getCategoryDetail(id: string): { category: Category; items: Item[]; tags: Tag[] } | null {
  const category = db.categories.find((x) => x.id === id)
  if (!category) return null
  const items = db.items
    .filter((item) => item.categoryIds.includes(id) && item.archivedAt === null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(clone)
  const usedTagIds = new Set<string>()
  items.forEach((item) => item.tagIds.forEach((t) => usedTagIds.add(t)))
  const tags = db.tags.filter((t) => usedTagIds.has(t.id)).map(clone)
  return { category: clone(category), items, tags }
}
