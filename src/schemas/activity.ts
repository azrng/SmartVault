import { z } from 'zod'

export const activityEventTypeSchema = z.enum([
  'created',
  'progressChanged',
  'completed',
  'reopened'
])

export const activityQuerySchema = z.object({
  archiveScope: z.enum(['active', 'archived', 'all']).default('all'),
  eventType: activityEventTypeSchema.or(z.literal('all')).default('all'),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.number().int().positive().max(200).optional(),
  offset: z.number().int().nonnegative().optional()
})

export type ActivityQueryInput = z.infer<typeof activityQuerySchema>
