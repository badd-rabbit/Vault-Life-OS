import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { activityListRequestSchema, activityListResponseSchema } from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { AuthService } from '../../services/auth/auth-service'
import type { ActivityService } from '../../services/activity/activity-service'

export function registerActivityHandlers(
  ipcMain: IpcMain,
  services: { auth: AuthService; activity: ActivityService }
): void {
  const { auth, activity } = services

  handleValidated(
    ipcMain,
    IPC_CHANNELS.activity.list,
    activityListRequestSchema,
    activityListResponseSchema,
    async (req) => {
      if (!auth.isUnlocked()) {
        throw new Error('Vault is locked')
      }
      return activity.list(req ?? {})
    }
  )
}
