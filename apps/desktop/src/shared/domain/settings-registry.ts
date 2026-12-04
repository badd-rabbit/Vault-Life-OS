export const APPEARANCE_THEME_MODES = ['light', 'dark', 'system'] as const
export const APPEARANCE_ACCENT_PRESETS = ['sage', 'ocean', 'clay', 'slate'] as const
export const APPEARANCE_FONT_SIZE_PRESETS = ['sm', 'md', 'lg'] as const
export const LOCKER_VIEW_MODES = ['list', 'grid'] as const
export const AUTO_LOCK_MINUTES = [1, 5, 15, 30, 60] as const
export const CLIPBOARD_CLEAR_SECONDS = [15, 30, 60, 120] as const

export type AppearanceThemeMode = (typeof APPEARANCE_THEME_MODES)[number]
export type AppearanceAccentPreset = (typeof APPEARANCE_ACCENT_PRESETS)[number]
export type AppearanceFontSizePreset = (typeof APPEARANCE_FONT_SIZE_PRESETS)[number]
export type LockerViewMode = (typeof LOCKER_VIEW_MODES)[number]
export type FoldersViewMode = LockerViewMode
export type AutoLockMinutes = (typeof AUTO_LOCK_MINUTES)[number]
export type ClipboardClearSeconds = (typeof CLIPBOARD_CLEAR_SECONDS)[number]

export interface AppSettingsMap {
  'appearance.themeMode': AppearanceThemeMode
  'appearance.accentPreset': AppearanceAccentPreset
  'appearance.fontSizePreset': AppearanceFontSizePreset
  'appearance.lockerViewMode': LockerViewMode
  'appearance.foldersViewMode': FoldersViewMode
  'security.autoLockMinutes': AutoLockMinutes
  'security.clipboardClearSeconds': ClipboardClearSeconds
  'security.faviconFetchEnabled': boolean
  'ux.onboardingCompleted': boolean
}

export type AppSettingKey = keyof AppSettingsMap
export type AppSettingValue<K extends AppSettingKey = AppSettingKey> = AppSettingsMap[K]

export const APP_SETTING_KEYS = [
  'appearance.themeMode',
  'appearance.accentPreset',
  'appearance.fontSizePreset',
  'appearance.lockerViewMode',
  'appearance.foldersViewMode',
  'security.autoLockMinutes',
  'security.clipboardClearSeconds',
  'security.faviconFetchEnabled',
  'ux.onboardingCompleted'
] as const satisfies readonly AppSettingKey[]

export const APP_SETTINGS_DEFAULTS: { [K in AppSettingKey]: AppSettingsMap[K] } = {
  'appearance.themeMode': 'system',
  'appearance.accentPreset': 'sage',
  'appearance.fontSizePreset': 'md',
  'appearance.lockerViewMode': 'list',
  'appearance.foldersViewMode': 'list',
  'security.autoLockMinutes': 15,
  'security.clipboardClearSeconds': 30,
  'security.faviconFetchEnabled': false,
  'ux.onboardingCompleted': false
}

const APP_SETTING_KEY_SET: ReadonlySet<string> = new Set(APP_SETTING_KEYS)

export function isAppSettingKey(value: unknown): value is AppSettingKey {
  return typeof value === 'string' && APP_SETTING_KEY_SET.has(value)
}

export function isValidAppSettingValue<K extends AppSettingKey>(key: K, value: unknown): value is AppSettingsMap[K] {
  switch (key) {
    case 'appearance.themeMode':
      return typeof value === 'string' && (APPEARANCE_THEME_MODES as readonly string[]).includes(value)
    case 'appearance.accentPreset':
      return typeof value === 'string' && (APPEARANCE_ACCENT_PRESETS as readonly string[]).includes(value)
    case 'appearance.fontSizePreset':
      return typeof value === 'string' && (APPEARANCE_FONT_SIZE_PRESETS as readonly string[]).includes(value)
    case 'appearance.lockerViewMode':
    case 'appearance.foldersViewMode':
      return typeof value === 'string' && (LOCKER_VIEW_MODES as readonly string[]).includes(value)
    case 'security.autoLockMinutes':
      return typeof value === 'number' && (AUTO_LOCK_MINUTES as readonly number[]).includes(value)
    case 'security.clipboardClearSeconds':
      return typeof value === 'number' && (CLIPBOARD_CLEAR_SECONDS as readonly number[]).includes(value)
    case 'security.faviconFetchEnabled':
    case 'ux.onboardingCompleted':
      return typeof value === 'boolean'
    default:
      return false
  }
}

export function parseAppSettingValue<K extends AppSettingKey>(key: K, value: unknown): AppSettingsMap[K] {
  if (!isValidAppSettingValue(key, value)) {
    throw new Error(`Invalid value for setting ${key}`)
  }
  return value
}

export function getAppSettingDefault<K extends AppSettingKey>(key: K): AppSettingsMap[K] {
  return APP_SETTINGS_DEFAULTS[key]
}

export const LEGACY_APPEARANCE_LOCALSTORAGE_KEYS = {
  themeMode: 'vlos.appearance.themeMode',
  accentPreset: 'vlos.appearance.accent',
  fontSizePreset: 'vlos.appearance.fontSize'
} as const

export const MAX_SETTING_VALUE_JSON_BYTES = 4096
