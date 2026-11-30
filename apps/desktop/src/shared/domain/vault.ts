export const VAULT_ITEM_TYPES = ['password_login', 'secure_note', 'payment_card', 'identity'] as const

export type VaultItemType = (typeof VAULT_ITEM_TYPES)[number]

export interface VaultItemBase {
  id: string
  type: VaultItemType
  title: string
  tags: string[]
  folderId: string | null
  isFavorite: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export interface VaultItemSummary extends VaultItemBase {
  maskedPreview?: string
}

// Sensitive payload fields are encrypted at rest; DTOs must never expose raw secrets by default.
export interface VaultItemDetail extends VaultItemBase {
  payloadVersion: number
  safeMetadata: Record<string, string | number | boolean | null>
}

// Main-process only export shape. NEVER send over IPC or expose to renderer.
export interface VaultItemDecryptedExport extends VaultItemBase {
  payloadVersion: number
  sensitivePayload: Record<string, unknown>
}
