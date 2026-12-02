import fs from 'node:fs'
import path from 'node:path'
import { dialog, type IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  activityClearRequestSchema,
  activityClearResponseSchema,
  activityExportResponseSchema,
  activityListRequestSchema,
  activityListResponseSchema,
  emptyRequestSchema
} from '@shared/ipc/contracts'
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

  handleValidated(
    ipcMain,
    IPC_CHANNELS.activity.export,
    emptyRequestSchema,
    activityExportResponseSchema,
    async () => {
      if (!auth.isUnlocked()) {
        throw new Error('Vault is locked')
      }
      try {
        auth.requireRecentReauth()
      } catch {
        void activity.append({
          eventType: 'export',
          result: 'failure',
          metadata: { format: 'activity_log_json', reason: 'reauth_required' }
        })
        throw new Error('REAUTH_REQUIRED')
      }

      const save = await dialog.showSaveDialog({
        title: 'Export Activity Log (Metadata-only JSON)',
        defaultPath: 'vault-life-os-activity-log.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
      })
      if (save.canceled || !save.filePath) {
        return { ok: false, cancelled: true } as const
      }

      try {
        const items = await activity.listAllForExport(10000)
        const payload = {
          format: 'vlos-activity-log',
          formatVersion: 1,
          exportedAt: new Date().toISOString(),
          itemCount: items.length,
          items
        }
        fs.mkdirSync(path.dirname(save.filePath), { recursive: true })
        fs.writeFileSync(save.filePath, JSON.stringify(payload, null, 2), {
          encoding: 'utf8',
          mode: 0o600
        })
        void activity.append({
          eventType: 'export',
          result: 'success',
          metadata: { format: 'activity_log_json', itemCount: items.length }
        })
        return { ok: true, basename: path.basename(save.filePath), itemCount: items.length } as const
      } catch (err) {
        void activity.append({
          eventType: 'export',
          result: 'failure',
          metadata: { format: 'activity_log_json', reason: 'export_failed' }
        })
        throw err
      }
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.activity.clear,
    activityClearRequestSchema,
    activityClearResponseSchema,
    async (req) => {
      if (!auth.isUnlocked()) {
        throw new Error('Vault is locked')
      }
      if (req.confirmed !== true) {
        throw new Error('CONFIRMATION_REQUIRED')
      }
      try {
        auth.requireRecentReauth()
      } catch {
        void activity.append({
          eventType: 'clear',
          result: 'failure',
          metadata: { action: 'clear', reason: 'reauth_required' }
        })
        throw new Error('REAUTH_REQUIRED')
      }
      const result = await activity.clearAll()
      return { ok: true, clearedCount: result.clearedCount }
    }
  )
}
