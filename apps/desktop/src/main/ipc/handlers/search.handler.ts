import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { searchQueryRequestSchema, searchQueryResponseSchema } from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { SearchService } from '../../services/search/search-service'

export function registerSearchHandlers(ipcMain: IpcMain, search: SearchService): void {
  handleValidated(ipcMain, IPC_CHANNELS.search.query, searchQueryRequestSchema, searchQueryResponseSchema, async (req) => {
    return search.search(req)
  })
}