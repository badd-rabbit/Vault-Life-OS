import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { nativeImage } from 'electron'
import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteProfileRepository } from '../../repositories/sqlite/profile-repository'
import type { ProfileAvatarMeta, AvatarMimeType, UserProfileRecord } from '@shared/domain/profile'
import type { ActivityService } from '../activity/activity-service'

const ALLOWED_AVATAR_MIME_TYPES: ReadonlySet<AvatarMimeType> = new Set(['image/png', 'image/jpeg', 'image/webp'])
const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const MAX_AVATAR_DIMENSION = 2048
const MAX_DISPLAY_NAME_LENGTH = 80

const EXT_BY_MIME: Record<AvatarMimeType, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp'
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

export interface SetAvatarInput {
  bytes: Buffer
  mimeType: string
}

export class ProfileService {
  private repo: SqliteProfileRepository | null = null

  constructor(
    private readonly crypto: CryptoService,
    private readonly avatarsDir: string,
    private readonly activity?: ActivityService
  ) {}

  bind(db: AppDatabase, vek: Buffer): void {
    this.repo = new SqliteProfileRepository(db, this.crypto, vek)
  }

  unbind(): void {
    this.repo = null
  }

  private getRepo(): SqliteProfileRepository {
    if (!this.repo) throw new Error('Vault is locked')
    return this.repo
  }

  async getProfile(): Promise<UserProfileRecord | null> {
    return this.getRepo().get()
  }

  async updateDisplayName(displayName: string | null): Promise<UserProfileRecord> {
    try {
      const normalized = this.normalizeDisplayName(displayName)
      const existing = await this.getRepo().get()
      const payload = {
        ...(existing?.payload ?? {}),
        displayName: normalized ?? undefined
      }
      if (!normalized) delete payload.displayName
      const result = await this.getRepo().upsert({ payload })
      void this.activity?.append({
        eventType: 'settings',
        result: 'success',
        metadata: { action: normalized ? 'profile_display_name_set' : 'profile_display_name_clear', entity: 'profile' }
      })
      return result
    } catch (err) {
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'profile_display_name_set', entity: 'profile' }
      })
      throw err
    }
  }

  async setAvatar(input: SetAvatarInput): Promise<UserProfileRecord> {
    const mimeType = this.assertAllowedMimeType(input.mimeType)
    this.assertValidAvatarImage(input.bytes, mimeType)

    fs.mkdirSync(this.avatarsDir, { recursive: true })
    const fileName = `${randomUUID()}${EXT_BY_MIME[mimeType]}`
    this.assertSafeFileName(fileName)
    const targetPath = this.resolveManagedAvatarPath(fileName)

    const existing = await this.getRepo().get()
    const oldFileName = existing?.payload.avatar?.fileName

    fs.writeFileSync(targetPath, input.bytes, { mode: 0o600 })

    const avatar: ProfileAvatarMeta = {
      fileName,
      mimeType,
      sizeBytes: input.bytes.byteLength,
      updatedAt: new Date().toISOString()
    }

    try {
      const updated = await this.getRepo().upsert({
        payload: {
          ...(existing?.payload ?? {}),
          avatar
        }
      })
      if (oldFileName && oldFileName !== fileName) {
        this.deleteManagedAvatarFile(oldFileName)
      }
      void this.activity?.append({
        eventType: 'settings',
        result: 'success',
        metadata: { action: 'profile_avatar_set', entity: 'profile' }
      })
      return updated
    } catch (err) {
      this.deleteManagedAvatarFile(fileName)
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'profile_avatar_set', entity: 'profile' }
      })
      throw err
    }
  }

  async clearAvatar(): Promise<UserProfileRecord> {
    try {
      const existing = await this.getRepo().get()
      const oldFileName = existing?.payload.avatar?.fileName
      const payload = { ...(existing?.payload ?? {}) }
      delete payload.avatar
      const updated = await this.getRepo().upsert({ payload: { ...payload, avatar: null } })
      if (oldFileName) this.deleteManagedAvatarFile(oldFileName)
      void this.activity?.append({
        eventType: 'settings',
        result: 'success',
        metadata: { action: 'profile_avatar_clear', entity: 'profile' }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'profile_avatar_clear', entity: 'profile' }
      })
      throw err
    }
  }

  async getAvatarPath(): Promise<string | null> {
    const existing = await this.getRepo().get()
    const fileName = existing?.payload.avatar?.fileName
    if (!fileName) return null
    const resolved = this.resolveManagedAvatarPath(fileName)
    return fs.existsSync(resolved) ? resolved : null
  }

  async getAvatarData(): Promise<{ dataUrl: string; mimeType: AvatarMimeType; updatedAt: string } | null> {
    const existing = await this.getRepo().get()
    const avatar = existing?.payload.avatar
    if (!avatar?.fileName) return null
    const resolved = this.resolveManagedAvatarPath(avatar.fileName)
    if (!fs.existsSync(resolved)) return null
    const bytes = fs.readFileSync(resolved)
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_AVATAR_BYTES) return null
    const dataUrl = `data:${avatar.mimeType};base64,${bytes.toString('base64')}`
    return { dataUrl, mimeType: avatar.mimeType, updatedAt: avatar.updatedAt }
  }

  normalizeDisplayName(displayName: string | null): string | null {
    if (displayName === null) return null
    const trimmed = displayName.trim()
    if (!trimmed) return null
    if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) {
      throw new Error(`Display name must be at most ${MAX_DISPLAY_NAME_LENGTH} characters`)
    }
    if (hasControlChars(trimmed)) {
      throw new Error('Display name contains invalid characters')
    }
    return trimmed
  }

  assertAllowedMimeType(mimeType: string): AvatarMimeType {
    if (!ALLOWED_AVATAR_MIME_TYPES.has(mimeType as AvatarMimeType)) {
      throw new Error('Unsupported avatar type')
    }
    return mimeType as AvatarMimeType
  }

  assertValidAvatarBytes(bytes: Buffer): void {
    if (!Buffer.isBuffer(bytes) || bytes.byteLength === 0) {
      throw new Error('Avatar file is empty')
    }
    if (bytes.byteLength > MAX_AVATAR_BYTES) {
      throw new Error('Avatar file is too large')
    }
  }

  assertValidAvatarImage(bytes: Buffer, _mimeType: AvatarMimeType): void {
    this.assertValidAvatarBytes(bytes)
    let image
    try {
      image = nativeImage.createFromBuffer(bytes)
    } catch {
      throw new Error('Invalid avatar image')
    }
    if (!image || image.isEmpty()) {
      throw new Error('Invalid avatar image')
    }
    const size = image.getSize()
    if (!size.width || !size.height) {
      throw new Error('Invalid avatar image')
    }
    if (size.width > MAX_AVATAR_DIMENSION || size.height > MAX_AVATAR_DIMENSION) {
      throw new Error(`Avatar dimensions must be at most ${MAX_AVATAR_DIMENSION}x${MAX_AVATAR_DIMENSION}`)
    }
  }

  assertSafeFileName(fileName: string): void {
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\') || fileName.includes('\0')) {
      throw new Error('Invalid avatar reference')
    }
    if (path.basename(fileName) !== fileName) {
      throw new Error('Invalid avatar reference')
    }
  }

  resolveManagedAvatarPath(fileName: string): string {
    this.assertSafeFileName(fileName)
    const root = path.resolve(this.avatarsDir)
    const resolved = path.resolve(root, fileName)
    const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`
    if (!resolved.startsWith(rootPrefix)) {
      throw new Error('Invalid avatar path')
    }
    return resolved
  }

  deleteManagedAvatarFile(fileName: string): void {
    try {
      const resolved = this.resolveManagedAvatarPath(fileName)
      if (fs.existsSync(resolved)) fs.unlinkSync(resolved)
    } catch {
      // Best-effort cleanup; do not corrupt profile metadata.
    }
  }
}

export const PROFILE_LIMITS = {
  maxDisplayNameLength: MAX_DISPLAY_NAME_LENGTH,
  maxAvatarBytes: MAX_AVATAR_BYTES,
  maxAvatarDimension: MAX_AVATAR_DIMENSION,
  allowedAvatarMimeTypes: [...ALLOWED_AVATAR_MIME_TYPES] as AvatarMimeType[]
} as const
