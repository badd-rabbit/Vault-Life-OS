import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../../services/db/database'
import type { ActivityLogRepository, CreateAuditEventInput } from '../interfaces/activity-log-repository'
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
    const rows = this.db
      .prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?')
      .all(limit) as AuditRow[]
    return rows.map((r) => ({
      id: r.id,
      eventType: r.event_type as AuditEvent['eventType'],
      itemId: r.item_id,
      itemType: r.item_type,
      result: r.result as AuditEvent['result'],
      metadata: r.metadata ? (JSON.parse(r.metadata) as AuditEvent['metadata']) : undefined,
      createdAt: r.created_at
    }))
  }
}
