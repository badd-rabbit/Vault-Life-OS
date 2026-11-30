import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  emptyRequestSchema,
  settingsGetManyRequestSchema,
  settingsGetManyResponseSchema,
  settingsGetRequestSchema,
  settingsGetResponseSchema,
  settingsListResponseSchema,
  settingsSetRequestSchema,
  settingsSetResponseSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { ActivityService } from '../../services/activity/activity-service'
import type { SettingsService } from '../../services/settings/settings-service'

export function registerSettingsHandlers(ipcMain: IpcMain, settings: SettingsService, activity?: ActivityService): void {
  handleValidated(ipcMain, IPC_CHANNELS.settings.get, settingsGetRequestSchema, settingsGetResponseSchema, async (req) => {
    const value = await settings.get(req.key)
    return { key: req.key, value }
  })

  handleValidated(
    ipcMain,
    IPC_CHANNELS.settings.getMany,
    settingsGetManyRequestSchema,
    settingsGetManyResponseSchema,
    async (req) => {
      const values = await settings.getMany(req.keys)
      return { settings: values as Record<string, unknown> }
    }
  )

  handleValidated(ipcMain, IPC_CHANNELS.settings.set, settingsSetRequestSchema, settingsSetResponseSchema, async (req) => {
    try {
      const value = await settings.set(req.key, req.value)
      void activity?.append({
        eventType: 'settings',
        result: 'success',
        metadata: { action: 'set', setting: req.key, scope: 'app_setting' }
      })
      return { key: req.key, value }
    } catch (err) {
      void activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'set', setting: req.key, scope: 'app_setting' }
      })
      throw err
    }
  })

  handleValidated(ipcMain, IPC_CHANNELS.settings.list, emptyRequestSchema, settingsListResponseSchema, async () => {
    return settings.list()
  })
}
