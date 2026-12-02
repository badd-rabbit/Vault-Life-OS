import fs from 'node:fs'
import path from 'node:path'
import { dialog, type IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  emptyRequestSchema,
  profileClearAvatarResponseSchema,
  profileGetAvatarResponseSchema,
  profileGetResponseSchema,
  profileSetAvatarResponseSchema,
  profileUpdateDisplayNameRequestSchema,
  profileUpdateDisplayNameResponseSchema,
  type ProfileDto
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { AuthService } from '../../services/auth/auth-service'
import type { ProfileService } from '../../services/profile/profile-service'
import type { UserProfileRecord } from '@shared/domain/profile'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024

function toProfileDto(record: UserProfileRecord): ProfileDto {
  return {
    id: record.id,
    displayName: record.payload.displayName ?? null,
    avatar: record.payload.avatar
      ? {
          mimeType: record.payload.avatar.mimeType,
          sizeBytes: record.payload.avatar.sizeBytes,
          updatedAt: record.payload.avatar.updatedAt
        }
      : null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  }
}

function mimeFromExt(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  return null
}

export function registerProfileHandlers(
  ipcMain: IpcMain,
  services: { auth: AuthService; profile: ProfileService }
): void {
  const { auth, profile } = services

  handleValidated(
    ipcMain,
    IPC_CHANNELS.profile.get,
    emptyRequestSchema,
    profileGetResponseSchema,
    async () => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      const record = await profile.getProfile()
      return record ? toProfileDto(record) : null
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.profile.updateDisplayName,
    profileUpdateDisplayNameRequestSchema,
    profileUpdateDisplayNameResponseSchema,
    async (req) => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      const record = await profile.updateDisplayName(req.displayName)
      return toProfileDto(record)
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.profile.setAvatar,
    emptyRequestSchema,
    profileSetAvatarResponseSchema,
    async () => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      const open = await dialog.showOpenDialog({
        title: 'Select profile picture',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
      })
      if (open.canceled || !open.filePaths[0]) {
        return { ok: false, cancelled: true } as const
      }
      const filePath = open.filePaths[0]
      const mimeType = mimeFromExt(filePath)
      if (!mimeType) throw new Error('Unsupported avatar type')
      const stat = fs.statSync(filePath)
      if (!stat.isFile()) throw new Error('Invalid avatar file')
      if (stat.size > MAX_AVATAR_BYTES) throw new Error('Avatar file is too large')
      const bytes = fs.readFileSync(filePath)
      const record = await profile.setAvatar({ bytes, mimeType })
      return { ok: true, profile: toProfileDto(record) } as const
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.profile.clearAvatar,
    emptyRequestSchema,
    profileClearAvatarResponseSchema,
    async () => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      const record = await profile.clearAvatar()
      return toProfileDto(record)
    }
  )

  handleValidated(
    ipcMain,
    IPC_CHANNELS.profile.getAvatar,
    emptyRequestSchema,
    profileGetAvatarResponseSchema,
    async () => {
      if (!auth.isUnlocked()) throw new Error('Vault is locked')
      const data = await profile.getAvatarData()
      if (!data) return { ok: false, reason: 'not_found' } as const
      return { ok: true, dataUrl: data.dataUrl, mimeType: data.mimeType, updatedAt: data.updatedAt } as const
    }
  )
}
