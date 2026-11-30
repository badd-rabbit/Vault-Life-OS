import { app } from 'electron'
import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { appVersionResponseSchema, emptyRequestSchema } from '@shared/ipc/contracts'
import { handleValidated } from '../validate'

export function registerAppHandlers(ipcMain: IpcMain): void {
  handleValidated(
    ipcMain,
    IPC_CHANNELS.app.version,
    emptyRequestSchema,
    appVersionResponseSchema,
    async () => ({ version: app.getVersion() })
  )
}
