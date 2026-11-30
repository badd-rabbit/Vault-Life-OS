import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteVaultItemRepository } from '../../repositories/sqlite/vault-item-repository'
import type {
  CreateVaultItemInput,
  UpdateVaultItemInput,
  VaultListQuery
} from '../../repositories/interfaces/vault-item-repository'
import type { VaultItemDecryptedExport, VaultItemDetail, VaultItemSummary } from '@shared/domain/vault'
import type { ActivityService } from '../activity/activity-service'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function isFolderKindCompatible(folderKind: string, itemType: string): boolean {
  if (folderKind === 'password') return ['password_login', 'payment_card', 'identity'].includes(itemType)
  if (folderKind === 'note') return itemType === 'secure_note'
  return false
}

export class VaultService {
  private repo: SqliteVaultItemRepository | null = null
  private db: AppDatabase | null = null

  constructor(
    private readonly crypto: CryptoService,
    private readonly activity?: ActivityService
  ) {}

  bind(db: AppDatabase, vek: Buffer): void {
    this.db = db
    this.repo = new SqliteVaultItemRepository(db, this.crypto, vek)
  }

  unbind(): void {
    this.repo = null
    this.db = null
  }

  private getRepo(): SqliteVaultItemRepository {
    if (!this.repo) throw new Error('Vault is locked')
    return this.repo
  }

  private getDb(): AppDatabase {
    if (!this.db) throw new Error('Vault is locked')
    return this.db
  }

  private validateFolderAssignment(folderId: string, itemType: string): void {
    if (!UUID_RE.test(folderId)) throw new Error('Invalid folderId')
    const folder = this.getDb()
      .prepare('SELECT id, kind, deleted_at FROM folders WHERE id = ?')
      .get(folderId) as { id: string; kind: string; deleted_at: string | null } | undefined
    if (!folder || folder.deleted_at) throw new Error('Folder not found')
    if (!isFolderKindCompatible(folder.kind, itemType)) throw new Error('Folder kind is not compatible with item type')
  }

  async list(query: VaultListQuery = {}): Promise<VaultItemSummary[]> {
    return this.getRepo().list(query)
  }

  async get(id: string): Promise<VaultItemDetail | null> {
    return this.getRepo().getById(id)
  }

  async create(input: CreateVaultItemInput): Promise<VaultItemDetail> {
    if (input.folderId) this.validateFolderAssignment(input.folderId, input.type)
    return this.getRepo().create(input)
  }

  async update(id: string, input: UpdateVaultItemInput): Promise<VaultItemDetail> {
    if (input.folderId !== undefined && input.folderId !== null) {
      const existing = await this.getRepo().getById(id)
      if (!existing) throw new Error('Vault item not found')
      this.validateFolderAssignment(input.folderId, existing.type)
    }
    return this.getRepo().update(id, input)
  }

  async delete(id: string): Promise<void> {
    return this.getRepo().softDelete(id)
  }

  async getSensitiveField(id: string, fieldKey: string): Promise<string | null> {
    return this.getRepo().getSensitiveField(id, fieldKey)
  }

  /** Main-process export only. NEVER expose via IPC/preload/renderer. */
  async getDecryptedForExport(id: string): Promise<VaultItemDecryptedExport | null> {
    return this.getRepo().getDecryptedForExport(id)
  }

  async setFavorite(id: string, isFavorite: boolean): Promise<VaultItemDetail> {
    try {
      const item = await this.getRepo().getById(id)
      if (!item) throw new Error('Vault item not found')
      const updated = await this.getRepo().update(id, { isFavorite })
      void this.activity?.append({
        eventType: 'favorite',
        itemId: id,
        itemType: item.type,
        result: 'success',
        metadata: { entity: 'vault_item', isFavorite }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'favorite',
        itemId: id,
        result: 'failure',
        metadata: { entity: 'vault_item', isFavorite }
      })
      throw err
    }
  }

  async setFolder(id: string, folderId: string | null): Promise<VaultItemDetail> {
    try {
      const item = await this.getRepo().getById(id)
      if (!item) throw new Error('Vault item not found')

      let updated: VaultItemDetail
      if (folderId === null) {
        updated = await this.getRepo().update(id, { folderId: null })
      } else {
        this.validateFolderAssignment(folderId, item.type)
        updated = await this.getRepo().update(id, { folderId })
      }

      void this.activity?.append({
        eventType: 'move',
        itemId: id,
        itemType: item.type,
        result: 'success',
        metadata: { entity: 'vault_item', toFolderIdPresent: folderId !== null }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'move',
        itemId: id,
        result: 'failure',
        metadata: { entity: 'vault_item', toFolderIdPresent: folderId !== null }
      })
      throw err
    }
  }

  async duplicate(id: string): Promise<VaultItemDetail> {
    const original = await this.getDecryptedForExport(id)
    if (!original) throw new Error('Vault item not found')

    let folderId = original.folderId ?? null
    if (folderId !== null) {
      if (!UUID_RE.test(folderId)) throw new Error('Invalid folderId')
      const folder = this.getDb()
        .prepare('SELECT id, kind, deleted_at FROM folders WHERE id = ?')
        .get(folderId) as { id: string; kind: string; deleted_at: string | null } | undefined
      if (!folder || folder.deleted_at || !isFolderKindCompatible(folder.kind, original.type)) {
        folderId = null
      }
    }

    const baseTitle = original.title?.trim() || 'Untitled note'
    const title = `${baseTitle} (Copy)`
    return this.getRepo().create({
      type: original.type as CreateVaultItemInput['type'],
      title,
      tags: original.tags ?? [],
      folderId,
      isFavorite: false,
      sensitivePayload: original.sensitivePayload
    })
  }
}
