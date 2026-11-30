import type { AppDatabase } from '../../services/db/database'
import type { SettingsRepository } from '../interfaces/settings-repository'
import type { AppSettingRecord } from '@shared/domain/settings'

interface SettingRow {
  key: string
  value_json: string
  created_at: string
  updated_at: string
}

const SENSITIVE_KEY_PATTERNS = ['master', 'recovery', 'vek', 'password', 'secret', 'token', 'privatekey', 'passphrase']

function assertSafeSettingKey(key: string): void {
  const normalized = key.toLowerCase()
  if (SENSITIVE_KEY_PATTERNS.some((p) => normalized.includes(p))) {
    throw new Error('Settings key may not store secrets/sensitive values')
  }
}

export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly db: AppDatabase) {}

  async get(key: string): Promise<AppSettingRecord | null> {
    const row = this.db.prepare('SELECT * FROM app_settings WHERE key = ?').get(key) as SettingRow | undefined
    return row ? this.toRecord(row) : null
  }

  async set(key: string, value: unknown): Promise<AppSettingRecord> {
    assertSafeSettingKey(key)
    const now = new Date().toISOString()
    const valueJson = JSON.stringify(value)
    const existing = this.db.prepare('SELECT * FROM app_settings WHERE key = ?').get(key) as SettingRow | undefined
    if (existing) {
      this.db.prepare('UPDATE app_settings SET value_json=@value_json, updated_at=@updated_at WHERE key=@key').run({
        key,
        value_json: valueJson,
        updated_at: now
      })
    } else {
      this.db
        .prepare('INSERT INTO app_settings (key, value_json, created_at, updated_at) VALUES (@key,@value_json,@created_at,@updated_at)')
        .run({ key, value_json: valueJson, created_at: now, updated_at: now })
    }
    return (await this.get(key))!
  }

  async list(): Promise<AppSettingRecord[]> {
    const rows = this.db.prepare('SELECT * FROM app_settings ORDER BY key ASC').all() as SettingRow[]
    return rows.map((r) => this.toRecord(r))
  }

  private toRecord(row: SettingRow): AppSettingRecord {
    return {
      key: row.key,
      value: JSON.parse(row.value_json) as unknown,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }
}
