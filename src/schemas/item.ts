import { z } from 'zod'

export const quadrantSchema = z.enum(['q1', 'q2', 'q3', 'q4'])
export const itemKindSchema = z.enum(['note', 'todo'])

export const createItemSchema = z.object({
  content: z.string().trim().min(1, '内容不能为空').max(2000, '内容过长'),
  kind: itemKindSchema.default('note'),
  quadrant: quadrantSchema.nullish(),
  dueAt: z.string().nullish(),
  tagIds: z.array(z.string()).default([]),
  categoryIds: z.array(z.string()).default([]),
  createdAt: z.string().nullish()
})
export type CreateItemInput = z.infer<typeof createItemSchema>

/** 快速记录弹窗专用：多选分类、多选标签、可选象限，提交时映射为 createItem 的 payload */
export const captureItemSchema = z.object({
  content: z.string().trim().min(1, '内容不能为空').max(2000, '内容过长'),
  kind: itemKindSchema.default('note'),
  quadrant: quadrantSchema.nullish(),
  dueAt: z.string().nullish(),
  progress: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(75), z.literal(100)]).default(0),
  categoryIds: z.array(z.string()).default([]),
  tagIds: z.array(z.string()).default([]),
  createdAt: z.string().default('')
})
export type CaptureItemInput = z.infer<typeof captureItemSchema>

export const updateItemSchema = z.object({
  content: z.string().trim().min(1, '内容不能为空').max(2000).optional(),
  dueAt: z.string().nullish().optional(),
  tagIds: z.array(z.string()).optional(),
  categoryIds: z.array(z.string()).optional(),
  createdAt: z.string().nullish().optional()
})
export type UpdateItemInput = z.infer<typeof updateItemSchema>

export const convertItemSchema = z.object({
  targetKind: itemKindSchema,
  quadrant: quadrantSchema.nullish()
})
export type ConvertItemInput = z.infer<typeof convertItemSchema>

export const moveQuadrantSchema = z.object({
  quadrant: quadrantSchema
})
export type MoveQuadrantInput = z.infer<typeof moveQuadrantSchema>

/** 周一日期（本地自然周），用于周计划读取与写入。 */
export const weekStartSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '周计划日期格式无效')

export const setWeekPlanSchema = z.object({
  id: z.string().min(1),
  weekStart: weekStartSchema.nullable()
})
export type SetWeekPlanInput = z.infer<typeof setWeekPlanSchema>

export const itemQuerySchema = z.object({
  kind: z.enum(['note', 'todo', 'all']).default('all'),
  quadrant: z.enum(['q1', 'q2', 'q3', 'q4', 'all']).default('all'),
  categoryId: z.string().default('all'),
  tagId: z.string().default('all'),
  keyword: z.string().default(''),
  done: z.enum(['all', 'open', 'done']).default('all'),
  archived: z.boolean().default(false)
})
export type ItemQueryInput = z.infer<typeof itemQuerySchema>
