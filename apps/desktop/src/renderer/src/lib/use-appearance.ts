import { useCallback, useEffect, useState } from 'react'
import {
  applyAccentPreset,
  applyFontSizePreset,
  readStoredAccentPreset,
  readStoredFontSizePreset,
  storeAccentPreset,
  storeFontSizePreset,
  type AccentPresetId,
  type FontSizePresetId
} from './appearance'
import { getResolvedThemeFromDocument } from './appearance'
import { persistAppearanceSetting } from './settings-sync'

export function useAppearance(): {
  accent: AccentPresetId
  fontSize: FontSizePresetId
  setAccent: (id: AccentPresetId) => void
  setFontSize: (id: FontSizePresetId) => void
} {
  const [accent, setAccentState] = useState<AccentPresetId>(() => readStoredAccentPreset())
  const [fontSize, setFontSizeState] = useState<FontSizePresetId>(() => readStoredFontSizePreset())

  const setAccent = useCallback((id: AccentPresetId) => {
    setAccentState(id)
    storeAccentPreset(id)
    persistAppearanceSetting('appearance.accentPreset', id)
    applyAccentPreset(id, getResolvedThemeFromDocument())
  }, [])

  const setFontSize = useCallback((id: FontSizePresetId) => {
    setFontSizeState(id)
    storeFontSizePreset(id)
    persistAppearanceSetting('appearance.fontSizePreset', id)
    applyFontSizePreset(id)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onSynced = (): void => {
      setAccentState(readStoredAccentPreset())
      setFontSizeState(readStoredFontSizePreset())
    }
    window.addEventListener('vlos:appearance-synced', onSynced)
    return () => window.removeEventListener('vlos:appearance-synced', onSynced)
  }, [])

  return { accent, fontSize, setAccent, setFontSize }
}
