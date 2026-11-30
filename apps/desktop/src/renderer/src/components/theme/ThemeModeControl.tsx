import { THEME_MODES, type ThemeMode } from '../../lib/theme'
import { useTheme } from '../../lib/use-theme'

const MODE_LABELS: Record<ThemeMode, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System'
}

export function ThemeModeControl(): JSX.Element {
  const { mode, setMode } = useTheme()

  return (
    <div className="max-w-md">
      <div className="text-sm font-medium text-text-primary mb-2" id="theme-mode-label">
        Appearance
      </div>
      <p className="text-xs text-text-muted mb-3">Choose light, dark, or follow your system setting.</p>
      <div role="radiogroup" aria-labelledby="theme-mode-label" className="flex flex-wrap gap-2">
        {THEME_MODES.map((value) => {
          const selected = mode === value
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                selected
                  ? 'bg-accent-primary text-accent-contrast border-accent-primary'
                  : 'bg-surface-elevated text-text-primary border-border-subtle hover:bg-surface-bg'
              }`}
              onClick={() => setMode(value)}
            >
              {MODE_LABELS[value]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
