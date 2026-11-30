import { useCallback, useEffect, useState } from 'react'
import { applyAppearance } from './appearance'
import { persistAppearanceSetting } from './settings-sync'
import {
  applyThemeMode,
  readStoredThemeMode,
  resolveTheme,
  storeThemeMode,
  subscribeSystemThemeChange,
  type ResolvedTheme,
  type ThemeMode
} from './theme'

export function useTheme(): {
  mode: ThemeMode
  resolved: ResolvedTheme
  setMode: (mode: ThemeMode) => void
} {
  const [mode, setModeState] = useState<ThemeMode>(() => readStoredThemeMode())
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolveTheme(readStoredThemeMode()))

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next)
    storeThemeMode(next)
    persistAppearanceSetting('appearance.themeMode', next)
    const nextResolved = applyThemeMode(next)
    applyAppearance(nextResolved)
    setResolved(nextResolved)
  }, [])

  useEffect(() => {
    const nextResolved = applyThemeMode(mode)
    applyAppearance(nextResolved)
    setResolved(nextResolved)
  }, [mode])

  useEffect(() => {
    if (mode !== 'system') return
    return subscribeSystemThemeChange(() => {
      const nextResolved = applyThemeMode('system')
      applyAppearance(nextResolved)
      setResolved(nextResolved)
    })
  }, [mode])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onSynced = (): void => {
      const nextMode = readStoredThemeMode()
      setModeState(nextMode)
      setResolved(resolveTheme(nextMode))
    }
    window.addEventListener('vlos:appearance-synced', onSynced)
    return () => window.removeEventListener('vlos:appearance-synced', onSynced)
  }, [])

  return { mode, resolved, setMode }
}
