import type { VaultItemDecryptedExport, VaultItemDetail, VaultItemSummary, VaultItemType } from '@shared/domain/vault'

export interface CreateVaultItemInput {
  type: VaultItemType
  title: string
  tags?: string[]
  folderId?: string | null
  isFavorite?: boolean
  sensitivePayload: Record<string, unknown>
}

export interface UpdateVaultItemInput {
  title?: string
  tags?: string[]
  folderId?: string | null
  isFavorite?: boolean
  sensitivePayload?: Record<string, unknown>
}

export interface VaultListQuery {
  type?: VaultItemType
  search?: string
  includeDeleted?: boolean
  folderId?: string | null
  favoriteOnly?: boolean
}

export interface VaultItemRepository {
  create(input: CreateVaultItemInput): Promise<VaultItemDetail>
  update(id: string, input: UpdateVaultItemInput): Promise<VaultItemDetail>
  getById(id: string): Promise<VaultItemDetail | null>
  list(query: VaultListQuery): Promise<VaultItemSummary[]>
  softDelete(id: string): Promise<void>
  getSensitiveField(id: string, fieldKey: string): Promise<string | null>
  getDecryptedForExport(id: string): Promise<VaultItemDecryptedExport | null>
}
