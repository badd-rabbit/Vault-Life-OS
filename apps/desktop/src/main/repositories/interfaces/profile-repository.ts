import type { UserProfilePayload, UserProfileRecord } from '@shared/domain/profile'

export interface UpsertProfileInput {
  payload: UserProfilePayload
}

export interface ProfileRepository {
  get(): Promise<UserProfileRecord | null>
  upsert(input: UpsertProfileInput): Promise<UserProfileRecord>
}
