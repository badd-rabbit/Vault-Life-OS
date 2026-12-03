import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  vaultCopyFieldResponseSchema,
  vaultCreateRequestSchema,
  vaultCreateResponseSchema,
  vaultDeleteRequestSchema,
  vaultDeleteResponseSchema,
  vaultDuplicateRequestSchema,
  vaultDuplicateResponseSchema,
  vaultGetForEditRequestSchema,
  vaultGetForEditResponseSchema,
  vaultGetRequestSchema,
  vaultGetResponseSchema,
  vaultListRequestSchema,
  vaultListResponseSchema,
  vaultRevealFieldResponseSchema,
  vaultSensitiveFieldRequestSchema,
  vaultSetFavoriteRequestSchema,
  vaultSetFavoriteResponseSchema,
  vaultSetFolderRequestSchema,
  vaultSetFolderResponseSchema,
  vaultUpdateRequestSchema,
  vaultUpdateResponseSchema
} from '@shared/ipc/contracts'
import { validatePayloadForType, type VaultItemTypeKey } from '@shared/domain/vault-schemas'
import { handleValidated } from '../validate'
import type { VaultService } from '../../services/vault/vault-service'
import type { AuthService } from '../../services/auth/auth-service'
import type { ActivityService } from '../../services/activity/activity-service'
import type { ClipboardService } from '../../services/clipboard/clipboard-service'

export function registerVaultHandlers(
  ipcMain: IpcMain,
  services: { vault: VaultService; auth: AuthService; activity: ActivityService; clipboard: ClipboardService }
): void {
  const { vault, auth, activity, clipboard } = services

  handleValidated(ipcMain, IPC_CHANNELS.vault.list, vaultListRequestSchema, vaultListResponseSchema, async (req) => vault.list(req ?? {}))
  handleValidated(ipcMain, IPC_CHANNELS.vault.get, vaultGetRequestSchema, vaultGetResponseSchema, async (req) => vault.get(req.id))
  handleValidated(ipcMain, IPC_CHANNELS.vault.create, vaultCreateRequestSchema, vaultCreateResponseSchema, async (req) => {
    try {
      const created = await vault.create(req)
      void activity.append({ eventType: 'create', itemId: created.id, itemType: created.type, result: 'success' })
      return created
    } catch (e) {
      void activity.append({ eventType: 'create', itemType: req.type, result: 'failure' })
      throw e
    }
  })
  handleValidated(ipcMain, IPC_CHANNELS.vault.update, vaultUpdateRequestSchema, vaultUpdateResponseSchema, async (req) => {
    try {
      let updated
      if (req.sensitivePayload !== undefined) {
        const existing = await vault.get(req.id)
        if (!existing) throw new Error('Vault item not found')
        const validated = validatePayloadForType(existing.type as VaultItemTypeKey, req.sensitivePayload)
        updated = await vault.update(req.id, { ...req, sensitivePayload: validated as Record<string, unknown> })
      } else {
        updated = await vault.update(req.id, req)
      }
      void activity.append({ eventType: 'update', itemId: updated.id, itemType: updated.type, result: 'success' })
      return updated
    } catch (e) {
      void activity.append({ eventType: 'update', itemId: req.id, result: 'failure' })
      throw e
    }
  })
  handleValidated(ipcMain, IPC_CHANNELS.vault.delete, vaultDeleteRequestSchema, vaultDeleteResponseSchema, async (req) => {
    try {
      await vault.delete(req.id)
      void activity.append({ eventType: 'delete', itemId: req.id, result: 'success' })
      return { ok: true }
    } catch (e) {
      void activity.append({ eventType: 'delete', itemId: req.id, result: 'failure' })
      throw e
    }
  })

  handleValidated(ipcMain, IPC_CHANNELS.vault.revealField, vaultSensitiveFieldRequestSchema, vaultRevealFieldResponseSchema, async (req) => {
    try {
      auth.requireRecentReauth()
    } catch {
      void activity.append({ eventType: 'reveal', itemId: req.id, result: 'failure', metadata: { reason: 'reauth_required', field: req.fieldKey } })
      throw new Error('REAUTH_REQUIRED')
    }
    try {
      const value = await vault.getSensitiveField(req.id, req.fieldKey)
      void activity.append({ eventType: 'reveal', itemId: req.id, result: 'success', metadata: { field: req.fieldKey } })
      return { value }
    } catch (e) {
      void activity.append({ eventType: 'reveal', itemId: req.id, result: 'failure', metadata: { field: req.fieldKey } })
      throw e
    }
  })

  handleValidated(ipcMain, IPC_CHANNELS.vault.copyField, vaultSensitiveFieldRequestSchema, vaultCopyFieldResponseSchema, async (req) => {
    try {
      auth.requireRecentReauth()
    } catch {
      void activity.append({ eventType: 'copy', itemId: req.id, result: 'failure', metadata: { reason: 'reauth_required', field: req.fieldKey } })
      throw new Error('REAUTH_REQUIRED')
    }
    try {
      const value = await vault.getSensitiveField(req.id, req.fieldKey)
      if (value !== null) await clipboard.copyWithAutoClear(value)
      void activity.append({ eventType: 'copy', itemId: req.id, result: 'success', metadata: { field: req.fieldKey, copied: value !== null } })
      return { ok: true }
    } catch (e) {
      void activity.append({ eventType: 'copy', itemId: req.id, result: 'failure', metadata: { field: req.fieldKey } })
      throw e
    }
  })

  handleValidated(ipcMain, IPC_CHANNELS.vault.getForEdit, vaultGetForEditRequestSchema, vaultGetForEditResponseSchema, async (req) => {
    try {
      auth.requireRecentReauth()
    } catch {
      void activity.append({ eventType: 'reveal', itemId: req.id, result: 'failure', metadata: { reason: 'reauth_required', action: 'edit_load' } })
      throw new Error('REAUTH_REQUIRED')
    }
    try {
      const item = await vault.getDecryptedForExport(req.id)
      if (!item) throw new Error('Vault item not found')
      void activity.append({ eventType: 'reveal', itemId: req.id, itemType: item.type, result: 'success', metadata: { action: 'edit_load' } })
      return { id: item.id, type: item.type, title: item.title, sensitivePayload: item.sensitivePayload }
    } catch (e) {
      void activity.append({ eventType: 'reveal', itemId: req.id, result: 'failure', metadata: { action: 'edit_load' } })
      throw e
    }
  })

  handleValidated(ipcMain, IPC_CHANNELS.vault.setFavorite, vaultSetFavoriteRequestSchema, vaultSetFavoriteResponseSchema, async (req) => {
    return vault.setFavorite(req.id, req.isFavorite)
  })

  handleValidated(ipcMain, IPC_CHANNELS.vault.setFolder, vaultSetFolderRequestSchema, vaultSetFolderResponseSchema, async (req) => {
    return vault.setFolder(req.id, req.folderId)
  })

  handleValidated(ipcMain, IPC_CHANNELS.vault.duplicate, vaultDuplicateRequestSchema, vaultDuplicateResponseSchema, async (req) => {
    try {
      auth.requireRecentReauth()
    } catch {
      void activity.append({ eventType: 'create', itemId: req.id, result: 'failure', metadata: { reason: 'reauth_required', action: 'duplicate' } })
      throw new Error('REAUTH_REQUIRED')
    }
    try {
      const duplicated = await vault.duplicate(req.id)
      void activity.append({
        eventType: 'create',
        itemId: duplicated.id,
        itemType: duplicated.type,
        result: 'success',
        metadata: { action: 'duplicate', originItemId: req.id }
      })
      return duplicated
    } catch (e) {
      void activity.append({ eventType: 'create', itemId: req.id, result: 'failure', metadata: { action: 'duplicate' } })
      throw e
    }
  })
}
