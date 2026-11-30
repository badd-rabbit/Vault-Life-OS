import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteTaskRepository } from '../../repositories/sqlite/task-repository'
import type { CreateTaskInput, TaskListQuery, TaskRepository, UpdateTaskInput } from '../../repositories/interfaces/task-repository'
import type { TaskRecord, TaskStatus } from '@shared/domain/task'
import type { ActivityService } from '../activity/activity-service'
import type { TaskProjectionItem, TaskProjectionsQuery, TaskProjectionsResult } from '@shared/domain/task-projection'

function withCompletedAt(status: TaskStatus, completedAt: string | null | undefined, now: string): string | null {
  if (status === 'completed') return completedAt ?? now
  return null
}

const TASK_PROJECTION_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function toProjectionDate(value: string): string {
  if (TASK_PROJECTION_DATE_RE.test(value)) return value
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) throw new Error('Invalid dueAt')
  return parsed.toISOString().slice(0, 10)
}

export class TaskService {
  private repo: TaskRepository | null = null

  constructor(
    private readonly crypto: CryptoService,
    private readonly activity?: ActivityService
  ) {}

  bind(db: AppDatabase, vek: Buffer): void {
    this.repo = new SqliteTaskRepository(db, this.crypto, vek)
  }

  unbind(): void {
    this.repo = null
  }

  private getRepo(): TaskRepository {
    if (!this.repo) throw new Error('Vault is locked')
    return this.repo
  }

  async list(query: TaskListQuery = {}): Promise<TaskRecord[]> {
    return this.getRepo().list(query)
  }

  async get(id: string): Promise<TaskRecord | null> {
    return this.getRepo().getById(id)
  }

  async create(input: CreateTaskInput): Promise<TaskRecord> {
    const now = new Date().toISOString()
    const normalized: CreateTaskInput = {
      ...input,
      completedAt: withCompletedAt(input.status, input.completedAt, now)
    }
    try {
      const created = await this.getRepo().create(normalized)
      void this.activity?.append({
        eventType: 'create',
        itemId: created.id,
        itemType: 'task',
        result: 'success',
        metadata: { entity: 'task', status: created.status, isFavorite: created.isFavorite, dueAtPresent: !!created.dueAt }
      })
      return created
    } catch (err) {
      void this.activity?.append({
        eventType: 'create',
        itemType: 'task',
        result: 'failure',
        metadata: { entity: 'task', status: input.status }
      })
      throw err
    }
  }

  async update(id: string, input: UpdateTaskInput): Promise<TaskRecord> {
    const existing = await this.getRepo().getById(id)
    if (!existing) throw new Error('Task not found')
    const now = new Date().toISOString()
    const nextStatus = input.status ?? existing.status
    const completedAt =
      input.status !== undefined
        ? withCompletedAt(nextStatus, input.completedAt === undefined ? existing.completedAt : input.completedAt, now)
        : input.completedAt
    const normalized: UpdateTaskInput = { ...input, completedAt }

    try {
      const updated = await this.getRepo().update(id, normalized)
      void this.activity?.append({
        eventType: 'update',
        itemId: id,
        itemType: 'task',
        result: 'success',
        metadata: {
          entity: 'task',
          fromStatus: existing.status,
          toStatus: updated.status,
          isFavorite: updated.isFavorite,
          dueAtPresent: !!updated.dueAt
        }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'update',
        itemId: id,
        itemType: 'task',
        result: 'failure',
        metadata: { entity: 'task', fromStatus: existing.status, toStatus: nextStatus }
      })
      throw err
    }
  }

  async delete(id: string): Promise<void> {
    try {
      const existing = await this.getRepo().getById(id)
      await this.getRepo().softDelete(id)
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        itemType: 'task',
        result: 'success',
        metadata: { entity: 'task', ...(existing?.status ? { status: existing.status } : {}) }
      })
    } catch (err) {
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        itemType: 'task',
        result: 'failure',
        metadata: { entity: 'task' }
      })
      throw err
    }
  }

  async projections(query: TaskProjectionsQuery = {}, now = new Date()): Promise<TaskProjectionsResult> {
    const upcomingWindowDays = Math.min(30, Math.max(1, query.upcomingWindowDays ?? 7))
    const limitPerGroup = Math.min(50, Math.max(1, query.limitPerGroup ?? 10))
    const nowMs = now.getTime()
    if (Number.isNaN(nowMs)) throw new Error('Invalid now')
    const windowEndMs = nowMs + upcomingWindowDays * 24 * 60 * 60 * 1000

    const tasks = await this.getRepo().list({ includeDeleted: false })
    const overdue: TaskProjectionItem[] = []
    const upcoming: TaskProjectionItem[] = []

    for (const task of tasks) {
      if (!task.dueAt) continue
      if (task.status === 'completed') continue
      const dueMs = Date.parse(task.dueAt)
      if (Number.isNaN(dueMs)) continue
      const item: TaskProjectionItem = {
        id: `task:${task.id}`,
        source: 'task',
        sourceId: task.id,
        date: toProjectionDate(task.dueAt),
        dueAt: task.dueAt,
        title: task.payload.title,
        status: task.status,
        priority: task.priority,
        isFavorite: task.isFavorite
      }
      if (dueMs < nowMs) {
        overdue.push(item)
      } else if (dueMs <= windowEndMs) {
        upcoming.push(item)
      }
    }

    overdue.sort((a, b) => (a.dueAt === b.dueAt ? a.sourceId.localeCompare(b.sourceId) : a.dueAt.localeCompare(b.dueAt)))
    upcoming.sort((a, b) => (a.dueAt === b.dueAt ? a.sourceId.localeCompare(b.sourceId) : a.dueAt.localeCompare(b.dueAt)))

    return {
      overdue: overdue.slice(0, limitPerGroup),
      upcoming: upcoming.slice(0, limitPerGroup)
    }
  }
}