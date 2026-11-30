import { z } from 'zod'

export const TASK_STATUSES = ['todo', 'in_progress', 'completed'] as const
export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const

export const taskStatusSchema = z.enum(TASK_STATUSES)
export const taskPrioritySchema = z.enum(TASK_PRIORITIES)

const isoDateTimeSchema = z.string().datetime({ offset: true }).or(z.string().datetime())

function normalizeTags(tags: unknown): string[] | undefined {
  if (tags === undefined) return undefined
  if (!Array.isArray(tags)) return undefined
  const result: string[] = []
  const seen = new Set<string>()
  for (const raw of tags) {
    if (typeof raw !== 'string') continue
    const tag = raw.trim()
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(tag)
  }
  return result
}

export const taskPayloadSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).optional(),
    notes: z.string().max(5000).optional(),
    subtasks: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
    reminders: z.array(isoDateTimeSchema).max(20).optional(),
    tags: z.preprocess(normalizeTags, z.array(z.string().min(1).max(32)).max(20).optional()) as unknown as z.ZodType<string[] | undefined>
  })
  .strict()

export type TaskPayloadInput = z.infer<typeof taskPayloadSchema>

export function validateTaskPayload(payload: unknown): TaskPayloadInput {
  return taskPayloadSchema.parse(payload)
}
