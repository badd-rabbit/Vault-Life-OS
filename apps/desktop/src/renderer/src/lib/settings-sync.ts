import { ipcClient } from './ipc-client'
import {
  ACCENT_STORAGE_KEY,
  FONT_SIZE_STORAGE_KEY,
  applyAccentPreset,
  applyFontSizePreset,
  isAccentPresetId,
  isFontSizePresetId,
  readStoredAccentPreset,
  readStoredFontSizePreset,
  storeAccentPreset,
  storeFontSizePreset,
  type AccentPresetId,
  type FontSizePresetId
} from './appearance'
import {
  THEME_STORAGE_KEY,
  applyThemeMode,
  isThemeMode,
  readStoredThemeMode,
  storeThemeMode,
  type ThemeMode
} from './theme'

type AppearanceSettingKey = 'appearance.themeMode' | 'appearance.accentPreset' | 'appearance.fontSizePreset'

function readBootCache(): { themeMode: ThemeMode; accentPreset: AccentPresetId; fontSizePreset: FontSizePresetId } {
  return {
    themeMode: readStoredThemeMode(),
    accentPreset: readStoredAccentPreset(),
    fontSizePreset: readStoredFontSizePreset()
  }
}

function applyAppearanceFromValues(values: {
  themeMode: ThemeMode
  accentPreset: AccentPresetId
  fontSizePreset: FontSizePresetId
}): void {
  const resolved = applyThemeMode(values.themeMode)
  applyAccentPreset(values.accentPreset, resolved)
  applyFontSizePreset(values.fontSizePreset)
}

export async function syncAppearanceSettingsOnUnlock(): Promise<void> {
  try {
    const rows = await ipcClient.settings.list()
    const byKey = new Map(rows.map((r) => [r.key, r]))
    const boot = readBootCache()

    const resolveKey = <V extends ThemeMode | AccentPresetId | FontSizePresetId>(
      key: AppearanceSettingKey,
      bootValue: V,
      guard: (value: unknown) => value is V
    ): V => {
      const row = byKey.get(key)
      if (row?.stored && guard(row.value)) return row.value
      if (guard(bootValue)) return bootValue
      if (guard(row?.value)) return row.value
      return bootValue
    }

    const themeMode = resolveKey('appearance.themeMode', boot.themeMode, isThemeMode)
    const accentPreset = resolveKey('appearance.accentPreset', boot.accentPreset, isAccentPresetId)
    const fontSizePreset = resolveKey('appearance.fontSizePreset', boot.fontSizePreset, isFontSizePresetId)

    // Boot-A: DB canonical when stored; otherwise migrate boot cache into DB.
    await Promise.all([
      ipcClient.settings.set('appearance.themeMode', themeMode),
      ipcClient.settings.set('appearance.accentPreset', accentPreset),
      ipcClient.settings.set('appearance.fontSizePreset', fontSizePreset)
    ])

    storeThemeMode(themeMode)
    storeAccentPreset(accentPreset)
    storeFontSizePreset(fontSizePreset)
    applyAppearanceFromValues({ themeMode, accentPreset, fontSizePreset })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vlos:appearance-synced'))
    }
  } catch {
    // Best-effort sync; boot cache already applied by theme-init/appearance init.
  }
}

export function persistAppearanceSetting(
  key: AppearanceSettingKey,
  value: ThemeMode | AccentPresetId | FontSizePresetId
): void {
  // Boot cache is updated by callers before this function. Fire-and-forget canonical write.
  void ipcClient.settings.set(key, value).catch(() => {
    // Ignore when locked/unavailable; next unlock sync reconciles from boot cache/canonical.
  })
}

export function applyBootCacheAppearance(): void {
  const boot = readBootCache()
  applyAppearanceFromValues(boot)
}

export const APPEARANCE_BOOT_CACHE_KEYS = {
  themeMode: THEME_STORAGE_KEY,
  accentPreset: ACCENT_STORAGE_KEY,
  fontSizePreset: FONT_SIZE_STORAGE_KEY
} as const
