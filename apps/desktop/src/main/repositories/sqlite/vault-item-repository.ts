import { randomUUID } from 'node:crypto'
import type { AppDatabase } from '../../services/db/database'
import type { CryptoService, WrappedKey } from '../../services/crypto/crypto-service'
import type {
  CreateVaultItemInput,
  UpdateVaultItemInput,
  VaultItemRepository,
  VaultListQuery
} from '../interfaces/vault-item-repository'
import type { VaultItemDecryptedExport, VaultItemDetail, VaultItemSummary } from '@shared/domain/vault'
import { SENSITIVE_FIELD_ALLOWLIST, type VaultItemTypeKey } from '@shared/domain/vault-schemas'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function normalizeTags(tags: string[] | undefined): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const raw of tags ?? []) {
    const tag = raw.trim()
    if (!tag) continue
    if (tag.length > 32) throw new Error('Tag is too long')
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(tag)
    if (result.length > 20) throw new Error('Too many tags')
  }
  return result
}

function normalizeFolderId(folderId: string | null | undefined): string | null {
  if (folderId === undefined || folderId === null || folderId === '') return null
  if (!UUID_RE.test(folderId)) throw new Error('Invalid folderId')
  return folderId
}

interface VaultItemRow {
  id: string
  type: string
  title: string
  encrypted_payload: string
  payload_version: number
  tags: string | null
  is_favorite: number
  folder_id: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export class SqliteVaultItemRepository implements VaultItemRepository {
  constructor(
    private readonly db: AppDatabase,
    private readonly crypto: CryptoService,
    private readonly vek: Buffer
  ) {}

  async create(input: CreateVaultItemInput): Promise<VaultItemDetail> {
    const now = new Date().toISOString()
    const id = randomUUID()
    const wrapped: WrappedKey = this.crypto.wrapKey(Buffer.from(JSON.stringify(input.sensitivePayload), 'utf8'), this.vek)
    const tags = normalizeTags(input.tags)
    const folderId = normalizeFolderId(input.folderId)
    const isFavorite = input.isFavorite === true
    this.db
      .prepare(
        `INSERT INTO vault_items (id,type,title,encrypted_payload,payload_version,tags,is_favorite,folder_id,created_at,updated_at,deleted_at,sync_version,last_synced_at)
         VALUES (@id,@type,@title,@encrypted_payload,@payload_version,@tags,@is_favorite,@folder_id,@created_at,@updated_at,NULL,0,NULL)`
      )
      .run({
        id,
        type: input.type,
        title: input.title,
        encrypted_payload: JSON.stringify(wrapped),
        payload_version: 1,
        tags: JSON.stringify(tags),
        is_favorite: isFavorite ? 1 : 0,
        folder_id: folderId,
        created_at: now,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async update(id: string, input: UpdateVaultItemInput): Promise<VaultItemDetail> {
    const existing = this.getRow(id)
    if (!existing) throw new Error('Vault item not found')
    const now = new Date().toISOString()
    const title = input.title ?? existing.title
    const tags = JSON.stringify(input.tags !== undefined ? normalizeTags(input.tags) : JSON.parse(existing.tags ?? '[]'))
    const folderId = input.folderId !== undefined ? normalizeFolderId(input.folderId) : existing.folder_id
    const isFavorite = input.isFavorite !== undefined ? input.isFavorite : existing.is_favorite === 1
    const encryptedPayload =
      input.sensitivePayload !== undefined
        ? JSON.stringify(this.crypto.wrapKey(Buffer.from(JSON.stringify(input.sensitivePayload), 'utf8'), this.vek))
        : existing.encrypted_payload
    this.db
      .prepare(
        `UPDATE vault_items
         SET title=@title, tags=@tags, folder_id=@folder_id, is_favorite=@is_favorite, encrypted_payload=@encrypted_payload, updated_at=@updated_at
         WHERE id=@id AND deleted_at IS NULL`
      )
      .run({
        id,
        title,
        tags,
        folder_id: folderId,
        is_favorite: isFavorite ? 1 : 0,
        encrypted_payload: encryptedPayload,
        updated_at: now
      })
    return (await this.getById(id))!
  }

  async getById(id: string): Promise<VaultItemDetail | null> {
    const row = this.getRow(id)
    if (!row) return null
    return this.toDetail(row)
  }

  async list(query: VaultListQuery): Promise<VaultItemSummary[]> {
    const clauses: string[] = []
    const params: Record<string, unknown> = {}
    if (!query.includeDeleted) clauses.push('deleted_at IS NULL')
    if (query.type) {
      clauses.push('type = @type')
      params.type = query.type
    }
    if (query.search) {
      clauses.push('(title LIKE @search OR tags LIKE @search)')
      params.search = `%${query.search}%`
    }
    if (query.folderId !== undefined) {
      if (query.folderId === null) {
        clauses.push('folder_id IS NULL')
      } else {
        clauses.push('folder_id = @folder_id')
        params.folder_id = normalizeFolderId(query.folderId)
      }
    }
    if (query.favoriteOnly === true) {
      clauses.push('is_favorite = 1')
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const rows = this.db
      .prepare(`SELECT * FROM vault_items ${where} ORDER BY updated_at DESC`)
      .all(params) as VaultItemRow[]
    return rows.map((r) => this.toSummary(r))
  }

  async softDelete(id: string): Promise<void> {
    const now = new Date().toISOString()
    this.db.prepare(`UPDATE vault_items SET deleted_at=@deleted_at, updated_at=@updated_at WHERE id=@id AND deleted_at IS NULL`).run({
      id,
      deleted_at: now,
      updated_at: now
    })
  }

  async getSensitiveField(id: string, fieldKey: string): Promise<string | null> {
    const row = this.getRow(id)
    if (!row) return null
    const type = row.type as VaultItemTypeKey
    const allowed = SENSITIVE_FIELD_ALLOWLIST[type] ?? []
    if (!allowed.includes(fieldKey)) {
      throw new Error('FIELD_NOT_ALLOWED')
    }
    const wrapped = JSON.parse(row.encrypted_payload) as WrappedKey
    const payload = JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as Record<string, unknown>
    const value = payload[fieldKey]
    if (value === undefined || value === null) return null
    return String(value)
  }

  // Main-process export only. NEVER expose via IPC.
  async getDecryptedForExport(id: string): Promise<VaultItemDecryptedExport | null> {
    const row = this.getRow(id)
    if (!row) return null
    const wrapped = JSON.parse(row.encrypted_payload) as WrappedKey
    const payload = JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as Record<string, unknown>
    return {
      id: row.id,
      type: row.type as VaultItemDecryptedExport['type'],
      title: row.title,
      tags: JSON.parse(row.tags ?? '[]') as string[],
      folderId: row.folder_id ?? null,
      isFavorite: row.is_favorite === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      payloadVersion: row.payload_version,
      sensitivePayload: payload
    }
  }

  private getRow(id: string): VaultItemRow | undefined {
    return this.db.prepare('SELECT * FROM vault_items WHERE id = ? AND deleted_at IS NULL').get(id) as VaultItemRow | undefined
  }

  private toSummary(row: VaultItemRow): VaultItemSummary {
    return {
      id: row.id,
      type: row.type as VaultItemSummary['type'],
      title: row.title,
      tags: JSON.parse(row.tags ?? '[]') as string[],
      folderId: row.folder_id ?? null,
      isFavorite: row.is_favorite === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    }
  }

  private toDetail(row: VaultItemRow): VaultItemDetail {
    const wrapped = JSON.parse(row.encrypted_payload) as WrappedKey
    const payload = JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as Record<string, unknown>
    // Never return raw sensitive payload by default; return safe metadata only.
    const safeMetadata = this.buildSafeMetadata(row.type, payload)
    return {
      id: row.id,
      type: row.type as VaultItemDetail['type'],
      title: row.title,
      tags: JSON.parse(row.tags ?? '[]') as string[],
      folderId: row.folder_id ?? null,
      isFavorite: row.is_favorite === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      payloadVersion: row.payload_version,
      safeMetadata
    }
  }

  private buildSafeMetadata(type: string, payload: Record<string, unknown>): Record<string, string | number | boolean | null> {
    const pick = (key: string): string | number | boolean | null => {
      const v = payload[key]
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v
      return null
    }
    if (type === 'password_login') {
      return { website: pick('website'), url: pick('url'), username: pick('username'), hasPassword: Boolean(payload['password']) }
    }
    if (type === 'secure_note') {
      return { hasNote: Boolean(payload['noteBody']) }
    }
    if (type === 'payment_card' || type === 'identity') {
      const cardNumber = typeof payload['cardNumber'] === 'string' ? payload['cardNumber'] : ''
      const last4 = cardNumber ? cardNumber.slice(-4) : null
      return { subtype: pick('subtype'), cardholderName: pick('cardholderName'), last4, hasSensitiveData: true }
    }
    return {}
  }
}
