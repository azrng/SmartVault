/* eslint-disable */
// 本文件由 scripts/gen-ipc-contract.mjs 生成；不要手工修改。

export interface ActivityEntryDto {
  id: string
  itemId: string
  eventType: ActivityEventType
  occurredAt: string
  contentSnapshot: string
  fromProgress?: number | null
  toProgress?: number | null
  item: ItemDto
}

export interface ActivityEventDto {
  id: string
  itemId: string
  eventType: ActivityEventType
  occurredAt: string
  contentSnapshot: string
  fromProgress?: number | null
  toProgress?: number | null
}

export type ActivityEventType = 'created' | 'progressChanged' | 'completed' | 'reopened'

export interface ActivityListQuery {
  archiveScope: string
  eventType: string
  from?: string | null
  to?: string | null
  limit: number
  offset: number
}

export interface ActivityListResultDto {
  activities: ActivityEntryDto[]
  total: number
  limit: number
  offset: number
  hasMore: boolean
}

export interface AgentApproveRequest {
  requestId: string
  approvalId: string
  approved: boolean
}

export interface AgentRequest {
  requestId: string
  sessionId: string
  message: string
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
  systemPrompt: string
}

export interface AgentResetRequest {
  sessionId: string
}

export interface AgentResultDto {
  text: string
  sessionId: string
}

export interface AppSettingsDto {
  continueCapture?: boolean | null
  theme?: string | null
  globalShortcut?: string | null
}

export interface BackupDto {
  format: string
  version: number
  exportedAt: string
  tags: TagDto[]
  categories: CategoryDto[]
  items: ItemDto[]
  activities: ActivityEventDto[]
  settings?: AppSettingsDto | null
}

export interface BackupEntryDto {
  name: string
  exportedAt: string
  sizeBytes: number
  itemCount?: number | null
}

export interface BackupZipDto {
  fileName: string
  mimeType: string
  base64: string
  tagCount: number
  categoryCount: number
  itemCount: number
  activityCount: number
}

export interface BatchItemRequest {
  ids: string[]
  action: string
  quadrant?: string | null
  tagIds?: string[] | null
}

export interface CancelRequest {
  requestId: string
  reason?: string | null
}

export interface CancelResultDto {
  ok: boolean
}

export interface CategoryDetailDto {
  category: CategoryDto
  items: ItemDto[]
  tags: TagDto[]
}

export interface CategoryDto {
  id: string
  name: string
  color: string
  icon: string
  description: string
  sortOrder: number
}

export interface CategoryStatDto {
  id: string
  name: string
  icon: string
  color: string
  count: number
}

export interface ConvertItemRequest {
  id: string
  targetKind: ItemKind
  quadrant?: Quadrant | null
}

export interface CreateCategoryRequest {
  name: string
  color: string
  icon?: string | null
  description?: string | null
}

export interface CreateItemRequest {
  content: string
  kind: ItemKind
  quadrant?: Quadrant | null
  dueAt?: string | null
  remindAt?: string | null
  recurrence?: string | null
  progress: number
  tagIds: string[]
  categoryIds: string[]
  createdAt?: string | null
}

export interface CreateTagRequest {
  name: string
  color: string
}

export interface ExportSettingsRequest {
  settings?: AppSettingsDto | null
}

export interface IdRequest {
  id: string
}

export interface ImportBackupRequest {
  mode: string
  backup: BackupDto
}

export interface ImportResultDto {
  mode: string
  tagCount: number
  categoryCount: number
  itemCount: number
  activityCount: number
  settings?: AppSettingsDto | null
}

export interface ImportZipRequest {
  mode: string
  base64: string
}

export interface ItemDto {
  id: string
  content: string
  kind: ItemKind
  quadrant?: Quadrant | null
  dueAt?: string | null
  doneAt?: string | null
  createdAt: string
  updatedAt: string
  archivedAt?: string | null
  remindAt?: string | null
  remindedAt?: string | null
  pinnedAt?: string | null
  sortOrder: number
  recurrence: string
  plannedForWeek?: string | null
  progress: number
  progressBeforeCompletion?: number | null
  tagIds: string[]
  categoryIds: string[]
}

export type ItemKind = 'note' | 'todo'

export interface ItemListQuery {
  kind: string
  quadrant: string
  categoryId: string
  tagId: string
  keyword: string
  done: string
  archived: boolean
  archiveScope: string
  sortBy: string
  limit: number
  offset: number
  dueFrom?: string | null
  dueTo?: string | null
  createdFrom?: string | null
  createdTo?: string | null
  doneFrom?: string | null
  doneTo?: string | null
}

export interface ItemListResultDto {
  items: ItemDto[]
  total: number
  limit: number
  offset: number
  hasMore: boolean
}

export interface MoveQuadrantRequest {
  id: string
  quadrant: Quadrant
}

export type Quadrant = 'q1' | 'q2' | 'q3' | 'q4'

export interface ReorderRequest {
  orderedIds: string[]
}

export interface SetArchivedRequest {
  id: string
  archived: boolean
}

export interface SetDoneRequest {
  id: string
  done: boolean
}

export interface SetPinnedRequest {
  id: string
  pinned: boolean
}

export interface SetProgressRequest {
  id: string
  progress: number
}

export interface SetWeekPlanRequest {
  id: string
  weekStart?: string | null
}

export interface SnoozeReminderRequest {
  id: string
  until: string
}

export interface StatsSummaryDto {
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
  topTags: TagStatDto[]
  topCategories: CategoryStatDto[]
}

export interface SyncCredentialsRequest {
  url: string
  user: string
  token: string
}

export interface SyncNameRequest {
  url: string
  user: string
  token: string
  name: string
}

export interface SyncOkDto {
  ok: boolean
}

export interface SyncTestResultDto {
  ok: boolean
  message: string
}

export interface SyncUploadRequest {
  url: string
  user: string
  token: string
  keepCount: number
  settings?: AppSettingsDto | null
}

export interface TagDto {
  id: string
  name: string
  color: string
  sortOrder: number
}

export interface TagStatDto {
  id: string
  name: string
  color: string
  count: number
}

export interface UpdateCategoryRequest {
  id: string
  name?: string | null
  color?: string | null
  icon?: string | null
  description?: string | null
}

export interface UpdateItemRequest {
  id: string
  content?: string | null
  dueAt?: string | null
  remindAt?: string | null
  recurrence?: string | null
  tagIds?: string[] | null
  categoryIds?: string[] | null
  createdAt?: string | null
}

export interface UpdateTagRequest {
  id: string
  name?: string | null
  color?: string | null
}

export interface WeekPlanRequest {
  weekStart: string
}

export const IPC_METHODS = {
  ai: {
    agent: 'ai.agent',
    agentApprove: 'ai.agent.approve',
    agentCancel: 'ai.agent.cancel',
    agentReset: 'ai.agent.reset',
    test: 'ai.test',
  },
  category: {
    create: 'category.create',
    detail: 'category.detail',
    list: 'category.list',
    remove: 'category.remove',
    reorder: 'category.reorder',
    update: 'category.update',
  },
  data: {
    export: 'data.export',
    exportZip: 'data.exportZip',
    import: 'data.import',
    importZip: 'data.importZip',
  },
  item: {
    archive: 'item.archive',
    batch: 'item.batch',
    convert: 'item.convert',
    create: 'item.create',
    delete: 'item.delete',
    list: 'item.list',
    listDueReminders: 'item.listDueReminders',
    listWeekPlan: 'item.listWeekPlan',
    markReminded: 'item.markReminded',
    moveQuadrant: 'item.moveQuadrant',
    setPinned: 'item.setPinned',
    setProgress: 'item.setProgress',
    setWeekPlan: 'item.setWeekPlan',
    snoozeReminder: 'item.snoozeReminder',
    toggleDone: 'item.toggleDone',
    update: 'item.update',
  },
  stats: {
    summary: 'stats.summary',
  },
  sync: {
    deleteBackup: 'sync.deleteBackup',
    listBackups: 'sync.listBackups',
    restore: 'sync.restore',
    testConnection: 'sync.testConnection',
    uploadBackup: 'sync.uploadBackup',
  },
  tag: {
    create: 'tag.create',
    list: 'tag.list',
    remove: 'tag.remove',
    reorder: 'tag.reorder',
    update: 'tag.update',
  },
  timeline: {
    list: 'timeline.list',
  },
} as const

export interface SidecarContract {
  'ai.agent': { params: AgentRequest; result: AgentResultDto }
  'ai.agent.approve': { params: AgentApproveRequest; result: Record<string, unknown> }
  'ai.agent.cancel': { params: CancelRequest; result: CancelResultDto }
  'ai.agent.reset': { params: AgentResetRequest; result: Record<string, unknown> }
  'ai.test': { params: AgentRequest; result: Record<string, unknown> }
  'category.create': { params: CreateCategoryRequest; result: CategoryDto }
  'category.detail': { params: IdRequest; result: CategoryDetailDto }
  'category.list': { params: void; result: CategoryDto[] }
  'category.remove': { params: IdRequest; result: void }
  'category.reorder': { params: ReorderRequest; result: void }
  'category.update': { params: UpdateCategoryRequest; result: CategoryDto }
  'data.export': { params: ExportSettingsRequest; result: BackupDto }
  'data.exportZip': { params: ExportSettingsRequest; result: BackupZipDto }
  'data.import': { params: ImportBackupRequest; result: ImportResultDto }
  'data.importZip': { params: ImportZipRequest; result: ImportResultDto }
  'item.archive': { params: SetArchivedRequest; result: ItemDto }
  'item.batch': { params: BatchItemRequest; result: Record<string, unknown> }
  'item.convert': { params: ConvertItemRequest; result: ItemDto }
  'item.create': { params: CreateItemRequest; result: ItemDto }
  'item.delete': { params: IdRequest; result: void }
  'item.list': { params: ItemListQuery; result: ItemListResultDto }
  'item.listDueReminders': { params: void; result: ItemDto[] }
  'item.listWeekPlan': { params: WeekPlanRequest; result: ItemDto[] }
  'item.markReminded': { params: IdRequest; result: void }
  'item.moveQuadrant': { params: MoveQuadrantRequest; result: ItemDto }
  'item.setPinned': { params: SetPinnedRequest; result: ItemDto }
  'item.setProgress': { params: SetProgressRequest; result: ItemDto }
  'item.setWeekPlan': { params: SetWeekPlanRequest; result: ItemDto }
  'item.snoozeReminder': { params: SnoozeReminderRequest; result: ItemDto }
  'item.toggleDone': { params: SetDoneRequest; result: ItemDto }
  'item.update': { params: UpdateItemRequest; result: ItemDto }
  'stats.summary': { params: void; result: StatsSummaryDto }
  'sync.deleteBackup': { params: SyncNameRequest; result: SyncOkDto }
  'sync.listBackups': { params: SyncCredentialsRequest; result: BackupEntryDto[] }
  'sync.restore': { params: SyncNameRequest; result: ImportResultDto }
  'sync.testConnection': { params: SyncCredentialsRequest; result: SyncTestResultDto }
  'sync.uploadBackup': { params: SyncUploadRequest; result: BackupEntryDto }
  'tag.create': { params: CreateTagRequest; result: TagDto }
  'tag.list': { params: void; result: TagDto[] }
  'tag.remove': { params: IdRequest; result: void }
  'tag.reorder': { params: ReorderRequest; result: void }
  'tag.update': { params: UpdateTagRequest; result: TagDto }
  'timeline.list': { params: ActivityListQuery; result: ActivityListResultDto }
}

export type SidecarMethod = keyof SidecarContract
export type SidecarParams<M extends SidecarMethod> = SidecarContract[M]['params']
export type SidecarResult<M extends SidecarMethod> = SidecarContract[M]['result']
