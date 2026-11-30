import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../../services/db/database'
import type { CryptoService, WrappedKey } from '../../services/crypto/crypto-service'
import type {
  CreateIncomeInput,
  IncomeListQuery,
  IncomeRepository,
  UpdateIncomeInput
} from '../interfaces/income-repository'
import type { IncomePayload, IncomeRecord } from '@shared/domain/income'
import { validateIncomePayload, validateIncomeRecordDate } from '@shared/domain/income-schemas'

interface IncomeRow {
  id: string
  record_date: string
  is_favorite: number
  encrypted_payload: string
  payload_version: number
  created_at: string
  updated_at: string
  deleted_at: string | null
  sync_version: number
  last_synced_at: string | null
}

export class SqliteIncomeRepository implements IncomeRepository {
  constructor(
    private readonly db: AppDatabase,
    private readonly crypto: CryptoService,
    private readonly vek: Buffer
  ) {}

  async create(input: CreateIncomeInput): Promise<IncomeRecord> {
    const now = new Date().toISOString()
    const id = randomUUID()
    const recordDate = validateIncomeRecordDate(input.recordDate)
    const payload = validateIncomePayload(input.payload)
    this.db
      .prepare(
        `INSERT INTO income_records (id,record_date,is_favorite,encrypted_payload,payload_version,created_at,updated_at,deleted_at,sync_version,last_synced_at)
         VALUES (@id,@record_date,@is_favorite,@encrypted_payload,1,@created_at,@updated_at,NULL,0,NULL)`
      )
      .run({
        id,
        record_date: recordDate,
        is_favorite: input.isFavorite ? 1 : 0,
        encrypted_payload: this.encryptPayload(payload),
        created_at: now,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async update(id: string, input: UpdateIncomeInput): Promise<IncomeRecord> {
    const existing = this.getRow(id)
    if (!existing) throw new Error('Income record not found')
    const now = new Date().toISOString()
    const recordDate = input.recordDate !== undefined ? validateIncomeRecordDate(input.recordDate) : existing.record_date
    const payload = input.payload ? validateIncomePayload(input.payload) : undefined
    this.db
      .prepare(
        `UPDATE income_records
         SET record_date=@record_date, is_favorite=@is_favorite, encrypted_payload=@encrypted_payload, updated_at=@updated_at
         WHERE id=@id AND deleted_at IS NULL`
      )
      .run({
        id,
        record_date: recordDate,
        is_favorite: input.isFavorite === undefined ? existing.is_favorite : input.isFavorite ? 1 : 0,
        encrypted_payload: payload ? this.encryptPayload(payload) : existing.encrypted_payload,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async getById(id: string): Promise<IncomeRecord | null> {
    const row = this.getRow(id)
    return row ? this.toRecord(row) : null
  }

  async list(query: IncomeListQuery = {}): Promise<IncomeRecord[]> {
    const clauses: string[] = []
    const params: Record<string, unknown> = {}
    if (!query.includeDeleted) clauses.push('deleted_at IS NULL')
    if (query.favoriteOnly) clauses.push('is_favorite = 1')
    if (query.recordDateFrom) {
      const from = validateIncomeRecordDate(query.recordDateFrom)
      clauses.push('record_date >= @record_date_from')
      params.record_date_from = from
    }
    if (query.recordDateTo) {
      const to = validateIncomeRecordDate(query.recordDateTo)
      clauses.push('record_date <= @record_date_to')
      params.record_date_to = to
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const rows = this.db
      .prepare(`SELECT * FROM income_records ${where} ORDER BY record_date DESC, updated_at DESC`)
      .all(params) as IncomeRow[]
    return rows.map((r) => this.toRecord(r))
  }

  async softDelete(id: string): Promise<void> {
    const now = new Date().toISOString()
    this.db
      .prepare('UPDATE income_records SET deleted_at=@deleted_at, updated_at=@updated_at WHERE id=@id AND deleted_at IS NULL')
      .run({ id, deleted_at: now, updated_at: now })
  }

  private getRow(id: string): IncomeRow | undefined {
    return this.db
      .prepare('SELECT * FROM income_records WHERE id = ? AND deleted_at IS NULL')
      .get(id) as IncomeRow | undefined
  }

  private encryptPayload(payload: IncomePayload): string {
    return JSON.stringify(this.crypto.wrapKey(Buffer.from(JSON.stringify(payload), 'utf8'), this.vek))
  }

  private decryptPayload(encrypted: string): IncomePayload {
    const wrapped = JSON.parse(encrypted) as WrappedKey
    return JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as IncomePayload
  }

  private toRecord(row: IncomeRow): IncomeRecord {
    return {
      id: row.id,
      recordDate: row.record_date,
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
