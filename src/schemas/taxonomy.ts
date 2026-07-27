import { z } from 'zod'

export const tagFormSchema = z.object({
  name: z.string().trim().min(1, '名称不能为空').max(40, '名称过长'),
  color: z.string().default('#64748b')
})
export type TagFormInput = z.infer<typeof tagFormSchema>

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, '名称不能为空').max(40, '名称过长'),
  color: z.string().default('#2563eb'),
  icon: z.string().max(16).optional(),
  description: z.string().max(200).optional()
})
export type CategoryFormInput = z.infer<typeof categoryFormSchema>
