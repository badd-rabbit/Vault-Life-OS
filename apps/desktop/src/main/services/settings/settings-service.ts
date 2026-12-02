import type { AppDatabase } from '../db/database'
import { SqliteSettingsRepository } from '../../repositories/sqlite/settings-repository'
import type { AppSettingRecord } from '@shared/domain/settings'
import {
  APP_SETTING_KEYS,
  APP_SETTINGS_DEFAULTS,
  MAX_SETTING_VALUE_JSON_BYTES,
  getAppSettingDefault,
  isAppSettingKey,
  parseAppSettingValue,
  type AppSettingKey,
  type AppSettingValue
} from '@shared/domain/settings-registry'

export interface AppSettingValueRecord<K extends AppSettingKey = AppSettingKey> {
  key: K
  value: AppSettingValue<K>
  stored: boolean
}

export class SettingsService {
  private repo: SqliteSettingsRepository | null = null
  private onSettingSet?: (key: AppSettingKey, value: unknown) => void

  setOnSettingSet(cb: ((key: AppSettingKey, value: unknown) => void) | undefined): void {
    this.onSettingSet = cb
  }

  bind(db: AppDatabase): void {
    this.repo = new SqliteSettingsRepository(db)
    void this.get('security.clipboardClearSeconds')
      .then((value) => this.onSettingSet?.('security.clipboardClearSeconds', value))
      .catch(() => {
        // Best-effort sync; callers keep safe defaults.
      })
  }

  unbind(): void {
    this.repo = null
  }

  private getRepo(): SqliteSettingsRepository {
    if (!this.repo) throw new Error('Vault is locked')
    return this.repo
  }

  async get<K extends AppSettingKey>(key: K): Promise<AppSettingValue<K>> {
    this.assertKnownKey(key)
    const row = await this.getRepo().get(key)
    if (!row) return getAppSettingDefault(key)
    return this.coerceStoredValue(key, row.value)
  }

  async getMany(keys: AppSettingKey[]): Promise<Partial<{ [K in AppSettingKey]: AppSettingValue<K> }>> {
    const uniqueKeys = [...new Set(keys)]
    const result: Partial<{ [K in AppSettingKey]: AppSettingValue<K> }> = {}
    for (const key of uniqueKeys) {
      this.assertKnownKey(key)
      const value = await this.get(key)
      ;(result as Record<string, unknown>)[key] = value
    }
    return result
  }

  async set<K extends AppSettingKey>(key: K, value: unknown): Promise<AppSettingValue<K>> {
    this.assertKnownKey(key)
    const parsed = parseAppSettingValue(key, value)
    this.assertValueSize(parsed)
    await this.getRepo().set(key, parsed)
    this.onSettingSet?.(key, parsed)
    return parsed
  }

  async list(): Promise<AppSettingValueRecord[]> {
    const rows = await this.getRepo().list()
    const byKey = new Map<string, AppSettingRecord>(rows.map((r) => [r.key, r]))
    return APP_SETTING_KEYS.map((key) => {
      const row = byKey.get(key)
      const value = row ? this.coerceStoredValue(key, row.value) : APP_SETTINGS_DEFAULTS[key]
      return { key, value, stored: Boolean(row) } as AppSettingValueRecord
    })
  }

  private assertKnownKey(key: string): asserts key is AppSettingKey {
    if (!isAppSettingKey(key)) {
      throw new Error('Unknown setting key')
    }
  }

  private assertValueSize(value: unknown): void {
    const size = Buffer.byteLength(JSON.stringify(value), 'utf8')
    if (size > MAX_SETTING_VALUE_JSON_BYTES) {
      throw new Error('Setting value is too large')
    }
  }

  private coerceStoredValue<K extends AppSettingKey>(key: K, value: unknown): AppSettingValue<K> {
    try {
      return parseAppSettingValue(key, value)
    } catch {
      return getAppSettingDefault(key)
    }
  }
}
