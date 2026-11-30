export type FolderKind = 'password' | 'note'

export interface FolderPayload {
  displayName: string
  description?: string
}

export interface FolderRecord {
  id: string
  kind: FolderKind
  isFavorite: boolean
  colorToken: string | null
  payloadVersion: number
  payload: FolderPayload
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  syncVersion: number
  lastSyncedAt: string | null
}
