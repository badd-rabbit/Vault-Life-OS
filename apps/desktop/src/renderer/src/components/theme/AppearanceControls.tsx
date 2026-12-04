import { useEffect, useState, type ReactNode } from 'react'
import { ACCENT_PRESETS, FONT_SIZE_PRESETS, type AccentPresetId, type FontSizePresetId } from '../../lib/appearance'
import { THEME_MODES, type ThemeMode } from '../../lib/theme'
import { useAppearance } from '../../lib/use-appearance'
import { useTheme } from '../../lib/use-theme'
import { ipcClient } from '../../lib/ipc-client'

const MODE_LABELS: Record<ThemeMode, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System'
}

function OptionButton({
  selected,
  onClick,
  children,
  ariaLabel
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  ariaLabel?: string
}): JSX.Element {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={ariaLabel}
      className={`rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
        selected
          ? 'bg-accent-primary text-accent-contrast border-accent-primary'
          : 'bg-surface-elevated text-text-primary border-border-subtle hover:bg-surface-bg'
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function AppearanceControls(): JSX.Element {
  const { mode, setMode } = useTheme()
  const { accent, fontSize, setAccent, setFontSize } = useAppearance()
  const [websiteIconsEnabled, setWebsiteIconsEnabled] = useState(false)
  const [websiteIconsBusy, setWebsiteIconsBusy] = useState(false)
  const [websiteIconsStatus, setWebsiteIconsStatus] = useState<string | null>(null)
  const [websiteIconsError, setWebsiteIconsError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void ipcClient.settings
      .get('security.faviconFetchEnabled')
      .then((res) => {
        if (cancelled) return
        setWebsiteIconsEnabled(res.value === true)
      })
      .catch(() => {
        // Keep default off if unavailable.
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleWebsiteIconsToggle(next: boolean): Promise<void> {
    if (websiteIconsBusy || next === websiteIconsEnabled) return
    setWebsiteIconsBusy(true)
    setWebsiteIconsStatus(null)
    setWebsiteIconsError(null)
    try {
      const res = await ipcClient.settings.set('security.faviconFetchEnabled', next)
      const saved = res.value === true
      setWebsiteIconsEnabled(saved)
      setWebsiteIconsStatus(saved ? 'Website icons enabled. Icons will be fetched by the app when needed.' : 'Website icons disabled. No remote icon fetches will occur.')
      window.dispatchEvent(new CustomEvent('vlos:website-icons-setting-changed', { detail: { enabled: saved } }))
    } catch {
      setWebsiteIconsError('Failed to update website icon setting.')
    } finally {
      setWebsiteIconsBusy(false)
    }
  }

  async function handleClearIconCache(): Promise<void> {
    if (websiteIconsBusy) return
    setWebsiteIconsBusy(true)
    setWebsiteIconsStatus(null)
    setWebsiteIconsError(null)
    try {
      const res = await ipcClient.icons.clearCache()
      setWebsiteIconsStatus(`Icon cache cleared (${res.clearedEntries} cached entr${res.clearedEntries === 1 ? 'y' : 'ies'} removed).`)
      window.dispatchEvent(new CustomEvent('vlos:website-icons-setting-changed', { detail: { cacheCleared: true } }))
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to clear icon cache.'
      setWebsiteIconsError(message)
    } finally {
      setWebsiteIconsBusy(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="theme-mode-label">
          Theme mode
        </div>
        <p className="text-xs text-text-muted mb-3">Choose light, dark, or follow your system setting.</p>
        <div role="radiogroup" aria-labelledby="theme-mode-label" className="flex flex-wrap gap-2">
          {THEME_MODES.map((value) => (
            <OptionButton key={value} selected={mode === value} onClick={() => setMode(value)}>
              {MODE_LABELS[value]}
            </OptionButton>
          ))}
        </div>
      </div>

      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="accent-preset-label">
          Accent color
        </div>
        <p className="text-xs text-text-muted mb-3">Bounded presets only. Changes apply immediately.</p>
        <div role="radiogroup" aria-labelledby="accent-preset-label" className="flex flex-wrap gap-2">
          {ACCENT_PRESETS.map((preset) => {
            const selected = accent === preset.id
            return (
              <OptionButton
                key={preset.id}
                selected={selected}
                onClick={() => setAccent(preset.id as AccentPresetId)}
                ariaLabel={`${preset.label} accent${selected ? ' (selected)' : ''}`}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-full border border-black/10"
                    style={{ backgroundColor: preset.light.primary }}
                  />
                  <span>{preset.label}</span>
                </span>
              </OptionButton>
            )
          })}
        </div>
      </div>

      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="font-size-label">
          Font size
        </div>
        <p className="text-xs text-text-muted mb-3">Bounded presets only. Uses root scaling for readability.</p>
        <div role="radiogroup" aria-labelledby="font-size-label" className="flex flex-wrap gap-2">
          {FONT_SIZE_PRESETS.map((preset) => (
            <OptionButton
              key={preset.id}
              selected={fontSize === preset.id}
              onClick={() => setFontSize(preset.id as FontSizePresetId)}
            >
              {preset.label}
            </OptionButton>
          ))}
        </div>
      </div>

      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="website-icons-label">
          Website icons
        </div>
        <p className="text-xs text-text-muted mb-3">
          When turned on, Vault Life OS can show a website’s icon next to saved login items (for example, a site logo). The app fetches the icon safely through the main app process and stores it on your device. Turning this on means the app may contact those websites to get their icons. When off, no website icon requests are made.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="website-icons-label">
          <button
            type="button"
            role="switch"
            aria-checked={websiteIconsEnabled}
            className={`rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
              websiteIconsEnabled
                ? 'bg-accent-primary text-accent-contrast border-accent-primary'
                : 'bg-surface-elevated text-text-primary border-border-subtle hover:bg-surface-bg'
            }`}
            onClick={() => void handleWebsiteIconsToggle(!websiteIconsEnabled)}
            disabled={websiteIconsBusy}
          >
            {websiteIconsEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            className="rounded-lg border border-border-subtle bg-surface-elevated text-text-primary px-3 py-2 text-sm hover:bg-surface-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            onClick={() => void handleClearIconCache()}
            disabled={websiteIconsBusy}
          >
            Clear icon cache
          </button>
        </div>
        <div aria-live="polite" role="status" className="text-xs mt-2">
          {websiteIconsStatus && <span className="text-status-success">{websiteIconsStatus}</span>}
          {websiteIconsError && <span className="text-status-danger">{websiteIconsError}</span>}
        </div>
      </div>
    </div>
  )
}
