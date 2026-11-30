import type { AuditEvent, AuditEventType } from '@shared/domain/audit'

export interface CreateAuditEventInput {
  eventType: AuditEventType
  itemId?: string | null
  itemType?: string | null
  result: 'success' | 'failure'
  metadata?: Record<string, string | number | boolean | null>
}

export interface ActivityLogRepository {
  append(input: CreateAuditEventInput): Promise<AuditEvent>
  listRecent(limit?: number): Promise<AuditEvent[]>
}
