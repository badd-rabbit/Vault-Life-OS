import type { AppDatabase } from '../db/database'
import { SqliteActivityLogRepository } from '../../repositories/sqlite/activity-log-repository'
import type {
  CreateAuditEventInput,
  ListAuditEventsQuery,
  ListAuditEventsResult
} from '../../repositories/interfaces/activity-log-repository'
import type { AuditEvent } from '@shared/domain/audit'

const REDACTED_KEYS =
  /password|secret|token|cvv|card(number)?|recovery|vek|key|noteBody|\bnotes\b|idNumber|query|amount|source|category|description|title|displayName|avatar|payload|passphrase|csv|content|address|phone|email|dob|ssn|pin|totp|fullName/i

export class ActivityService {
  private repo: SqliteActivityLogRepository | null = null

  bind(db: AppDatabase): void {
    this.repo = new SqliteActivityLogRepository(db)
  }

  unbind(): void {
    this.repo = null
  }

  async append(input: CreateAuditEventInput): Promise<AuditEvent | null> {
    if (!this.repo) return null
    const safeMetadata = input.metadata ? this.sanitizeMetadata(input.metadata) : undefined
    return this.repo.append({ ...input, metadata: safeMetadata })
  }

  async listRecent(limit = 100): Promise<AuditEvent[]> {
    if (!this.repo) return []
    return this.repo.listRecent(limit)
  }

  async list(query: ListAuditEventsQuery = {}): Promise<ListAuditEventsResult> {
    if (!this.repo) {
      const limit = Math.max(1, Math.min(100, Math.floor(query.limit ?? 25)))
      const offset = Math.max(0, Math.floor(query.offset ?? 0))
      return { items: [], total: 0, limit, offset }
    }
    return this.repo.list(query)
  }

  private sanitizeMetadata(metadata: Record<string, string | number | boolean | null>) {
    const out: Record<string, string | number | boolean | null> = {}
    for (const [k, v] of Object.entries(metadata)) {
      const lower = k.toLowerCase()
      if (lower === 'q' || lower === 'query') continue
      if (REDACTED_KEYS.test(k)) continue
      if (v === null || typeof v === 'boolean') {
        out[k] = v
        continue
      }
      if (typeof v === 'number') {
        if (Number.isFinite(v)) out[k] = v
        continue
      }
      if (typeof v === 'string') {
        out[k] = v.length > 256 ? v.slice(0, 256) : v
        continue
      }
      // Drop nested objects/arrays/other non-primitives (A2 defense-in-depth).
    }
    return out
  }
}
