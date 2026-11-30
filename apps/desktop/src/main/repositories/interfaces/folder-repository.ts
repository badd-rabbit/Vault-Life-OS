import type { FolderKind, FolderPayload, FolderRecord } from '@shared/domain/folder'

export interface CreateFolderInput {
  kind: FolderKind
  isFavorite?: boolean
  colorToken?: string | null
  payload: FolderPayload
}

export interface UpdateFolderInput {
  kind?: FolderKind
  isFavorite?: boolean
  colorToken?: string | null
  payload?: FolderPayload
}

export interface FolderListQuery {
  kind?: FolderKind
  favoriteOnly?: boolean
  includeDeleted?: boolean
}

export interface FolderRepository {
  create(input: CreateFolderInput): Promise<FolderRecord>
  update(id: string, input: UpdateFolderInput): Promise<FolderRecord>
  getById(id: string): Promise<FolderRecord | null>
  list(query?: FolderListQuery): Promise<FolderRecord[]>
  softDelete(id: string): Promise<void>
}
