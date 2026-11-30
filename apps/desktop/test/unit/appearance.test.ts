import { afterEach, describe, expect, it, vi } from 'vitest'

const ACCENT_KEY = 'vlos.appearance.accent'
const FONT_KEY = 'vlos.appearance.fontSize'

function setupBrowserEnv(options?: { accent?: string | null; font?: string | null; theme?: 'light' | 'dark' }) {
  const store = new Map<string, string>()
  if (options?.accent) store.set(ACCENT_KEY, options.accent)
  if (options?.font) store.set(FONT_KEY, options.font)
  const localStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    }
  }
  const styleProps = new Map<string, string>()
  const documentElement = {
    dataset: { theme: options?.theme ?? 'light' } as Record<string, string>,
    style: {
      fontSize: '',
      setProperty: (name: string, value: string) => {
        styleProps.set(name, value)
      },
      getPropertyValue: (name: string) => styleProps.get(name) ?? ''
    }
  }
  vi.stubGlobal('window', { localStorage, matchMedia: vi.fn().mockReturnValue({ matches: false }) })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('document', { documentElement })
  return { store, styleProps, documentElement }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('appearance (P1-T6)', () => {
  it('falls back to default presets for invalid stored values', async () => {
    setupBrowserEnv({ accent: 'neon', font: 'huge' })
    const appearance = await import('../../src/renderer/src/lib/appearance')
    expect(appearance.readStoredAccentPreset()).toBe('sage')
    expect(appearance.readStoredFontSizePreset()).toBe('md')
  })

  it('applies accent preset tokens for resolved theme', async () => {
    const env = setupBrowserEnv({ theme: 'dark' })
    const appearance = await import('../../src/renderer/src/lib/appearance')
    appearance.applyAccentPreset('ocean', 'dark')
    expect(env.styleProps.get('--accent-primary')).toBe('#7ab6d9')
    expect(env.styleProps.get('--accent-primary-hover')).toBe('#93c4e1')
    expect(env.styleProps.get('--accent-primary-contrast')).toBe('#10212b')
  })

  it('applies font-size preset to root font size', async () => {
    const env = setupBrowserEnv()
    const appearance = await import('../../src/renderer/src/lib/appearance')
    appearance.applyFontSizePreset('lg')
    expect(env.documentElement.style.fontSize).toBe('18px')
    expect(env.styleProps.get('--app-font-size')).toBe('18px')
  })

  it('persists bounded preset ids', async () => {
    const env = setupBrowserEnv()
    const appearance = await import('../../src/renderer/src/lib/appearance')
    appearance.storeAccentPreset('clay')
    appearance.storeFontSizePreset('sm')
    expect(env.store.get(ACCENT_KEY)).toBe('clay')
    expect(env.store.get(FONT_KEY)).toBe('sm')
  })
})
