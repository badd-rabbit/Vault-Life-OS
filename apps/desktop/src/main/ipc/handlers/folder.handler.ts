import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  folderCreateRequestSchema,
  folderCreateResponseSchema,
  folderDeleteRequestSchema,
  folderDeleteResponseSchema,
  folderListRequestSchema,
  folderListResponseSchema,
  folderSetFavoriteRequestSchema,
  folderSetFavoriteResponseSchema,
  folderUpdateRequestSchema,
  folderUpdateResponseSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { FolderService } from '../../services/folder/folder-service'
import type { FolderRecord } from '@shared/domain/folder'

function toFolderDto(f: FolderRecord) {
  return {
    id: f.id,
    kind: f.kind,
    isFavorite: f.isFavorite,
    colorToken: f.colorToken,
    displayName: f.payload.displayName,
    ...(f.payload.description ? { description: f.payload.description } : {})
  }
}

export function registerFolderHandlers(ipcMain: IpcMain, folder: FolderService): void {
  handleValidated(ipcMain, IPC_CHANNELS.folder.list, folderListRequestSchema, folderListResponseSchema, async (req) => {
    const folders = await folder.list({ kind: req?.kind })
    return folders.map((f) => ({
      id: f.id,
      kind: f.kind,
      isFavorite: f.isFavorite,
      colorToken: f.colorToken,
      displayName: f.payload.displayName
    }))
  })

  handleValidated(ipcMain, IPC_CHANNELS.folder.create, folderCreateRequestSchema, folderCreateResponseSchema, async (req) => {
    const created = await folder.create(req)
    return toFolderDto(created)
  })

  handleValidated(ipcMain, IPC_CHANNELS.folder.update, folderUpdateRequestSchema, folderUpdateResponseSchema, async (req) => {
    const { id, ...input } = req
    const updated = await folder.update(id, input)
    return toFolderDto(updated)
  })

  handleValidated(ipcMain, IPC_CHANNELS.folder.delete, folderDeleteRequestSchema, folderDeleteResponseSchema, async (req) => {
    await folder.softDelete(req.id)
    return { ok: true }
  })

  handleValidated(ipcMain, IPC_CHANNELS.folder.setFavorite, folderSetFavoriteRequestSchema, folderSetFavoriteResponseSchema, async (req) => {
    const updated = await folder.setFavorite(req.id, req.isFavorite)
    return toFolderDto(updated)
  })
}