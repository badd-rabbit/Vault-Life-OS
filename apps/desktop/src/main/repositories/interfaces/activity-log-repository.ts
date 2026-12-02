import type { AuditEvent, AuditEventType } from '@shared/domain/audit'

export interface CreateAuditEventInput {
  eventType: AuditEventType
  itemId?: string | null
  itemType?: string | null
  result: 'success' | 'failure'
  metadata?: Record<string, string | number | boolean | null>
}

export interface ListAuditEventsQuery {
  limit?: number
  offset?: number
  eventType?: AuditEventType
  result?: 'success' | 'failure'
}

export interface ListAuditEventsResult {
  items: AuditEvent[]
  total: number
  limit: number
  offset: number
}

export interface ActivityLogRepository {
  append(input: CreateAuditEventInput): Promise<AuditEvent>
  listRecent(limit?: number): Promise<AuditEvent[]>
  list(query?: ListAuditEventsQuery): Promise<ListAuditEventsResult>
  clearAll(): Promise<{ clearedCount: number }>
}
