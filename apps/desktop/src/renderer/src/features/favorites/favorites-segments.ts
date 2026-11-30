import type { FolderListItemDto, VaultItemSummaryDto } from '@shared/ipc/contracts'

export interface FavoriteSegments {
  folders: FolderListItemDto[]
  credentials: VaultItemSummaryDto[]
  notes: VaultItemSummaryDto[]
}

const CREDENTIAL_TYPES = new Set(['password_login', 'payment_card', 'identity'])

export function segmentFavorites(folders: FolderListItemDto[], vaultItems: VaultItemSummaryDto[]): FavoriteSegments {
  return {
    folders: folders.filter((f) => f.isFavorite),
    credentials: vaultItems.filter((v) => v.isFavorite && CREDENTIAL_TYPES.has(v.type)),
    notes: vaultItems.filter((v) => v.isFavorite && v.type === 'secure_note')
  }
}