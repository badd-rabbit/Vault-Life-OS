import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  authBiometricStatusResponseSchema,
  authChangeMasterPasswordRequestSchema,
  authOkResponseSchema,
  authReauthRequestSchema,
  authReauthStatusResponseSchema,
  authRecoveryGenerateResponseSchema,
  authRecoveryStatusResponseSchema,
  authRecoveryUseRequestSchema,
  authResetVaultRequestSchema,
  authSetupRequestSchema,
  authStatusResponseSchema,
  authUnlockRequestSchema,
  emptyRequestSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { AuthService } from '../../services/auth/auth-service'

export function registerAuthHandlers(ipcMain: IpcMain, auth: AuthService): void {
  handleValidated(ipcMain, IPC_CHANNELS.auth.status, emptyRequestSchema, authStatusResponseSchema, async () => ({
    initialized: auth.isInitialized(),
    unlocked: auth.isUnlocked()
  }))
  handleValidated(ipcMain, IPC_CHANNELS.auth.setup, authSetupRequestSchema, authOkResponseSchema, async (req) => {
    auth.setup({ masterPassword: req.masterPassword })
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.unlock, authUnlockRequestSchema, authOkResponseSchema, async (req) => {
    auth.unlock(req.masterPassword)
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.lock, emptyRequestSchema, authOkResponseSchema, async () => {
    auth.lock()
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.reauth, authReauthRequestSchema, authOkResponseSchema, async (req) => {
    auth.reauth(req.masterPassword)
    return { ok: true }
  })
  handleValidated(
    ipcMain,
    IPC_CHANNELS.auth.changeMasterPassword,
    authChangeMasterPasswordRequestSchema,
    authOkResponseSchema,
    async (req) => {
      auth.changeMasterPassword(req.currentPassword, req.newMasterPassword)
      return { ok: true }
    }
  )
  handleValidated(ipcMain, IPC_CHANNELS.auth.reauthStatus, emptyRequestSchema, authReauthStatusResponseSchema, async () => ({
    recent: auth.hasRecentReauth(),
    windowMs: auth.getReauthWindowMs()
  }))
  handleValidated(ipcMain, IPC_CHANNELS.auth.recoveryStatus, emptyRequestSchema, authRecoveryStatusResponseSchema, async () => auth.getRecoveryStatus())
  handleValidated(
    ipcMain,
    IPC_CHANNELS.auth.recoveryGenerate,
    emptyRequestSchema,
    authRecoveryGenerateResponseSchema,
    async () => auth.generateRecoveryCode()
  )
  handleValidated(ipcMain, IPC_CHANNELS.auth.recoveryUse, authRecoveryUseRequestSchema, authOkResponseSchema, async (req) => {
    auth.useRecoveryCode(req.recoveryCode, req.newMasterPassword)
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.resetVault, authResetVaultRequestSchema, authOkResponseSchema, async (req) => {
    await auth.resetVault(req.confirmation)
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.biometricStatus, emptyRequestSchema, authBiometricStatusResponseSchema, async () => auth.getBiometricStatus())
  handleValidated(ipcMain, IPC_CHANNELS.auth.biometricEnroll, emptyRequestSchema, authOkResponseSchema, async () => {
    await auth.enrollBiometric()
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.biometricDisable, emptyRequestSchema, authOkResponseSchema, async () => {
    auth.disableBiometric()
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.unlockBiometric, emptyRequestSchema, authOkResponseSchema, async () => {
    await auth.unlockWithBiometric()
    return { ok: true }
  })
  handleValidated(ipcMain, IPC_CHANNELS.auth.reauthBiometric, emptyRequestSchema, authOkResponseSchema, async () => {
    await auth.reauthWithBiometric()
    return { ok: true }
  })
}
