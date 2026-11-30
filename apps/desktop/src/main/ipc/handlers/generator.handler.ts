import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { generatorGenerateRequestSchema, generatorGenerateResponseSchema } from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { PasswordGeneratorService } from '../../services/password-generator/password-generator.service'

export function registerGeneratorHandlers(ipcMain: IpcMain, generator: PasswordGeneratorService): void {
  handleValidated(
    ipcMain,
    IPC_CHANNELS.generator.generate,
    generatorGenerateRequestSchema,
    generatorGenerateResponseSchema,
    async (req) => {
      return generator.generate(req)
    }
  )
}
