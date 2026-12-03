import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  generatorCopyRequestSchema,
  generatorCopyResponseSchema,
  generatorGenerateRequestSchema,
  generatorGenerateResponseSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { PasswordGeneratorService } from '../../services/password-generator/password-generator.service'
import type { ClipboardService } from '../../services/clipboard/clipboard-service'
import type { ActivityService } from '../../services/activity/activity-service'

export function registerGeneratorHandlers(
  ipcMain: IpcMain,
  services: { generator: PasswordGeneratorService; clipboard: ClipboardService; activity: ActivityService }
): void {
  handleValidated(
    ipcMain,
    IPC_CHANNELS.generator.generate,
    generatorGenerateRequestSchema,
    generatorGenerateResponseSchema,
    async (req) => {
      return services.generator.generate(req)
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.generator.copy,
    generatorCopyRequestSchema,
    generatorCopyResponseSchema,
    async (req) => {
      try {
        await services.clipboard.copyWithAutoClear(req.password)
        void services.activity.append({
          eventType: 'copy',
          result: 'success',
          metadata: { source: 'generator' }
        })
        return { ok: true }
      } catch (e) {
        void services.activity.append({
          eventType: 'copy',
          result: 'failure',
          metadata: { source: 'generator' }
        })
        throw e
      }
    }
  )
}
