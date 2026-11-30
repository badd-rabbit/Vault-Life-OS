import type { AppDatabase } from '../../services/db/database'
import type { CryptoService, WrappedKey } from '../../services/crypto/crypto-service'
import type { ProfileRepository, UpsertProfileInput } from '../interfaces/profile-repository'
import type { UserProfilePayload, UserProfileRecord } from '@shared/domain/profile'

interface ProfileRow {
  id: string
  encrypted_payload: string
  payload_version: number
  created_at: string
  updated_at: string
}

const PROFILE_ID = 'default'

export class SqliteProfileRepository implements ProfileRepository {
  constructor(
    private readonly db: AppDatabase,
    private readonly crypto: CryptoService,
    private readonly vek: Buffer
  ) {}

  async get(): Promise<UserProfileRecord | null> {
    const row = this.db.prepare('SELECT * FROM user_profile WHERE id = ?').get(PROFILE_ID) as ProfileRow | undefined
    return row ? this.toRecord(row) : null
  }

  async upsert(input: UpsertProfileInput): Promise<UserProfileRecord> {
    const now = new Date().toISOString()
    const existing = this.db.prepare('SELECT * FROM user_profile WHERE id = ?').get(PROFILE_ID) as ProfileRow | undefined
    const encryptedPayload = this.encryptPayload(input.payload)
    if (existing) {
      this.db
        .prepare('UPDATE user_profile SET encrypted_payload=@encrypted_payload, updated_at=@updated_at WHERE id=@id')
        .run({ id: PROFILE_ID, encrypted_payload: encryptedPayload, updated_at: now })
    } else {
      this.db
        .prepare(
          'INSERT INTO user_profile (id, encrypted_payload, payload_version, created_at, updated_at) VALUES (@id,@encrypted_payload,1,@created_at,@updated_at)'
        )
        .run({ id: PROFILE_ID, encrypted_payload: encryptedPayload, created_at: now, updated_at: now })
    }
    return (await this.get())!
  }

  private encryptPayload(payload: UserProfilePayload): string {
    return JSON.stringify(this.crypto.wrapKey(Buffer.from(JSON.stringify(payload), 'utf8'), this.vek))
  }

  private decryptPayload(encrypted: string): UserProfilePayload {
    const wrapped = JSON.parse(encrypted) as WrappedKey
    return JSON.parse(this.crypto.unwrapKey(wrapped, this.vek).toString('utf8')) as UserProfilePayload
  }

  private toRecord(row: ProfileRow): UserProfileRecord {
    return {
      id: row.id,
      payloadVersion: row.payload_version,
      payload: this.decryptPayload(row.encrypted_payload),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }
}
