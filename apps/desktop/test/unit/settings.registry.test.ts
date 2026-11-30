import { describe, expect, it } from 'vitest'
import {
  APP_SETTING_KEYS,
  APP_SETTINGS_DEFAULTS,
  getAppSettingDefault,
  isAppSettingKey,
  isValidAppSettingValue,
  parseAppSettingValue
} from '../../src/shared/domain/settings-registry'

describe('settings registry (P2-T3)', () => {
  it('exposes known keys and defaults', () => {
    expect(APP_SETTING_KEYS).toContain('appearance.themeMode')
    expect(APP_SETTING_KEYS).toContain('appearance.lockerViewMode')
    expect(APP_SETTING_KEYS).toContain('appearance.foldersViewMode')
    expect(APP_SETTING_KEYS).toContain('security.faviconFetchEnabled')
    expect(APP_SETTINGS_DEFAULTS['appearance.themeMode']).toBe('system')
    expect(APP_SETTINGS_DEFAULTS['appearance.lockerViewMode']).toBe('list')
    expect(APP_SETTINGS_DEFAULTS['appearance.foldersViewMode']).toBe('list')
    expect(APP_SETTINGS_DEFAULTS['security.faviconFetchEnabled']).toBe(false)
  })

  it('validates known keys and rejects unknown keys', () => {
    expect(isAppSettingKey('appearance.themeMode')).toBe(true)
    expect(isAppSettingKey('appearance.unknown')).toBe(false)
    expect(isAppSettingKey('security.masterPassword')).toBe(false)
  })

  it('validates bounded values', () => {
    expect(isValidAppSettingValue('appearance.themeMode', 'dark')).toBe(true)
    expect(isValidAppSettingValue('appearance.themeMode', 'nope')).toBe(false)
    expect(isValidAppSettingValue('appearance.accentPreset', 'ocean')).toBe(true)
    expect(isValidAppSettingValue('appearance.accentPreset', 'purple')).toBe(false)
    expect(isValidAppSettingValue('appearance.fontSizePreset', 'lg')).toBe(true)
    expect(isValidAppSettingValue('appearance.lockerViewMode', 'list')).toBe(true)
    expect(isValidAppSettingValue('appearance.lockerViewMode', 'grid')).toBe(true)
    expect(isValidAppSettingValue('appearance.lockerViewMode', 'tiles')).toBe(false)
    expect(isValidAppSettingValue('appearance.foldersViewMode', 'list')).toBe(true)
    expect(isValidAppSettingValue('appearance.foldersViewMode', 'grid')).toBe(true)
    expect(isValidAppSettingValue('appearance.foldersViewMode', 'tiles')).toBe(false)
    expect(isValidAppSettingValue('security.autoLockMinutes', 15)).toBe(true)
    expect(isValidAppSettingValue('security.autoLockMinutes', 0)).toBe(false)
    expect(isValidAppSettingValue('security.clipboardClearSeconds', 30)).toBe(true)
    expect(isValidAppSettingValue('security.clipboardClearSeconds', 10)).toBe(false)
    expect(isValidAppSettingValue('security.faviconFetchEnabled', false)).toBe(true)
    expect(isValidAppSettingValue('security.faviconFetchEnabled', 'false')).toBe(false)
  })

  it('parse/getDefault enforce correctness', () => {
    expect(parseAppSettingValue('appearance.themeMode', 'light')).toBe('light')
    expect(() => parseAppSettingValue('appearance.themeMode', 'bad')).toThrow(/Invalid value/)
    expect(getAppSettingDefault('security.autoLockMinutes')).toBe(15)
  })
})
