import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  emptyRequestSchema,
  iconClearCacheResponseSchema,
  iconGetForVaultItemRequestSchema,
  iconGetResponseSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { AuthService } from '../../services/auth/auth-service'
import type { IconService } from '../../services/icons/icon-service'

export function registerIconsHandlers(
  ipcMain: IpcMain,
  services: { auth: AuthService; icons: IconService }
): void {
  const { auth, icons } = services

  handleValidated(
    ipcMain,
    IPC_CHANNELS.icons.getForVaultItem,
    iconGetForVaultItemRequestSchema,
    iconGetResponseSchema,
    async (req) => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      return icons.getForVaultItem(req.itemId)
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.icons.clearCache,
    emptyRequestSchema,
    iconClearCacheResponseSchema,
    async () => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      const res = await icons.clearCache()
      return { ok: true as const, clearedEntries: res.clearedEntries }
    }
  )
}
