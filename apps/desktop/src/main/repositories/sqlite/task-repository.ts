import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../../services/db/database'
import type { CryptoService, WrappedKey } from '../../services/crypto/crypto-service'
import type { CreateTaskInput, TaskListQuery, TaskRepository, UpdateTaskInput } from '../interfaces/task-repository'
import type { TaskPayload, TaskRecord } from '@shared/domain/task'
import { validateTaskPayload } from '@shared/domain/task-schemas'

function assertIsoDateTime(value: string | null | undefined, field: string): void {
  if (value === undefined || value === null || value === '') return
  if (Number.isNaN(Date.parse(value))) throw new Error(`Invalid ${field}`)
}

interface TaskRow {
  id: string
  status: string
  priority: string | null
  due_at: string | null
  completed_at: string | null
  is_favorite: number
  encrypted_payload: string
  payload_version: number
  created_at: string
  updated_at: string
  deleted_at: string | null
  sync_version: number
  last_synced_at: string | null
}

export class SqliteTaskRepository implements TaskRepository {
  constructor(
    private readonly db: AppDatabase,
    private readonly crypto: CryptoService,
    private readonly vek: Buffer
  ) {}

  async create(input: CreateTaskInput): Promise<TaskRecord> {
    const now = new Date().toISOString()
    const id = randomUUID()
    const payload = validateTaskPayload(input.payload)
    assertIsoDateTime(input.dueAt, 'dueAt')
    assertIsoDateTime(input.completedAt, 'completedAt')
    this.db
      .prepare(
        `INSERT INTO tasks (id,status,priority,due_at,completed_at,is_favorite,encrypted_payload,payload_version,created_at,updated_at,deleted_at,sync_version,last_synced_at)
         VALUES (@id,@status,@priority,@due_at,@completed_at,@is_favorite,@encrypted_payload,1,@created_at,@updated_at,NULL,0,NULL)`
      )
      .run({
        id,
        status: input.status,
        priority: input.priority ?? null,
        due_at: input.dueAt ?? null,
        completed_at: input.completedAt ?? null,
        is_favorite: input.isFavorite ? 1 : 0,
        encrypted_payload: this.encryptPayload(payload),
        created_at: now,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async update(id: string, input: UpdateTaskInput): Promise<TaskRecord> {
    const existing = this.getRow(id)
    if (!existing) throw new Error('Task not found')
    const now = new Date().toISOString()
    const payload = input.payload ? validateTaskPayload(input.payload) : undefined
    if (input.dueAt !== undefined) assertIsoDateTime(input.dueAt, 'dueAt')
    if (input.completedAt !== undefined) assertIsoDateTime(input.completedAt, 'completedAt')
    this.db
      .prepare(
        `UPDATE tasks
         SET status=@status, priority=@priority, due_at=@due_at, completed_at=@completed_at, is_favorite=@is_favorite, encrypted_payload=@encrypted_payload, updated_at=@updated_at
         WHERE id=@id AND deleted_at IS NULL`
      )
      .run({
        id,
        status: input.status ?? existing.status,
        priority: input.priority === undefined ? existing.priority : input.priority,
        due_at: input.dueAt === undefined ? existing.due_at : input.dueAt,
        completed_at: input.completedAt === undefined ? existing.completed_at : input.completedAt,
        is_favorite: input.isFavorite === undefined ? existing.is_favorite : input.isFavorite ? 1 : 0,
        encrypted_payload: payload ? this.encryptPayload(payload) : existing.encrypted_payload,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async getById(id: string): Promise<TaskRecord | null> {
    const row = this.getRow(id)
    return row ? this.toRecord(row) : null
  }

  async list(query: TaskListQuery = {}): Promise<TaskRecord[]> {
    const clauses: string[] = []
    const params: Record<string, unknown> = {}
    if (!query.includeDeleted) clauses.push('deleted_at IS NULL')
    if (query.status) {
      clauses.push('status = @status')
      params.status = query.status
    }
    if (query.priority) {
      clauses.push('priority = @priority')
      params.priority = query.priority
    }
    if (query.favoriteOnly) {
      clauses.push('is_favorite = 1')
    }
    if (query.dueFrom) {
      assertIsoDateTime(query.dueFrom, 'dueFrom')
      clauses.push('due_at IS NOT NULL AND due_at >= @due_from')
      params.due_from = query.dueFrom
    }
    if (query.dueTo) {
      assertIsoDateTime(query.dueTo, 'dueTo')
      clauses.push('due_at IS NOT NULL AND due_at <= @due_to')
      params.due_to = query.dueTo
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const rows = this.db.prepare(`SELECT * FROM tasks ${where} ORDER BY updated_at DESC`).all(params) as TaskRow[]
    return rows.map((r) => this.toRecord(r))
  }

  async softDelete(id: string): Promise<void> {
    const now = new Date().toISOString()
    this.db
      .prepare('UPDATE tasks SET deleted_at=@deleted_at, updated_at=@updated_at WHERE id=@id AND deleted_at IS NULL')
      .run({ id, deleted_at: now, updated_at: now })
  }

  private getRow(id: string): TaskRow | undefined {
    return this.db.prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL').get(id) as TaskRow | undefined
  }

  private encryptPayload(payload: TaskPayload): string {
    return JSON.stringify(this.crypto.wrapKey(Buffer.from(JSON.stringify(payload), 'utf8'), this.vek))
  }

  private decryptPayload(encrypted: string): TaskPayload {
    const wrapped = JSON.parse(encrypted) as WrappedKey
    return JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as TaskPayload
  }

  private toRecord(row: TaskRow): TaskRecord {
    return {
      id: row.id,
      status: row.status as TaskRecord['status'],
      priority: (row.priority as TaskRecord['priority']) ?? null,
      dueAt: row.due_at,
      completedAt: row.completed_at,
      isFavorite: row.is_favorite === 1,
      payloadVersion: row.payload_version,
      payload: this.decryptPayload(row.encrypted_payload),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      syncVersion: row.sync_version,
      lastSyncedAt: row.last_synced_at
    }
  }
}
