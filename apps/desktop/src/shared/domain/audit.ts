export const AUDIT_EVENT_TYPES = [
  'unlock',
  'lock',
  'reauth',
  'reveal',
  'copy',
  'create',
  'update',
  'delete',
  'export',
  'recovery',
  'settings',
  'favorite',
  'move',
  'clear',
  'import'
] as const

export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number]

export interface AuditEvent {
  id: string
  eventType: AuditEventType
  itemId?: string | null
  itemType?: string | null
  result: 'success' | 'failure'
  metadata?: Record<string, string | number | boolean | null>
  createdAt: string
}

// Never include secret values in audit metadata.
