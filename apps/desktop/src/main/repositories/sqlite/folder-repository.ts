import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../../services/db/database'
import type { CryptoService, WrappedKey } from '../../services/crypto/crypto-service'
import type {
  CreateFolderInput,
  FolderListQuery,
  FolderRepository,
  UpdateFolderInput
} from '../interfaces/folder-repository'
import type { FolderPayload, FolderRecord } from '@shared/domain/folder'

interface FolderRow {
  id: string
  kind: string
  is_favorite: number
  color_token: string | null
  encrypted_payload: string
  payload_version: number
  created_at: string
  updated_at: string
  deleted_at: string | null
  sync_version: number
  last_synced_at: string | null
}

export class SqliteFolderRepository implements FolderRepository {
  constructor(
    private readonly db: AppDatabase,
    private readonly crypto: CryptoService,
    private readonly vek: Buffer
  ) {}

  async create(input: CreateFolderInput): Promise<FolderRecord> {
    const now = new Date().toISOString()
    const id = randomUUID()
    const encryptedPayload = this.encryptPayload(input.payload)
    this.db
      .prepare(
        `INSERT INTO folders (id,kind,is_favorite,color_token,encrypted_payload,payload_version,created_at,updated_at,deleted_at,sync_version,last_synced_at)
         VALUES (@id,@kind,@is_favorite,@color_token,@encrypted_payload,1,@created_at,@updated_at,NULL,0,NULL)`
      )
      .run({
        id,
        kind: input.kind,
        is_favorite: input.isFavorite ? 1 : 0,
        color_token: input.colorToken ?? null,
        encrypted_payload: encryptedPayload,
        created_at: now,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async update(id: string, input: UpdateFolderInput): Promise<FolderRecord> {
    const existing = this.getRow(id)
    if (!existing) throw new Error('Folder not found')
    const now = new Date().toISOString()
    this.db
      .prepare(
        `UPDATE folders
         SET kind=@kind, is_favorite=@is_favorite, color_token=@color_token, encrypted_payload=@encrypted_payload, updated_at=@updated_at
         WHERE id=@id AND deleted_at IS NULL`
      )
      .run({
        id,
        kind: input.kind ?? existing.kind,
        is_favorite: input.isFavorite === undefined ? existing.is_favorite : input.isFavorite ? 1 : 0,
        color_token: input.colorToken === undefined ? existing.color_token : input.colorToken,
        encrypted_payload: input.payload ? this.encryptPayload(input.payload) : existing.encrypted_payload,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async getById(id: string): Promise<FolderRecord | null> {
    const row = this.getRow(id)
    return row ? this.toRecord(row) : null
  }

  async list(query: FolderListQuery = {}): Promise<FolderRecord[]> {
    const clauses: string[] = []
    const params: Record<string, unknown> = {}
    if (!query.includeDeleted) clauses.push('deleted_at IS NULL')
    if (query.kind) {
      clauses.push('kind = @kind')
      params.kind = query.kind
    }
    if (query.favoriteOnly) {
      clauses.push('is_favorite = 1')
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const rows = this.db.prepare(`SELECT * FROM folders ${where} ORDER BY updated_at DESC`).all(params) as FolderRow[]
    return rows.map((r) => this.toRecord(r))
  }

  async softDelete(id: string): Promise<void> {
    const now = new Date().toISOString()
    this.db
      .prepare('UPDATE folders SET deleted_at=@deleted_at, updated_at=@updated_at WHERE id=@id AND deleted_at IS NULL')
      .run({ id, deleted_at: now, updated_at: now })
  }

  private getRow(id: string): FolderRow | undefined {
    return this.db.prepare('SELECT * FROM folders WHERE id = ? AND deleted_at IS NULL').get(id) as FolderRow | undefined
  }

  private encryptPayload(payload: FolderPayload): string {
    const wrapped = this.crypto.wrapKey(Buffer.from(JSON.stringify(payload), 'utf8'), this.vek)
    return JSON.stringify(wrapped)
  }

  private decryptPayload(encrypted: string): FolderPayload {
    const wrapped = JSON.parse(encrypted) as WrappedKey
    return JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as FolderPayload
  }

  private toRecord(row: FolderRow): FolderRecord {
    return {
      id: row.id,
      kind: row.kind as FolderRecord['kind'],
      isFavorite: row.is_favorite === 1,
      colorToken: row.color_token,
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
