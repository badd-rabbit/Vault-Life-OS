import type { CalendarProjectionItem, CalendarProjectionQuery, CalendarProjectionSource } from '@shared/domain/calendar'
import type { IncomeRepository } from '../../repositories/interfaces/income-repository'
import type { TaskRepository } from '../../repositories/interfaces/task-repository'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function normalizeProjectionDate(value: string, field: string): string {
  if (DATE_RE.test(value)) return value
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid ${field}`)
  return parsed.toISOString().slice(0, 10)
}

function validateQuery(query: CalendarProjectionQuery): Required<Pick<CalendarProjectionQuery, 'from' | 'to' | 'includeCompleted'>> & {
  sources: CalendarProjectionSource[]
} {
  if (!DATE_RE.test(query.from)) throw new Error('Invalid from date')
  if (!DATE_RE.test(query.to)) throw new Error('Invalid to date')
  if (query.from > query.to) throw new Error('from must be <= to')
  const sources = query.sources?.length ? [...new Set(query.sources)] : (['task', 'income'] as CalendarProjectionSource[])
  for (const s of sources) {
    if (s !== 'task' && s !== 'income') throw new Error('Invalid projection source')
  }
  return { from: query.from, to: query.to, includeCompleted: query.includeCompleted ?? true, sources }
}

export class CalendarProjectionService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly income: IncomeRepository
  ) {}

  /**
   * Derived read-only projection (D-024 C2-D6=A). No persistence, no calendar_events table.
   * Income projection is intentionally safe by default: no amount/source/category/notes.
   * Task title comes from decrypted task payload; callers must treat it as sensitive content.
   */
  async list(query: CalendarProjectionQuery): Promise<CalendarProjectionItem[]> {
    const q = validateQuery(query)
    const items: CalendarProjectionItem[] = []

    if (q.sources.includes('task')) {
      const tasks = await this.tasks.list({ includeDeleted: false })
      for (const task of tasks) {
        if (!task.dueAt) continue
        if (!q.includeCompleted && task.status === 'completed') continue
        const date = normalizeProjectionDate(task.dueAt, 'dueAt')
        if (date < q.from || date > q.to) continue
        items.push({
          id: `task:${task.id}`,
          source: 'task',
          sourceId: task.id,
          date,
          title: task.payload.title,
          status: task.status,
          priority: task.priority,
          isFavorite: task.isFavorite,
          safeMetadata: { hasDueAt: true }
        })
      }
    }

    if (q.sources.includes('income')) {
      const records = await this.income.list({
        includeDeleted: false,
        recordDateFrom: q.from,
        recordDateTo: q.to
      })
      for (const record of records) {
        items.push({
          id: `income:${record.id}`,
          source: 'income',
          sourceId: record.id,
          date: record.recordDate,
          title: 'Income',
          isFavorite: record.isFavorite
        })
      }
    }

    return items.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)))
  }
}