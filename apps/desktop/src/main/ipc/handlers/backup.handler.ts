import { dialog, type IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { backupExportRequestSchema, backupExportResponseSchema } from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { AuthService } from '../../services/auth/auth-service'
import type { ActivityService } from '../../services/activity/activity-service'
import type { ExportService } from '../../services/backup/export-service'

export function registerBackupHandlers(
  ipcMain: IpcMain,
  services: { auth: AuthService; activity: ActivityService; export: ExportService }
): void {
  const { auth, activity, export: exportSvc } = services

  handleValidated(ipcMain, IPC_CHANNELS.backup.export, backupExportRequestSchema, backupExportResponseSchema, async (req) => {
    try {
      auth.requireRecentReauth()
    } catch {
      void activity.append({ eventType: 'export', result: 'failure', metadata: { formatVersion: 1, encrypted: true, reason: 'reauth_required' } })
      throw new Error('REAUTH_REQUIRED')
    }

    try {
      exportSvc.validatePassphrase(req.exportPassphrase, req.confirmPassphrase)
    } catch (err) {
      void activity.append({ eventType: 'export', result: 'failure', metadata: { formatVersion: 1, encrypted: true, reason: 'validation_failed' } })
      throw err
    }

    const save = await dialog.showSaveDialog({
      title: 'Export Vault',
      defaultPath: 'vault-life-os-export.vlos.json',
      filters: [{ name: 'Vault Life OS Export', extensions: ['json'] }]
    })

    if (save.canceled || !save.filePath) {
      return { ok: false, cancelled: true } as const
    }

    return exportSvc.exportToFile({
      exportPassphrase: req.exportPassphrase,
      confirmPassphrase: req.confirmPassphrase,
      filePath: save.filePath
    })
  })
}
