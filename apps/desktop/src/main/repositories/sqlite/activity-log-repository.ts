import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../../services/db/database'
import type {
  ActivityLogRepository,
  CreateAuditEventInput,
  ListAuditEventsQuery,
  ListAuditEventsResult
} from '../interfaces/activity-log-repository'
import type { AuditEvent } from '@shared/domain/audit'

interface AuditRow {
  id: string
  event_type: string
  item_id: string | null
  item_type: string | null
  result: string
  metadata: string | null
  created_at: string
}

export class SqliteActivityLogRepository implements ActivityLogRepository {
  constructor(private readonly db: AppDatabase) {}

  async append(input: CreateAuditEventInput): Promise<AuditEvent> {
    const event: AuditEvent = {
      id: randomUUID(),
      eventType: input.eventType,
      itemId: input.itemId ?? null,
      itemType: input.itemType ?? null,
      result: input.result,
      metadata: input.metadata,
      createdAt: new Date().toISOString()
    }
    this.db
      .prepare(
        `INSERT INTO activity_log (id,event_type,item_id,item_type,result,metadata,created_at)
         VALUES (@id,@event_type,@item_id,@item_type,@result,@metadata,@created_at)`
      )
      .run({
        id: event.id,
        event_type: event.eventType,
        item_id: event.itemId ?? null,
        item_type: event.itemType ?? null,
        result: event.result,
        metadata: event.metadata ? JSON.stringify(event.metadata) : null,
        created_at: event.createdAt
      })
    return event
  }

  async listRecent(limit = 100): Promise<AuditEvent[]> {
    const res = await this.list({ limit, offset: 0 })
    return res.items
  }

  async list(query: ListAuditEventsQuery = {}): Promise<ListAuditEventsResult> {
    const limit = Math.max(1, Math.min(100, Math.floor(query.limit ?? 25)))
    const offset = Math.max(0, Math.floor(query.offset ?? 0))
    const clauses: string[] = []
    const params: Record<string, unknown> = {}

    if (query.eventType) {
      clauses.push('event_type = @event_type')
      params.event_type = query.eventType
    }
    if (query.result) {
      clauses.push('result = @result')
      params.result = query.result
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) as count FROM activity_log ${where}`)
      .get(params) as { count: number }
    const rows = this.db
      .prepare(
        `SELECT * FROM activity_log ${where} ORDER BY created_at DESC, id DESC LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset }) as AuditRow[]

    return {
      items: rows.map((r) => this.toEvent(r)),
      total: Number(totalRow.count ?? 0),
      limit,
      offset
    }
  }

  async clearAll(): Promise<{ clearedCount: number }> {
    const clearTx = this.db.transaction(() => {
      const row = this.db.prepare('SELECT COUNT(*) as count FROM activity_log').get() as { count: number }
      const clearedCount = Number(row.count ?? 0)
      this.db.prepare('DELETE FROM activity_log').run()
      return { clearedCount }
    })
    return clearTx()
  }

  private toEvent(r: AuditRow): AuditEvent {
    return {
      id: r.id,
      eventType: r.event_type as AuditEvent['eventType'],
      itemId: r.item_id,
      itemType: r.item_type,
      result: r.result as AuditEvent['result'],
      metadata: r.metadata ? (JSON.parse(r.metadata) as AuditEvent['metadata']) : undefined,
      createdAt: r.created_at
    }
  }
}
