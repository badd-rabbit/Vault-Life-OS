import { readStoredThemeMode, resolveTheme, type ResolvedTheme } from './theme'

export const ACCENT_STORAGE_KEY = 'vlos.appearance.accent'
export const FONT_SIZE_STORAGE_KEY = 'vlos.appearance.fontSize'

export type AccentPresetId = 'sage' | 'ocean' | 'clay' | 'slate'
export type FontSizePresetId = 'sm' | 'md' | 'lg'

type AccentTokens = {
  primary: string
  hover: string
  contrast: string
}

type AccentPreset = {
  id: AccentPresetId
  label: string
  light: AccentTokens
  dark: AccentTokens
}

type FontSizePreset = {
  id: FontSizePresetId
  label: string
  rootPx: number
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'sage',
    label: 'Sage',
    light: { primary: '#5b6b4f', hover: '#4d5c43', contrast: '#ffffff' },
    dark: { primary: '#8fa17f', hover: '#a3b394', contrast: '#181512' }
  },
  {
    id: 'ocean',
    label: 'Ocean',
    light: { primary: '#2f6f95', hover: '#275d7d', contrast: '#ffffff' },
    dark: { primary: '#7ab6d9', hover: '#93c4e1', contrast: '#10212b' }
  },
  {
    id: 'clay',
    label: 'Clay',
    light: { primary: '#8a5a3b', hover: '#744b31', contrast: '#ffffff' },
    dark: { primary: '#d9a889', hover: '#e2baa1', contrast: '#201510' }
  },
  {
    id: 'slate',
    label: 'Slate',
    light: { primary: '#4f5d6b', hover: '#424e5a', contrast: '#ffffff' },
    dark: { primary: '#a7b4c2', hover: '#bac5d0', contrast: '#171d22' }
  }
]

export const FONT_SIZE_PRESETS: FontSizePreset[] = [
  { id: 'sm', label: 'Small', rootPx: 15 },
  { id: 'md', label: 'Default', rootPx: 16 },
  { id: 'lg', label: 'Large', rootPx: 18 }
]

export const DEFAULT_ACCENT_PRESET: AccentPresetId = 'sage'
export const DEFAULT_FONT_SIZE_PRESET: FontSizePresetId = 'md'

export function isAccentPresetId(value: unknown): value is AccentPresetId {
  return value === 'sage' || value === 'ocean' || value === 'clay' || value === 'slate'
}

export function isFontSizePresetId(value: unknown): value is FontSizePresetId {
  return value === 'sm' || value === 'md' || value === 'lg'
}

export function readStoredAccentPreset(): AccentPresetId {
  if (typeof window === 'undefined') return DEFAULT_ACCENT_PRESET
  try {
    const value = window.localStorage.getItem(ACCENT_STORAGE_KEY)
    return isAccentPresetId(value) ? value : DEFAULT_ACCENT_PRESET
  } catch {
    return DEFAULT_ACCENT_PRESET
  }
}

export function readStoredFontSizePreset(): FontSizePresetId {
  if (typeof window === 'undefined') return DEFAULT_FONT_SIZE_PRESET
  try {
    const value = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY)
    return isFontSizePresetId(value) ? value : DEFAULT_FONT_SIZE_PRESET
  } catch {
    return DEFAULT_FONT_SIZE_PRESET
  }
}

export function storeAccentPreset(id: AccentPresetId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(ACCENT_STORAGE_KEY, id)
  } catch {
    // ignore storage errors
  }
}

export function storeFontSizePreset(id: FontSizePresetId): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, id)
  } catch {
    // ignore storage errors
  }
}

function getAccentPreset(id: AccentPresetId): AccentPreset {
  return ACCENT_PRESETS.find((p) => p.id === id) ?? ACCENT_PRESETS[0]
}

function getFontSizePreset(id: FontSizePresetId): FontSizePreset {
  return FONT_SIZE_PRESETS.find((p) => p.id === id) ?? FONT_SIZE_PRESETS[1]
}

export function getResolvedThemeFromDocument(): ResolvedTheme {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme
    if (attr === 'light' || attr === 'dark') return attr
  }
  return resolveTheme(readStoredThemeMode())
}

export function applyAccentPreset(id: AccentPresetId, resolvedTheme?: ResolvedTheme): void {
  if (typeof document === 'undefined') return
  const preset = getAccentPreset(id)
  const tokens = resolvedTheme === 'dark' || (resolvedTheme === undefined && getResolvedThemeFromDocument() === 'dark') ? preset.dark : preset.light
  const root = document.documentElement
  root.style.setProperty('--accent-primary', tokens.primary)
  root.style.setProperty('--accent-primary-hover', tokens.hover)
  root.style.setProperty('--accent-primary-contrast', tokens.contrast)
}

export function applyFontSizePreset(id: FontSizePresetId): void {
  if (typeof document === 'undefined') return
  const preset = getFontSizePreset(id)
  document.documentElement.style.setProperty('--app-font-size', `${preset.rootPx}px`)
  document.documentElement.style.fontSize = `${preset.rootPx}px`
}

export function applyAppearance(resolvedTheme?: ResolvedTheme): void {
  const resolved = resolvedTheme ?? getResolvedThemeFromDocument()
  applyAccentPreset(readStoredAccentPreset(), resolved)
  applyFontSizePreset(readStoredFontSizePreset())
}

export function initAppearance(): void {
  const resolved = resolveTheme(readStoredThemeMode())
  applyAppearance(resolved)
}
