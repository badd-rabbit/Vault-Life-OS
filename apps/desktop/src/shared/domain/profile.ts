export type AvatarMimeType = 'image/png' | 'image/jpeg' | 'image/webp'

export interface ProfileAvatarMeta {
  fileName: string
  mimeType: AvatarMimeType
  sizeBytes: number
  updatedAt: string
}

export interface UserProfilePayload {
  displayName?: string
  avatar?: ProfileAvatarMeta | null
}

export interface UserProfileRecord {
  id: string
  payloadVersion: number
  payload: UserProfilePayload
  createdAt: string
  updatedAt: string
}
