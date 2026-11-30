import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteFolderRepository } from '../../repositories/sqlite/folder-repository'
import type {
  CreateFolderInput,
  FolderListQuery,
  UpdateFolderInput
} from '../../repositories/interfaces/folder-repository'
import type { FolderRecord } from '@shared/domain/folder'
import type { ActivityService } from '../activity/activity-service'

const COLOR_TOKEN_RE = /^[a-z0-9_-]{1,24}$/

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function normalizeDisplayName(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error('Folder name is required')
  if (trimmed.length > 80) throw new Error('Folder name is too long')
  if (hasControlChars(trimmed)) throw new Error('Folder name contains invalid characters')
  return trimmed
}

function normalizeDescription(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.length > 280) throw new Error('Folder description is too long')
  if (hasControlChars(trimmed)) throw new Error('Folder description contains invalid characters')
  return trimmed
}

function normalizeColorToken(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const trimmed = value.trim().toLowerCase()
  if (!COLOR_TOKEN_RE.test(trimmed)) throw new Error('Invalid folder color token')
  return trimmed
}

function normalizeCreateInput(input: CreateFolderInput): CreateFolderInput {
  return {
    kind: input.kind,
    isFavorite: input.isFavorite === true,
    colorToken: normalizeColorToken(input.colorToken) ?? null,
    payload: {
      displayName: normalizeDisplayName(input.payload.displayName),
      ...(normalizeDescription(input.payload.description) ? { description: normalizeDescription(input.payload.description) } : {})
    }
  }
}

function normalizeUpdateInput(input: UpdateFolderInput): UpdateFolderInput {
  const out: UpdateFolderInput = {}
  if (input.kind !== undefined) out.kind = input.kind
  if (input.isFavorite !== undefined) out.isFavorite = input.isFavorite
  if (input.colorToken !== undefined) out.colorToken = normalizeColorToken(input.colorToken) ?? null
  if (input.payload !== undefined) {
    out.payload = {
      displayName: normalizeDisplayName(input.payload.displayName),
      ...(normalizeDescription(input.payload.description)
        ? { description: normalizeDescription(input.payload.description) }
        : {})
    }
  }
  return out
}

export class FolderService {
  private repo: SqliteFolderRepository | null = null
  private db: AppDatabase | null = null

  constructor(
    private readonly crypto: CryptoService,
    private readonly activity?: ActivityService
  ) {}

  bind(db: AppDatabase, vek: Buffer): void {
    this.db = db
    this.repo = new SqliteFolderRepository(db, this.crypto, vek)
  }

  unbind(): void {
    this.repo = null
    this.db = null
  }

  private getRepo(): SqliteFolderRepository {
    if (!this.repo) throw new Error('Vault is locked')
    return this.repo
  }

  private getDb(): AppDatabase {
    if (!this.db) throw new Error('Vault is locked')
    return this.db
  }

  async create(input: CreateFolderInput): Promise<FolderRecord> {
    const normalized = normalizeCreateInput(input)
    try {
      const created = await this.getRepo().create(normalized)
      void this.activity?.append({
        eventType: 'create',
        itemId: created.id,
        itemType: `folder:${created.kind}`,
        result: 'success',
        metadata: { entity: 'folder', kind: created.kind }
      })
      return created
    } catch (err) {
      void this.activity?.append({
        eventType: 'create',
        itemType: `folder:${normalized.kind}`,
        result: 'failure',
        metadata: { entity: 'folder', kind: normalized.kind }
      })
      throw err
    }
  }

  async update(id: string, input: UpdateFolderInput): Promise<FolderRecord> {
    const normalized = normalizeUpdateInput(input)
    try {
      const updated = await this.getRepo().update(id, normalized)
      void this.activity?.append({
        eventType: 'update',
        itemId: updated.id,
        itemType: `folder:${updated.kind}`,
        result: 'success',
        metadata: { entity: 'folder', kind: updated.kind }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'update',
        itemId: id,
        result: 'failure',
        metadata: { entity: 'folder' }
      })
      throw err
    }
  }

  async get(id: string): Promise<FolderRecord | null> {
    return this.getRepo().getById(id)
  }

  async list(query: FolderListQuery = {}): Promise<FolderRecord[]> {
    return this.getRepo().list(query)
  }

  async setFavorite(id: string, isFavorite: boolean): Promise<FolderRecord> {
    try {
      const updated = await this.getRepo().update(id, { isFavorite })
      void this.activity?.append({
        eventType: 'favorite',
        itemId: updated.id,
        itemType: `folder:${updated.kind}`,
        result: 'success',
        metadata: { entity: 'folder', kind: updated.kind, isFavorite }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'favorite',
        itemId: id,
        result: 'failure',
        metadata: { entity: 'folder', isFavorite }
      })
      throw err
    }
  }

  async softDelete(id: string): Promise<void> {
    const repo = this.getRepo()
    const db = this.getDb()
    const existing = await repo.getById(id)
    if (!existing) {
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        result: 'failure',
        metadata: { entity: 'folder' }
      })
      throw new Error('Folder not found')
    }
    const now = new Date().toISOString()
    try {
      const tx = db.transaction(() => {
        db.prepare('UPDATE vault_items SET folder_id=NULL, updated_at=@updated_at WHERE folder_id=@folder_id AND deleted_at IS NULL').run({
          folder_id: id,
          updated_at: now
        })
        db.prepare('UPDATE folders SET deleted_at=@deleted_at, updated_at=@updated_at WHERE id=@id AND deleted_at IS NULL').run({
          id,
          deleted_at: now,
          updated_at: now
        })
      })
      tx()
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        itemType: `folder:${existing.kind}`,
        result: 'success',
        metadata: { entity: 'folder', kind: existing.kind }
      })
    } catch (err) {
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        itemType: `folder:${existing.kind}`,
        result: 'failure',
        metadata: { entity: 'folder', kind: existing.kind }
      })
      throw err
    }
  }
}
