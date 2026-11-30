import { afterEach, describe, expect, it, vi } from 'vitest'

const STORAGE_KEY = 'vlos.appearance.themeMode'

function setupBrowserEnv(options?: { stored?: string | null; prefersDark?: boolean }) {
  const store = new Map<string, string>()
  if (options?.stored !== undefined && options?.stored !== null) store.set(STORAGE_KEY, options.stored)
  const localStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    }
  }
  const listeners = new Set<(e?: unknown) => void>()
  const matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' ? !!options?.prefersDark : false,
    media: query,
    addEventListener: (_event: string, cb: (e?: unknown) => void) => listeners.add(cb),
    removeEventListener: (_event: string, cb: (e?: unknown) => void) => listeners.delete(cb),
    addListener: (cb: (e?: unknown) => void) => listeners.add(cb),
    removeListener: (cb: (e?: unknown) => void) => listeners.delete(cb)
  }))
  const documentElement = {
    dataset: {} as Record<string, string>,
    style: { colorScheme: '' } as Record<string, string>
  }
  vi.stubGlobal('window', { localStorage, matchMedia })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('document', { documentElement })
  return { store, listeners, documentElement, matchMedia }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('theme (P1-T5)', () => {
  it('resolves system mode based on prefers-color-scheme', async () => {
    setupBrowserEnv({ prefersDark: true })
    const theme = await import('../../src/renderer/src/lib/theme')
    expect(theme.resolveTheme('system')).toBe('dark')
    expect(theme.resolveTheme('light')).toBe('light')
    expect(theme.resolveTheme('dark')).toBe('dark')
  })

  it('reads stored mode with bounded fallback to system', async () => {
    setupBrowserEnv({ stored: 'dark' })
    let theme = await import('../../src/renderer/src/lib/theme')
    expect(theme.readStoredThemeMode()).toBe('dark')

    vi.resetModules()
    setupBrowserEnv({ stored: 'bogus' })
    theme = await import('../../src/renderer/src/lib/theme')
    expect(theme.readStoredThemeMode()).toBe('system')
  })

  it('applies mode to document root and persists bounded value', async () => {
    const env = setupBrowserEnv({ prefersDark: false })
    const theme = await import('../../src/renderer/src/lib/theme')
    const resolved = theme.applyThemeMode('dark')
    expect(resolved).toBe('dark')
    expect(env.documentElement.dataset.theme).toBe('dark')
    expect(env.documentElement.style.colorScheme).toBe('dark')

    theme.storeThemeMode('light')
    expect(env.store.get(STORAGE_KEY)).toBe('light')
  })

  it('subscribes to system theme changes', async () => {
    const env = setupBrowserEnv({ prefersDark: false })
    const theme = await import('../../src/renderer/src/lib/theme')
    const cb = vi.fn()
    const unsub = theme.subscribeSystemThemeChange(cb)
    expect(env.listeners.size).toBe(1)
    for (const l of env.listeners) l()
    expect(cb).toHaveBeenCalledTimes(1)
    unsub()
    expect(env.listeners.size).toBe(0)
  })
})
