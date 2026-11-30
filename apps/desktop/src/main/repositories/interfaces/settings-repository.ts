import type { AppSettingRecord } from '@shared/domain/settings'

export interface SettingsRepository {
  get(key: string): Promise<AppSettingRecord | null>
  set(key: string, value: unknown): Promise<AppSettingRecord>
  list(): Promise<AppSettingRecord[]>
}
