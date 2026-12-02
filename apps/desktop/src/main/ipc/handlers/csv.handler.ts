import { dialog, type IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  csvExportPlaintextRequestSchema,
  csvExportPlaintextResponseSchema,
  csvImportCommitRequestSchema,
  csvImportCommitResponseSchema,
  csvImportPreviewResponseSchema,
  csvTemplateResponseSchema,
  emptyRequestSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { AuthService } from '../../services/auth/auth-service'
import type { ActivityService } from '../../services/activity/activity-service'
import type { CsvImportExportService } from '../../services/csv/csv-import-export-service'

export function registerCsvHandlers(
  ipcMain: IpcMain,
  services: { auth: AuthService; activity: ActivityService; csv: CsvImportExportService }
): void {
  const { auth, activity, csv } = services

  handleValidated(
    ipcMain,
    IPC_CHANNELS.csv.template,
    emptyRequestSchema,
    csvTemplateResponseSchema,
    async () => {
      return { csv: csv.getTemplateCsv() }
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.csv.exportPlaintext,
    csvExportPlaintextRequestSchema,
    csvExportPlaintextResponseSchema,
    async (req) => {
      if (!req.confirmedPlaintext || !req.acknowledgeWarning) {
        throw new Error('CSV_EXPORT_CONFIRMATION_REQUIRED')
      }

      try {
        auth.requireRecentReauth()
      } catch {
        void activity.append({
          eventType: 'export',
          result: 'failure',
          metadata: { format: 'csv_plaintext', encrypted: false, reason: 'reauth_required' }
        })
        throw new Error('REAUTH_REQUIRED')
      }

      const save = await dialog.showSaveDialog({
        title: 'Export CSV (Plaintext)',
        defaultPath: 'vault-life-os-export.csv',
        filters: [{ name: 'CSV', extensions: ['csv'] }]
      })

      if (save.canceled || !save.filePath) {
        return { ok: false, cancelled: true } as const
      }

      return csv.exportPlaintextToFile({ filePath: save.filePath })
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.csv.importPreview,
    emptyRequestSchema,
    csvImportPreviewResponseSchema,
    async () => {
      try {
        auth.requireRecentReauth()
      } catch {
        void activity.append({
          eventType: 'import',
          result: 'failure',
          metadata: { format: 'csv_plaintext', phase: 'preview', reason: 'reauth_required' }
        })
        throw new Error('REAUTH_REQUIRED')
      }

      const open = await dialog.showOpenDialog({
        title: 'Import CSV',
        properties: ['openFile'],
        filters: [{ name: 'CSV', extensions: ['csv'] }]
      })

      if (open.canceled || !open.filePaths[0]) {
        return { ok: false, cancelled: true } as const
      }

      return csv.previewImportFile(open.filePaths[0])
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.csv.importCommit,
    csvImportCommitRequestSchema,
    csvImportCommitResponseSchema,
    async (req) => {
      try {
        auth.requireRecentReauth()
      } catch {
        void activity.append({
          eventType: 'import',
          result: 'failure',
          metadata: { format: 'csv_plaintext', phase: 'commit', reason: 'reauth_required' }
        })
        throw new Error('REAUTH_REQUIRED')
      }

      return csv.commitImport(req.importId)
    }
  )
}
